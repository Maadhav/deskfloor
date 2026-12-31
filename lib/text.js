// The same office as plain text, for the skills and for pasting into a message.
import { MIN } from './logs.js';
export const ago = (t, now = Date.now()) => {
  const m = Math.round((now - t) / MIN);
  return m < 1
    ? 'just now'
    : m < 60
    ? `${m} min ago`
    : m < 2880
    ? `${Math.round(m / 60)} h ago`
    : `${Math.round(m / 1440)} days ago`;
};
const mains = (v) => v.agents.filter((a) => !a.parent), quote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
export const resume = (a) => `${a.cwd ? `cd ${quote(a.cwd)} && ` : ''}claude --resume ${a.id}`;

const known = (a) => `${a.name}, on "${a.job}"`; // for the lead, who talks about people; reports for others put the work first
const cut = (s, n) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);
// a few lines for the lead to say out loud; the page shows the rest
export function short(v) {
  const need = mains(v).filter((a) => ['waiting', 'stopped'].includes(a.state)).slice(0, 6).map(
    (a) => `- ${known(a)}: ${cut(a.line, 160)}`
  );
  if (v.conflicts.length) need.push(`- ${v.conflicts.length} file(s) changed by more than one agent. See Reports, Overlaps.`);
  return [v.lead.headline, ...need].join('\n');
}
export function brief(v) {
  const out = [`# Team lead brief, ${new Date(v.now).toLocaleString()}`, '', v.lead.headline, ''];
  const part = (title, state, plan) => {
    const rows = mains(v).filter((a) => a.state === state);
    if (!rows.length) return;
    out.push(`## ${title}`);
    for (const a of rows) {
      out.push(
        `- ${known(a)} (${a.project}${a.branch ? `, branch ${a.branch}` : ''}, last active ${ago(a.last, v.now)})${a.state === 'done' && a.recap ? '' : `: ${a.line}`}`
      );
      if (plan && a.plan.length) out.push(
        `  - Plan: ${a.plan.filter((p) => p.status === 'completed').length} of ${a.plan.length} steps done`
      );
      for (const w of a.warnings) out.push(`  - Watch out: ${w.text}`);
      if (a.recap) out.push(`  - Last update, ${ago(a.recap.at, v.now)}: ${cut(a.recap.text, 240)}`);
      for (const h of v.agents) if (h.parent === a.id && h.state === 'working') out.push(`  - Helper ${known(h)}: ${h.line}`);
    }
    out.push('');
  };
  part('Waiting for you', 'waiting');
  part('Working now', 'working', true);
  part('Stopped partway', 'stopped', true);
  part('Finished recently', 'done');
  const idle = mains(v).filter((a) => a.state === 'asleep');
  if (idle.length) out.push(`${idle.length} more with no recent work.`, '');
  const todo = v.tasks.filter((t) => t.status !== 'done');
  if (todo.length) out.push(
    '## Task board',
    ...todo.map((t) => `- [${t.status}] ${t.id}: ${t.title}${t.assigneeName ? ` (with ${t.assigneeName})` : ''}`),
    ''
  );
  out.push(
    `Today: ${v.lead.tokensToday.toLocaleString()} output tokens, ${v.lead.helpersToday} helpers used. Covers sessions active in the last ${v.days} days on this computer.`
  );
  return out.join('\n');
}
export function standup(v) {
  const out = [
    `*Standup, ${new Date(v.now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}*`,
    ''
  ],
    byId = new Map(v.agents.map((a) => [a.id, a])),
    depts = new Map();
  for (const s of v.standup) {
    const a = byId.get(s.id);
    if (!a || (!s.before.length && !s.today.length && !s.next && !s.blocked)) continue;
    (depts.get(a.department) || depts.set(a.department, []).get(a.department)).push([a, s]);
  }
  if (!depts.size) return `${out[0]}\n\nNothing to report from the last three days.`;
  for (const [d, rows] of depts) {
    out.push(`*${d}*`);
    for (const [a, s] of rows) {
      out.push(`• ${a.job} (${a.name})`);
      if (s.before.length) out.push(`   Before: ${s.before.join(' ')}`);
      if (s.today.length) out.push(`   Today: ${s.today.join(' ')}`);
      if (s.next) out.push(`   Now: ${s.next}`);
      if (s.blocked) out.push(`   Blocked: ${s.blocked}`);
    }
    out.push('');
  }
  return out.join('\n').trim();
}
export function usage(v) {
  const n = (x) => x.toLocaleString(),
    row = (r) => `- ${r.name}: ${n(r.tokens)}`,
    costs = mains(v).filter((a) => a.cost).sort((a, b) => b.cost - a.cost).filter((a, i, l) => !i || a.cost !== l[i - 1].cost);
  return [
    `# Usage, output tokens, last ${v.days} days`,
    '',
    '## By day',
    ...v.usage.days.map((d) => `- ${d.day}: ${n(d.tokens)}`),
    '',
    '## By project',
    ...v.usage.projects.slice(0, 8).map(row),
    '',
    '## By model',
    ...v.usage.models.map(row),
    ...(
      costs.length
        ? ['', '## Cost recorded by Claude Code, per session', ...costs.slice(0, 5).map(
          (a) => `- ${a.job} (${a.name}): $${a.cost.toFixed(2)}`
        )]
        : []
    ),
    '',
    'Output tokens only, counted from the session logs on this computer. A fork shares its parent\'s history and is counted once. Costs are the estimates Claude Code wrote in those logs; a subscription is not billed this way.'
  ].join('\n');
}
export function check(v) {
  const byId = new Map(v.agents.map((a) => [a.id, a])), out = ['# Before you merge', ''];
  if (v.conflicts.length) out.push(
    '## Same file changed by more than one agent in the last day',
    ...v.conflicts.map(
      (c) => `- ${c.file}: ${c.agents.map((i) => { const a = byId.get(i); return `${known(a)}${a.branch ? ` (${a.branch})` : ''}`; }).join(', ')}`
    ),
    ''
  ); else out.push('No file was changed by more than one agent in the last day.', '');
  const w = mains(v).flatMap((a) => a.warnings.filter((x) => x.kind !== 'overlap').map((x) => `- ${known(a)}: ${x.text}`));
  if (w.length) out.push('## Agents that may be stuck', ...w); else out.push('No agent looks stuck.');
  return out.join('\n');
}
export function find(rows, q) {
  return rows.length
    ? [`# Sessions matching "${q}"`, '', ...rows.slice(0, 5).flatMap((r) => [
      `- ${known(r)} (${r.project}${r.branch ? `, ${r.branch}` : ''}, last active ${ago(r.last)})`,
      ...r.hits.slice(0, 2).map((h) => `  - ${h}`),
      `  - Reopen: ${resume(r)}`
    ])].join('\n')
    : `Nothing found for "${q}".`;
}
