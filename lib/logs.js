// Reads one Claude Code session log, incrementally. Read-only: logs are only ever opened for reading.
import fsp from 'node:fs/promises';
import path from 'node:path';

export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const clip = (s, n) => {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};
export const localDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// keeps line breaks, drops markup and harness notes
const tidy = (s, n) => {
  s = String(s ?? '').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ').replace(
    /\[([^\]]+)\]\([^)]*\)/g,
    '$1'
  ).replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/\*\*|__|`{1,3}/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};

export function toolKind(name) {
  if (/^(Edit|Write|NotebookEdit)$/.test(name)) return 'code';
  if (name === 'Bash' || name.includes('terminal')) return 'terminal';
  if (/^Web|Browser|chrome|computer-use/.test(name)) return 'web';
  if (/sql|query|metabase|trino|chart|sheet|dashboard/i.test(name)) return 'data';
  return 'read';
}
export function toolLabel(name, input = {}) {
  const file = input.file_path || input.notebook_path || input.path, base = file ? path.basename(String(file)) : '';
  switch (name) {
    case 'Bash':
    return clip(input.description || 'Running a command', 90);
    case 'Read':
    return `Reading ${base || 'a file'}`;
    case 'Edit':
    case 'NotebookEdit':
    return `Editing ${base || 'a file'}`;
    case 'Write':
    return `Writing ${base || 'a file'}`;
    case 'Grep':
    case 'Glob':
    return 'Searching the code';
    case 'WebSearch':
    return clip(`Searching the web: ${input.query || ''}`, 90);
    case 'WebFetch':
    try { return `Reading ${new URL(input.url).hostname}`; } catch { return 'Reading a web page'; }
    case 'Agent':
    case 'Task':
    return clip(`Briefing a helper: ${input.description || ''}`, 90);
    case 'Skill':
    return `Using the ${input.skill || ''} skill`;
    case 'SendMessage':
    return 'Messaging another agent';
    case 'AskUserQuestion':
    return 'Asking you a question';
    case 'ExitPlanMode':
    return 'Waiting for you to approve a plan';
    case 'SubagentHandback':
    return 'Handing back the report';
  }
  if (/^mcp__(Claude_Browser|claude-in-chrome)/.test(name)) return 'Using the browser';
  if (name.startsWith('mcp__computer-use')) return 'Using the computer';
  const last = name.split('__').pop().replace(/[_-]+/g, ' ');
  return clip(last.charAt(0).toUpperCase() + last.slice(1), 60);
}

const PAD = /(?:[A-Za-z]:)?[\\/][^\s"'`$*?<>|;&()]*?[\\/]claude[^\s"'`$*?<>|;&()]*?[\\/]scratchpad(?![\w-])/g; // the folder Claude Code gives a session for its working files
const QUIET = /(__update_plan|__wrap_up|__mark_chapter|MarkChapter|TodoWrite|ToolSearch|VoiceCallRecord)$/;
const SKIP = ['api-request', 'atis-latch', 'file-history', 'tools-used', 'queue-op'].map((s) => Buffer.from(`{"type":"${s}`));
// A forked session starts as a copy of its parent's log, so each reply is counted once, for whichever log had it first.
const counted = new Map();
const keep = (list, n) => { if (list.length > n) list.splice(0, list.length - n); };

export class Log {
  constructor(file) { this.file = file; this.reset(); }
  reset() {
    Object.assign(this, {
      offset: 0,
      carry: null,
      mtime: 0,
      title: '',
      cwd: '',
      branch: '',
      model: '',
      first: 0,
      last: 0,
      prompt: null,
      firstPrompt: '',
      pending: new Map(),
      tool: null,
      toolCount: 0,
      kinds: {},
      files: new Map(),
      plan: [],
      recaps: [],
      text: null,
      endedAt: 0,
      interruptedAt: 0,
      handedBack: false,
      error: '',
      failures: 0,
      tokens: 0,
      byDay: {},
      msgId: '',
      msgTokens: 0,
      cost: null,
      activity: [],
      spans: [],
      talk: [],
      made: new Map(),
      pads: new Map()
    });
  }
  async update() {
    let st;
    try { st = await fsp.stat(this.file); } catch { return false; }
    if (st.size < this.offset) this.reset();
    this.mtime = st.mtimeMs;
    if (st.size === this.offset) return false;
    const fh = await fsp.open(this.file, 'r');
    try {
      const buf = Buffer.allocUnsafe(8 << 20);
      while (this.offset < st.size) {
        const { bytesRead } = await fh.read(buf, 0, Math.min(buf.length, st.size - this.offset), this.offset);
        if (!bytesRead) break;
        this.offset += bytesRead;
        this.feed(buf.subarray(0, bytesRead));
      }
    } finally { await fh.close(); }
    return true;
  }
  feed(chunk) {
    let start = 0, nl;
    while ((nl = chunk.indexOf(10, start)) !== -1) {
      let line = chunk.subarray(start, nl);
      if (this.carry) {
        this.carry.push(Buffer.from(line));
        line = Buffer.concat(this.carry);
        this.carry = null;
      }
      this.line(line);
      start = nl + 1;
    }
    if (start < chunk.length) (this.carry ||= []).push(Buffer.from(chunk.subarray(start)));
  }
  line(buf) {
    if (buf.length < 3) return;
    for (const s of SKIP) if (buf.length > s.length && buf.compare(s, 0, s.length, 0, s.length) === 0) return;
    let d;
    try { d = JSON.parse(buf.toString('utf8')); } catch { return; }
    if (!d || typeof d !== 'object') return;
    try { this.entry(d); } catch { this.odd = (this.odd || 0) + 1; } // the log format can change, so an entry it cannot read is left out
  }
  entry(d) {
    const t = d.timestamp ? Date.parse(d.timestamp) || 0 : 0;
    if (d.type === 'custom-title') { this.title = d.customTitle || this.title; return; }
    if (d.type === 'agent-name') { this.title ||= d.agentName || ''; return; }
    if (d.type === 'cost-state') {
      if (typeof d.totalCostUSD === 'number') this.cost = d.totalCostUSD;
      return;
    }
    if (d.type === 'user') this.user(d, t); else if (d.type === 'assistant') this.assistant(d, t); else if (
      d.type === 'attachment'
        && d.attachment?.type === 'queued_command'
        && ['human', 'peer'].includes(d.attachment.origin?.kind)
    ) {
      const a = d.attachment;
      if (!this.talk.some((m) => m.id === a.source_uuid)) this.user(
        { uuid: a.source_uuid || d.uuid, origin: a.origin, message: { content: a.prompt } },
        t
      );
    } // said while the agent was busy
    else return;
    if (t) { this.first ||= t; this.last = Math.max(this.last, t); }
    if (d.cwd) this.cwd = d.cwd;
    if (d.gitBranch) this.branch = d.gitBranch === 'HEAD' ? '' : d.gitBranch;
  }
  span(k, s, e) {
    if (!s || !e || e < s) return;
    const last = this.spans.at(-1);
    if (last && last.k === k && s - last.e < 6 * MIN) last.e = Math.max(last.e, e); else this.spans.push({ s, e, k });
    keep(this.spans, 400);
  }
  say(m) { this.talk.push(m); keep(this.talk, 160); }
  user(d, t) {
    const c = d.message?.content, blocks = Array.isArray(c) ? c : [{ type: 'text', text: c }];
    let result = false, text = '';
    for (const b of blocks) {
      if (b?.type === 'tool_result') {
        result = true;
        const p = this.pending.get(b.tool_use_id);
        if (p?.page && !b.is_error) {
          const u = JSON.stringify(b.content || '').match(/https:\/\/claude\.ai\/[\w./-]*artifacts?\/[\w-]+/)?.[0];
          if (u) this.made.set(u, { at: t, url: true, title: p.page });
        }
        if (p) this.span(p.asks ? 'wait' : 'work', p.at, t);
        this.pending.delete(b.tool_use_id);
        this.failures = b.is_error ? this.failures + 1 : 0;
      } else if (b?.type === 'text') text += `${b.text ?? ''} `;
    }
    const R = d.toolUseResult;
    if (R?.type === 'create' && typeof R.filePath === 'string') {
      this.made.set(R.filePath, { at: t });
      if (this.made.size > 600) this.made.delete(this.made.keys().next().value);
    }
    if (/^\s*\[Request interrupted/.test(text)) { this.interruptedAt = t; this.pending.clear(); return; }
    if (result || d.isMeta || d.isCompactSummary) return;
    const o = d.origin || {}, from = o.kind;
    if (from === 'peer') {
      this.say({
        id: d.uuid,
        at: t,
        kind: o.handback
          ? 'report'
          : 'peer',
        dir: 'in',
        who: o.senderTaskId
          || o.from
          || '',
        name: clip(o.name, 60),
        text: tidy(o.handbackReportText || o.body || '', 1400)
      });
      this.endedAt = 0;
      return;
    }
    const cmd = text.match(/<command-name>\s*(\/?[\w:-]+)/),
      said = cmd
      ? `${cmd[1]} ${text.match(/<command-args>([^<]*)/)?.[1] ?? ''}`.trim()
      : tidy(text, 1400);
    if (!said || said.startsWith('<') || (from && from !== 'human')) { this.endedAt = 0; return; }
    const r = this.recaps.at(-1);
    if (r?.ask && this.endedAt && (!this.prompt || r.at > this.prompt.at)) this.span('wait', this.endedAt, t);
    this.prompt = { text: clip(said, 260), at: t };
    this.firstPrompt ||= clip(said, 60);
    this.say({ id: d.uuid, at: t, kind: 'prompt', dir: 'in', who: 'you', text: said });
    Object.assign(this, { endedAt: 0, interruptedAt: 0, handedBack: false, error: '', failures: 0 });
  }
  assistant(d, t) {
    const m = d.message || {};
    if (d.isApiErrorMessage) {
      this.error = clip(m.content?.[0]?.text || 'Claude could not reply', 140);
      this.pending.clear();
      return;
    }
    this.error = '';
    if (m.model && !m.model.startsWith('<')) this.model = m.model;
    if (!this.endedAt && this.last) this.span('work', t - this.last < 10 * MIN ? this.last : t, t);
    const out = m.usage?.output_tokens;
    if (typeof out === 'number') {
      if (m.id !== this.msgId) { this.msgId = m.id; this.msgTokens = 0; }
      const delta = Math.max(0, out - this.msgTokens); // one message spans several lines
      if (m.id && !counted.has(m.id)) counted.set(m.id, this.file);
      if (delta && m.id && counted.get(m.id) !== this.file) this.msgTokens = out; else if (delta) {
        this.msgTokens = out;
        this.tokens += delta;
        const day = localDay(t || Date.now()), b = (this.byDay[day] ||= {}), k = this.model || 'unknown';
        b[k] = (b[k] || 0) + delta;
      }
    }
    for (const b of Array.isArray(m.content) ? m.content : []) {
      if (b?.type === 'text' && b.text?.trim()) this.text = { text: tidy(b.text, 1800), at: t, id: d.uuid };
      if (b?.type !== 'tool_use') continue;
      const input = b.input
        || {},
        name = String(b.name || ''),
        asks = name === 'AskUserQuestion'
        || name === 'ExitPlanMode';
      this.toolCount++;
      this.pending.set(b.id, {
        name,
        at: t,
        asks,
        page: /__publish_(version|files)$|^Artifact$/.test(name)
          ? clip(input.title || 'Published page', 80)
          : ''
      });
      for (const s of [input.command, input.file_path]) if (typeof s === 'string' && s.includes('scratchpad')) for (
        const m of s.match(PAD) || []
      ) this.pads.set(m, (this.pads.get(m) || 0) + 1);
      if (name === 'SendUserFile') for (const f of Array.isArray(input.files) ? input.files : []) if (
        path.isAbsolute(String(f))
      ) this.made.set(String(f), { at: t });
      if (/^(Edit|Write|NotebookEdit)$/.test(name) && (input.file_path || input.notebook_path)) this.files.set(
        String(input.file_path || input.notebook_path),
        t
      );
      if (name === 'Agent' || name === 'Task') this.say({
        id: b.id,
        at: t,
        kind: 'brief',
        dir: 'out',
        who: b.id,
        name: clip(input.description, 80),
        text: tidy(input.prompt, 900)
      }); else if (name === 'SendMessage') this.say({
        id: b.id,
        at: t,
        kind: 'peer',
        dir: 'out',
        who: String(input.to || input.recipient || ''),
        name: clip(input.summary, 90),
        text: tidy(typeof input.message === 'string' ? input.message : input.content || '', 1400)
      }); else if (name === 'AskUserQuestion') this.say({
        id: b.id,
        at: t,
        kind: 'ask',
        dir: 'out',
        who: 'you',
        text: clip((input.questions || []).map((q) => q.question).join(' '), 500)
      });
      if (name.endsWith('__update_plan')) this.planUpdate(input); else if (
        name === 'TodoWrite' && Array.isArray(input.todos)
      ) this.plan = input.todos.map((x) => ({ text: clip(x.content, 90), status: x.status })); else if (
        name.endsWith('__wrap_up')
      ) {
        this.recaps.push({ id: b.id, at: t, recap: clip(input.recap, 420), ask: clip(input.ask, 160), blocked: !!input.blocked });
        keep(this.recaps, 60);
        this.plan.forEach((p) => { p.status = 'completed'; });
      } else if (name === 'SubagentHandback') this.handedBack = true;
      if (!QUIET.test(name)) {
        const label = toolLabel(name, input), kind = asks ? 'ask' : toolKind(name);
        this.kinds[kind] = (this.kinds[kind] || 0) + 1;
        this.tool = { label, kind, at: t };
        this.activity.push({ at: t, label, kind });
        keep(this.activity, 40);
      }
    }
    if (m.stop_reason === 'end_turn') {
      this.endedAt = t;
      this.pending.clear();
      if (this.text?.at === t) this.say({ id: d.uuid, at: t, kind: 'reply', dir: 'out', who: 'you', text: this.text.text });
    } else this.endedAt = 0;
  }
  planUpdate(input) {
    if (Array.isArray(input.items)) {
      this.plan = input.items.map((x) => ({ text: clip(x.content, 90), status: x.status }));
      return;
    }
    const p = this.plan;
    if (input.advance) {
      const c = p.findIndex((x) => x.status === 'in_progress');
      if (c >= 0) p[c].status = 'completed';
      const n = p.find((x) => x.status === 'pending');
      if (n) n.status = 'in_progress';
    }
    for (const n of input.done || []) if (p[n - 1]) p[n - 1].status = 'completed';
    if (p[input.start - 1]) p[input.start - 1].status = 'in_progress';
  }
}
