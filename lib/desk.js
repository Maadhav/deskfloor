// The office's own paperwork: messages you send from the office, and the to-do board. Kept in ~/.claude/deskfloor, never in Claude's logs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HOME, writeJson } from './config.js';

const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const line = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n);
export const TASK_STATES = ['todo', 'doing', 'waiting', 'done'];

export class Desk {
  constructor() {
    this.mailFile = path.join(HOME, 'messages.json');
    this.taskFile = path.join(HOME, 'tasks.json');
    this.mail = read(this.mailFile, []);
    this.tasks = read(this.taskFile, []);
    if (!Array.isArray(this.mail)) this.mail = [];
    if (!Array.isArray(this.tasks)) this.tasks = [];
    this.duty = null;
  }
  id(p) { return `${p}${crypto.randomBytes(4).toString('hex')}`; }
  saveMail() {
    if (this.mail.length > 600) this.mail.splice(0, this.mail.length - 600);
    writeJson(this.mailFile, this.mail);
  }
  saveTasks() { writeJson(this.taskFile, this.tasks); }
  // to: 'lead', a session id, or '#channel'
  send({ to, toName, text, task }) {
    text = line(text, 8000);
    if (!text || !to) return null;
    const m = {
      id: this.id('m'),
      at: Date.now(),
      from: 'you',
      to: line(to, 120),
      toName: line(toName, 90),
      text,
      status: 'queued'
    };
    if (task) m.task = task;
    this.mail.push(m);
    this.saveMail();
    this.ring?.();
    return m;
  }
  lead({ text, re, to }) {
    text = line(text, 8000);
    if (!text) return null;
    const m = { id: this.id('m'), at: Date.now(), from: 'lead', to: line(to || 'you', 120), text, status: 'sent' };
    if (re) m.re = line(re, 40);
    this.mail.push(m);
    this.saveMail();
    return m;
  }
  mark(id, status, note) {
    const m = this.mail.find((x) => x.id === id);
    if (!m || !['queued', 'taken', 'sent', 'failed'].includes(status)) return null;
    m.status = status;
    m.changed = Date.now();
    if (note) m.note = line(note, 300);
    this.saveMail();
    return m;
  }
  present(session, name) {
    this.duty = { session: line(session, 80), name: line(name, 80), seen: Date.now() + 50_000 };
  }
  // The Claude session on duty collects waiting messages here.
  collect(session, name) {
    this.duty = { session: line(session, 80), name: line(name, 80), seen: Date.now() };
    const out = this.mail.filter((m) => m.status === 'queued');
    if (out.length) {
      out.forEach((m) => { m.status = 'taken'; m.changed = Date.now(); });
      this.duty.busy = Date.now();
      this.saveMail();
    }
    return out;
  }
  // Something collected but never dealt with goes back in the queue, so a message cannot get lost.
  tick() {
    let hit = false;
    for (const m of this.mail) if (m.status === 'taken' && Date.now() - m.changed > 15 * 60_000) {
      hit = true;
      m.changed = Date.now();
      if (m.tries) { m.status = 'failed'; m.note = 'Nobody dealt with this'; } else { m.status = 'queued'; m.tries = 1; }
    }
    if (hit) this.saveMail();
  }
  onDuty() {
    const d = this.duty, n = Date.now();
    return !!d && (n - d.seen < 6000 || (d.busy && n - d.busy < 10 * 60_000));
  }
  addTask({ title, notes, assignee, assigneeName, project }) {
    title = line(title, 160);
    if (!title) return null;
    const t = {
      id: this.id('t'),
      at: Date.now(),
      title,
      notes: line(notes, 4000),
      status: 'todo',
      assignee: line(assignee, 120),
      assigneeName: line(assigneeName, 90),
      project: line(project, 60)
    };
    this.tasks.push(t);
    if (t.assignee) this.hand(t);
    this.saveTasks();
    return t;
  }
  hand(t) {
    const m = this.send({
      to: t.assignee,
      toName: t.assigneeName,
      task: t.id,
      text: `New task ${t.id}: ${t.title}${t.notes ? `\n\n${t.notes}` : ''}`
    });
    t.mail = m?.id;
  }
  setTask(id, p) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t) return null;
    if (TASK_STATES.includes(p.status)) { t.status = p.status; t.changed = Date.now(); }
    if (typeof p.note === 'string') t.note = line(p.note, 600);
    if (typeof p.title === 'string' && line(p.title, 160)) t.title = line(p.title, 160);
    if (typeof p.assignee === 'string' && p.assignee !== t.assignee) {
      t.assignee = line(p.assignee, 120);
      t.assigneeName = line(p.assigneeName, 90);
      if (t.assignee) this.hand(t);
    }
    this.saveTasks();
    return t;
  }
  removeTask(id) {
    const n = this.tasks.length;
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.saveTasks();
    return this.tasks.length < n;
  }
}
