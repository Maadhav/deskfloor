// Turns session logs into the state of the office: who is doing what, who said what to whom, what overlaps, and what it cost.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Log, clip, localDay, MIN, HOUR, DAY } from './logs.js';
import { CLAUDE, teamFile } from './config.js';
import { Names } from './names.js';
import { Assets } from './assets.js';

const PROJECTS = path.join(CLAUDE, 'projects'), REGISTRY = path.join(CLAUDE, 'sessions');
const COLOURS = [
  '#2f6fe0',
  '#e2553d',
  '#1c9a80',
  '#8a55d6',
  '#e0a11f',
  '#d9508c',
  '#1b9cc9',
  '#7a9a2a',
  '#b8683a',
  '#5a6d94',
  '#c13f63',
  '#43965a'
];
const readJson = async (f) => { try { return JSON.parse(await fsp.readFile(f, 'utf8')); } catch { return null; } };
const list = async (dir) => { try { return await fsp.readdir(dir, { withFileTypes: true }); } catch { return []; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const first = (t) => clip((String(t).match(/^.*?[.!?](?=\s|$)/s) || [t])[0], 180);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ROLES = [
  ['code', 3, 'Engineer'],
  ['data', 2, 'Data analyst'],
  ['web', 1.5, 'Researcher'],
  ['terminal', 1, 'Operations'],
  ['read', 0.7, 'Reviewer']
];
const roleOf = (k) => {
  let best = 'New here', top = 0;
  for (const [key, w, name] of ROLES) { const v = (k[key] || 0) * w; if (v > top) { top = v; best = name; } }
  return best;
};

export class Office {
  constructor(config, desk) {
    Object.assign(this, {
      config,
      desk,
      sessions: new Map(),
      live: new Map(),
      ready: false,
      progress: { read: 0, total: 0 },
      scanned: 0,
      busy: null,
      colours: new Map(),
      names: new Names(),
      assets: new Assets()
    });
  }
  refresh() { return (this.busy ||= this.#refresh().finally(() => { this.busy = null; })); }
  async #refresh() {
    const now = Date.now(), cutoff = now - this.config.days * DAY;
    if (now - this.scanned > 6000 || this.scannedDays !== this.config.days) {
      const found = [];
      for (const p of await list(PROJECTS)) {
        if (!p.isDirectory()) continue;
        const dir = path.join(PROJECTS, p.name);
        for (const f of await list(dir)) {
          if (!f.isFile() || !f.name.endsWith('.jsonl')) continue;
          const file = path.join(dir, f.name);
          let st;
          try { st = await fsp.stat(file); } catch { continue; }
          if (st.mtimeMs >= cutoff) found.push({ id: f.name.slice(0, -6), file, dir, born: st.birthtimeMs });
        }
      }
      found.sort((a, b) => a.born - b.born);
      const ids = new Set(found.map((f) => f.id));
      for (const id of this.sessions.keys()) if (!ids.has(id)) this.sessions.delete(id);
      for (const f of found) if (!this.sessions.has(f.id)) this.sessions.set(f.id, {
        log: new Log(f.file),
        dir: path.join(f.dir, f.id, 'subagents'),
        helpers: new Map()
      });
      this.scanned = now;
      this.scannedDays = this.config.days;
    }
    this.live = await this.registry();
    this.progress = { read: 0, total: this.sessions.size };
    for (const s of this.sessions.values()) {
      await s.log.update();
      await this.helpers(s);
      s.team = await teamFile(s.log.cwd);
      this.progress.read++;
    }
    for (const [id, s] of this.sessions) if (s.log.last) this.names.of(id);
    for (const s of this.sessions.values()) for (const [h, x] of s.helpers) if (x.log.last) this.names.of(h);
    this.names.save();
    await this.assets.refresh(
      new Map([...this.sessions].filter(([, s]) => s.log.last).map(([id, s]) => [id, {
        logs: [s.log, ...[...s.helpers.values()].map((h) => h.log)],
        last: s.log.last
      }])),
      now
    ); // agents choose first, then their helpers
    this.ready = true;
  }
  async helpers(s) {
    for (const f of await list(s.dir)) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue;
      const id = f.name.slice(0, -6);
      let h = s.helpers.get(id);
      if (!h) s.helpers.set(id, h = { log: new Log(path.join(s.dir, f.name)), meta: null });
      const changed = await h.log.update();
      if (changed || !h.meta?.finished) h.meta = (await readJson(path.join(s.dir, `${id}.meta.json`))) || h.meta || {};
    }
  }
  // Claude Code keeps one small status file per running session. The .key files beside them are never opened.
  async registry() {
    const live = new Map();
    for (const f of await list(REGISTRY)) {
      if (!/^\d+\.json$/.test(f.name)) continue;
      const j = await readJson(path.join(REGISTRY, f.name));
      if (j?.sessionId && alive(j.pid)) {
        const was = live.get(j.sessionId);
        if (!was || (j.updatedAt || 0) > (was.updatedAt || 0)) live.set(j.sessionId, j);
      }
    }
    return live;
  }
  state(log, live, now) {
    const c = this.config,
      askFresh = c.askDays * DAY,
      quiet = now - log.last,
      recap = log.recaps.at(-1),
      current = recap
      && (!log.prompt || recap.at >= log.prompt.at)
      ? recap
      : null,
      status = live?.status,
      ask = [...log.pending.values()].find((p) => p.asks);
    if (ask && (live || quiet < askFresh)) return {
      state: 'waiting',
      dialog: true,
      line: ask.name === 'ExitPlanMode'
        ? 'Has a plan for you to approve'
        : clip(log.talk.findLast((m) => m.kind === 'ask')?.text, 160)
        || 'Has a question for you'
    };
    if (status && status !== 'busy' && status !== 'idle') return {
      state: 'waiting',
      dialog: true,
      line: clip(live.waitingFor ? `Waiting for you: ${live.waitingFor}` : 'Needs your go-ahead', 140)
    };
    if (log.error && status !== 'busy') return quiet < askFresh
      ? { state: 'stopped', line: log.error }
      : { state: 'asleep', line: 'No recent work' };
    if (
      status === 'busy'
        || (!live && log.pending.size && quiet < 3 * MIN)
        || (!live && !log.endedAt && !log.interruptedAt && quiet < 2 * MIN)
    ) return { state: 'working', line: log.tool?.label || 'Thinking', kind: log.tool?.kind || 'read' };
    if (current?.ask && quiet < askFresh) return { state: 'waiting', line: current.ask, blocked: current.blocked };
    if (!current && log.endedAt && quiet < askFresh && /\?\s*$/.test(log.text?.text || '')) return {
      state: 'waiting',
      line: clip((log.text.text.match(/[^.!?\n]*\?\s*$/) || [log.text.text])[0], 160)
    };
    if (!log.endedAt && !current && quiet < askFresh) return {
      state: 'stopped',
      line: log.interruptedAt ? 'You stopped it' : 'Stopped partway'
    };
    return quiet < c.doneHours * HOUR
      ? { state: 'done', line: current ? first(current.recap) : 'Finished' }
      : { state: 'asleep', line: recap ? first(recap.recap) : 'No recent work' };
  }
  about(id, s) {
    // first name, job (the session's own title), project, department and colour
    const { log } = s,
      c = this.config,
      folder = path.basename(log.cwd || '')
      || 'home',
      own = c.projects[folder]
      || {},
      team = s.team
      || {},
      project = own.name
      || team.name
      || folder.replace(
        /^scratch-(\d{4})-(\d\d)-(\d\d)-\w+$/,
        (_, y, m, d) => `Scratch ${Number(d)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}`
      );
    if (!this.colours.has(id)) {
      const used = new Set(this.colours.values());
      let i = hash(id) % 12;
      for (let k = 0; k < 12 && used.has(COLOURS[i]); k++) i = (i + 1) % 12;
      this.colours.set(id, COLOURS[i]);
    }
    return {
      name: clip(c.names[id] || this.names.of(id), 60),
      job: clip(this.live.get(id)?.name || log.title || log.firstPrompt || 'Untitled session', 70),
      folder,
      project,
      department: own.department
        || team.department
        || project,
      color: own.color
        || team.color
        || this.colours.get(id)
    };
  }
  view() {
    const now = Date.now(),
      today = localDay(now),
      c = this.config,
      agents = [],
      messages = [],
      recaps = [],
      standup = [],
      byDay = {},
      byProject = {},
      byModel = {},
      edits = new Map();
    let tokensToday = 0, helpersToday = 0;
    const from14 = localDay(now - 13 * DAY),
      add = (log, project) => {
        for (const [day, m] of Object.entries(log.byDay)) for (const [model, n] of Object.entries(m)) {
          if (day === today) tokensToday += n;
          if (day >= from14) byDay[day] = (byDay[day] || 0) + n;
          byProject[project] = (byProject[project] || 0) + n;
          byModel[model] = (byModel[model] || 0) + n;
        }
      };
    const shown = [...this.sessions].filter(([, s]) => s.log.last && !c.hide.includes(path.basename(s.log.cwd || '') || 'home')),
      info = new Map(shown.map(([id, s]) => [id, this.about(id, s)])),
      names = new Map(shown.map(([id]) => [info.get(id).job, id])),
      helperOf = new Map(shown.flatMap(([id, s]) => [...s.helpers.keys()].map((h) => [h, id])));
    const who = (x) => (this.sessions.has(x) && info.has(x) ? x : helperOf.has(`agent-${x}`) ? `agent-${x}` : names.get(x) || '');
    for (const [id, s] of shown) {
      const { log } = s,
        live = this.live.get(id),
        st = this.state(log, live, now),
        a = info.get(id),
        briefs = new Map();
      let total = 0, busy = 0;
      add(log, a.project);
      for (const [hid, h] of s.helpers) {
        const L = h.log;
        if (!L.last) continue;
        total++;
        add(L, a.project);
        if (localDay(L.last) === today) helpersToday++;
        if (h.meta?.toolUseId) briefs.set(h.meta.toolUseId, hid);
        const finished = h.meta?.finished === true
          || L.handedBack
          || !!L.endedAt,
          state = finished
          ? 'done'
          : ['working', 'waiting'].includes(st.state)
          && now - L.last < 15 * MIN
          ? 'working'
          : 'stopped';
        if (state === 'working') busy++;
        const t = Object.values(L.byDay).reduce((n, m) => n + Object.values(m).reduce((x, y) => x + y, 0), 0);
        for (const [f, at] of L.files) if (now - at < DAY) edits.set(f, (edits.get(f) || new Map()).set(
          id,
          Math.max(at, edits.get(f)?.get(id) || 0)
        ));
        if (state === 'working' || now - L.last < c.helperMinutes * MIN) agents.push({
          id: hid,
          parent: id,
          name: this.names.of(hid),
          job: clip(h.meta?.description || h.meta?.agentType || 'Helper', 60),
          type: h.meta?.agentType
            || '',
          project: a.project,
          department: a.department,
          color: a.color,
          state,
          kind: L.tool?.kind
            || 'read',
          line: state === 'working'
            ? L.tool?.label
            || 'Thinking'
            : state === 'done'
            ? 'Report handed back'
            : 'Stopped partway',
          started: L.first,
          last: L.last,
          model: L.model,
          tokens: t,
          tools: L.toolCount,
          log: L.activity.slice(-12).reverse(),
          fileCount: L.files.size
        });
      }
      for (const [f, at] of log.files) if (now - at < DAY) edits.set(f, (edits.get(f) || new Map()).set(
        id,
        Math.max(at, edits.get(f)?.get(id) || 0)
      ));
      const base = { project: a.project, department: a.department };
      for (const m of log.talk) {
        const o = { ...base, id: m.id, at: m.at, kind: m.kind, text: m.text };
        if (m.kind === 'prompt') messages.push({ ...o, from: 'you', to: id }); else if (
          m.kind === 'reply' || m.kind === 'ask'
        ) messages.push({ ...o, from: id, to: 'you' }); else if (m.kind === 'brief') {
          const h = briefs.get(m.id);
          messages.push({ ...o, from: id, to: h || '', toName: h ? this.names.of(h) : 'a helper', title: m.name, thread: m.id });
        } else if (m.kind === 'report') {
          const h = `agent-${m.who}`, brief = s.helpers.get(h)?.meta;
          messages.push({
            ...o,
            from: h,
            fromName: s.helpers.has(h)
              ? this.names.of(h)
              : 'A helper',
            to: id,
            thread: brief?.toolUseId
          });
        } else if (m.kind === 'peer') {
          const other = who(m.who);
          if (m.dir === 'in' && other) continue;
          messages.push(
            m.dir === 'out'
              ? {
                ...o,
                from: id,
                to: other,
                toName: other ? undefined : 'Another session',
                title: m.name
              }
              : { ...o, from: '', fromName: m.name || 'Another session', to: id }
          );
        }
      }
      for (const r of log.recaps) {
        messages.push({ ...base, id: `u${r.id}`, at: r.at, kind: 'update', from: id, to: '', text: r.recap });
        if (localDay(r.at) === today) recaps.push({ id, at: r.at, text: r.recap });
      }
      const recap = log.recaps.at(-1), warnings = [];
      if (st.state === 'working') {
        if (log.failures >= 3) warnings.push({ kind: 'stuck', text: `The last ${log.failures} steps failed` });
        const long = [...log.pending.values()].find((p) => now - p.at > 20 * MIN);
        if (long) warnings.push({ kind: 'slow', text: `On the same step for ${Math.round((now - long.at) / MIN)} minutes` });
      }
      const tok = Object.values(log.byDay[today] || {}).reduce((x, y) => x + y, 0),
        worked = [...new Set(log.recaps.map((r) => localDay(r.at)))].filter((d) => d < today).at(-1);
      agents.push({
        id,
        parent: null,
        ...a,
        state: st.state,
        line: st.line,
        kind: st.state === 'working'
          ? st.kind
          : 'read',
        blocked: !!st.blocked,
        dialog: !!st.dialog,
        open: !!live,
        role: roleOf(log.kinds),
        started: log.first,
        last: log.last,
        model: log.model,
        branch: log.branch,
        cwd: log.cwd,
        prompt: log.prompt,
        recap: recap
          ? { at: recap.at, text: recap.recap }
          : log.text
          ? { at: log.text.at, text: clip(log.text.text, 420) }
          : null,
        plan: log.plan,
        tokens: log.tokens,
        tokensToday: tok,
        cost: log.cost,
        tools: log.toolCount,
        files: [...log.files].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([f]) => (
          log.cwd && f.startsWith(`${log.cwd}/`) ? f.slice(log.cwd.length + 1) : f
        )),
        fileCount: log.files.size,
        made: this.assets.made(id),
        helpers: { total, working: busy },
        warnings,
        log: log.activity.slice(-14).reverse(),
        spans: log.spans.filter((x) => x.e > now - 26 * HOUR)
      });
      if (now - log.last < 3 * DAY) standup.push({
        id,
        before: worked
          && now - Date.parse(`${worked}T12:00`) < 4 * DAY
          ? log.recaps.filter((r) => localDay(r.at) === worked).slice(-3).map((r) => first(r.recap))
          : [],
        today: log.recaps.filter((r) => localDay(r.at) === today).slice(-3).map((r) => first(r.recap)),
        next: log.plan.find((p) => p.status === 'in_progress')?.text
          || (st.state === 'working' ? st.line : ''),
        blocked: st.state === 'waiting'
          || st.state === 'stopped'
          ? st.line
          : ''
      });
    }
    const byId = new Map(agents.map((a) => [a.id, a])), conflicts = [];
    for (const [file, m] of edits) {
      if (m.size < 2) continue;
      const ids = [...m.keys()].filter((i) => byId.has(i));
      if (ids.length < 2) continue;
      conflicts.push({ file, agents: ids, at: Math.max(...m.values()) });
      for (const i of ids) {
        const other = ids.filter((x) => x !== i).map((x) => byId.get(x).name).join(', ');
        if (byId.get(i).warnings.filter((w) => w.kind === 'overlap').length < 3) byId.get(i).warnings.push({
          kind: 'overlap',
          text: `${path.basename(file)} was also changed by ${clip(other, 60)}`
        });
      }
    }
    const D = this.desk, project = (x) => info.get(x)?.project;
    for (const m of D?.mail || []) messages.push({
      id: m.id,
      at: m.at,
      kind: m.from === 'lead'
        ? 'lead'
        : 'office',
      from: m.from,
      to: m.to,
      toName: m.toName,
      text: m.text,
      status: m.status,
      note: m.note,
      re: m.re,
      task: m.task,
      project: m.to.startsWith('#')
        ? m.to.slice(1)
        : project(m.to)
    });
    messages.sort((x, y) => x.at - y.at);
    const since = now - c.days * DAY, recent = messages.filter((m) => m.at > since).slice(-420);
    const rank = { waiting: 0, working: 1, stopped: 2, done: 3, asleep: 4 };
    agents.sort((x, y) => rank[x.state] - rank[y.state] || y.last - x.last);
    recaps.sort((x, y) => y.at - x.at);
    conflicts.sort((x, y) => y.at - x.at);
    const mains = agents.filter((a) => !a.parent),
      n = (s) => mains.filter((a) => a.state === s).length,
      lead = {
        waiting: n('waiting'),
        working: n('working'),
        stopped: n('stopped'),
        done: n('done'),
        asleep: n('asleep'),
        helpersWorking: agents.filter((a) => a.parent && a.state === 'working').length,
        helpersToday,
        tokensToday,
        recaps: recaps.slice(0, 40),
        duty: D
          ? {
            on: D.onDuty(),
            session: D.duty?.session
              || '',
            name: info.get(D.duty?.session)?.job
              || D.duty?.name
              || ''
          }
          : { on: false }
      };
    lead.headline = headline(lead);
    const top = (o) => Object.entries(o).filter(([, v]) => v).sort((x, y) => y[1] - x[1]).map(
      ([name, tokens]) => ({ name, tokens })
    ),
      days = Array.from(
        { length: Math.min(14, Math.max(7, c.days)) },
        (_, i, ) => localDay(now - i * DAY)
      ).reverse().map((day) => ({ day, tokens: byDay[day] || 0 }));
    return {
      now,
      days: c.days,
      ready: this.ready,
      progress: this.progress,
      lead,
      agents,
      messages: recent,
      conflicts: conflicts.slice(0, 30),
      standup,
      tasks: D?.tasks
        || [],
      usage: { days, projects: top(byProject), models: top(byModel) }
    };
  }
  find(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const out = [];
    for (const [id, s] of this.sessions) {
      const L = s.log;
      if (!L.last) continue;
      const a = this.about(id, s),
        files = [...L.files.keys(), ...[...s.helpers.values()].flatMap((h) => [...h.log.files.keys()])],
        head = `${a.name} ${a.job} ${a.project} ${L.branch}`.toLowerCase(),
        hits = [];
      let score = 0;
      const has = (t) => words.every((w) => t.includes(w));
      if (has(head)) { score += 6; }
      for (const f of new Set(files)) if (has(f.toLowerCase())) {
        score += 3;
        if (hits.length < 4) hits.push(`Changed ${L.cwd && f.startsWith(`${L.cwd}/`) ? f.slice(L.cwd.length + 1) : f}`);
      }
      for (const m of [...L.talk].reverse()) {
        const t = m.text.toLowerCase(), i = t.indexOf(words[0]);
        if (has(t)) {
          score += m.kind === 'prompt' ? 2 : 1;
          if (hits.length < 4) hits.push(
            `${{ prompt: 'You said', reply: 'It said', brief: 'Asked a helper' }[m.kind] || 'Message'}: ${clip(`${i > 60 ? '…' : ''}${m.text.slice(Math.max(0, i - 60), i + 120)}`, 170)}`
          );
        }
      }
      if (score) out.push({
        id,
        name: a.name,
        job: a.job,
        project: a.project,
        cwd: L.cwd,
        branch: L.branch,
        last: L.last,
        score,
        hits
      });
    }
    return out.sort((x, y) => y.score - x.score || y.last - x.last).slice(0, 12);
  }
}

function headline(l) {
  const p = [];
  if (l.waiting) p.push(`${count(l.waiting, 'agent needs', 'agents need')} you.`);
  if (l.working) p.push(
    `${count(l.working, 'agent is', 'agents are')} working${l.helpersWorking ? ` with ${count(l.helpersWorking, 'helper', 'helpers')}` : ''}.`
  );
  if (l.stopped) p.push(`${count(l.stopped, 'agent', 'agents')} stopped partway.`);
  if (!p.length) p.push(
    l.done
      ? `Nobody is working. ${count(l.done, 'agent has', 'agents have')} finished since yesterday.`
      : 'The office is quiet. Nobody is working right now.'
  );
  return p.join(' ');
}
