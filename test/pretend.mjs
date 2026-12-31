// A pretend home folder with Claude Code logs in it, so the tests never touch real ones.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function home() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'deskfloor-test-'))), claude = path.join(root, 'claude-home');
  fs.mkdirSync(path.join(claude, 'projects', 'shop'), { recursive: true });
  process.env.CLAUDE_CONFIG_DIR = claude;
  process.env.DESKFLOOR_HOME = path.join(root, 'office');
  return { root, claude, office: process.env.DESKFLOOR_HOME, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}

const at = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
let n = 0;
export const says = (text, ago = 5) => ({ type: 'user', uuid: `u${++n}`, timestamp: at(ago), cwd: '/work/shop', gitBranch: 'main', message: { content: text } });
export const replies = (text, ago = 4, extra = {}) => ({
  type: 'assistant', uuid: `a${++n}`, timestamp: at(ago), cwd: '/work/shop',
  message: { id: `m${n}`, model: 'claude-opus-5-6', stop_reason: 'end_turn', usage: { output_tokens: 100 }, content: [{ type: 'text', text }], ...extra }
});
export const uses = (name, input, ago = 4, id = `t${++n}`) => ({
  type: 'assistant', uuid: `a${++n}`, timestamp: at(ago), cwd: '/work/shop',
  message: { id: `m${n}`, model: 'claude-opus-5-6', stop_reason: 'tool_use', usage: { output_tokens: 50 }, content: [{ type: 'tool_use', id, name, input }] }
});
export const result = (id, extra = {}, ago = 4) => ({ type: 'user', uuid: `r${++n}`, timestamp: at(ago), message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] }, ...extra });
export const lines = (list) => `${list.map((x) => JSON.stringify(x)).join('\n')}\n`;
export function session(h, id, list) {
  const file = path.join(h.claude, 'projects', 'shop', `${id}.jsonl`);
  fs.writeFileSync(file, lines(list));
  return file;
}
