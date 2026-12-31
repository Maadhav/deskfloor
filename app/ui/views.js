// Everything in the side panel: team list, agent page, chat, tasks, org chart, reports and settings.
import { h, svg, icon, avatar, badge, clock, ago, dayName, short, model, resume, copy, toast, STATE } from './dom.js';
import { THEMES } from '../world/themes.js';

export const lead = (app) => ({ id: 'lead', name: app.config.leadName || 'Team lead', state: 'lead', color: '#d9a11f' });
export const YOU = { id: 'you', name: 'You', state: 'you' };
export const person = (app, id, name) => (id === 'you' ? YOU : id === 'lead' ? lead(app) : app.byId.get(
  id
) || { id: '', name: name || 'Another session', state: 'asleep', color: '#8791a3' });
const mains = (app) => app.view.agents.filter((a) => !a.parent),
  helpersOf = (app, id) => app.view.agents.filter((a) => a.parent === id);
const head = (title, sub, ...right) => h(
  'header.head',
  {},
  h('div.grow', {}, h('h2', {}, title), sub && h('p', {}, sub)),
  ...right
);
const empty = (title, text) => h('div.empty', {}, h('strong', {}, title), h('span', {}, text));
const job = (a) => (a.job ? h('em', { title: a.job }, a.job) : null), both = (a) => (a.job ? `${a.name}, ${a.job}` : a.name); // the first name, then what it is working on
const button = (text, onclick, cls = '', ico) => h(
  `button.btn${cls ? `.${cls}` : ''}`,
  { type: 'button', onclick },
  ico && icon(ico, 15),
  text
);
const steps = (plan) => {
  const d = plan.filter((p) => p.status === 'completed').length;
  return h(
    'div.steps',
    { role: 'img', 'aria-label': `${d} of ${plan.length} steps done` },
    plan.slice(0, 14).map((p) => h(`i.${p.status}`))
  );
};

function row(app, a, sub) {
  return h(
    `button.row${a.parent ? '.sub' : ''}`,
    {
      type: 'button',
      onclick: () => app.open('agent', a.id),
      onmouseenter: () => app.hover(a.id),
      onmouseleave: () => app.hover(null)
    },
    avatar(a, a.parent ? 24 : 34),
    h(
      'span.grow',
      {},
      h('span.name', {}, a.name, job(a)),
      h('span.line', {}, sub ?? a.line),
      a.plan?.length
        && a.state === 'working'
        ? steps(a.plan)
        : null,
      a.warnings?.length
        ? h('span.warnline', {}, icon('warn', 13), a.warnings[0].text)
        : null
    ),
    a.parent
      ? null
      : h('span.when', {}, a.state === 'working' ? '' : ago(a.last))
  );
}

// ------------------------------------------------------------------ Now
export function now(app) {
  const v = app.view,
    l = lead(app),
    groups = [
      ['waiting', 'Needs you'],
      ['working', 'Working'],
      ['stopped', 'Stopped partway'],
      ['done', 'Finished'],
      ['asleep', 'No recent work']
    ];
  return [
    h(
      'section.leadcard',
      {},
      avatar(l, 44),
      h('div.grow', {}, h('strong', {}, l.name), h('p', {}, v.lead.headline)),
      h(
        'button.iconbtn',
        {
          type: 'button',
          title: `Message ${l.name}`,
          'aria-label': `Message ${l.name}`,
          onclick: () => app.open('chat', 'lead')
        },
        icon('chat', 18)
      )
    ),
    duty(app),
    ...groups.map(([s, title]) => {
      const list = mains(app).filter((a) => a.state === s);
      if (!list.length) return null;
      const body = list.flatMap((a) => [row(app, a), ...(
        ['working', 'waiting'].includes(s) ? helpersOf(app, a.id).map((x) => row(app, x)) : []
      )]);
      return s === 'asleep'
        ? h(
          'details.group',
          { open: app.keep.asleep === true, ontoggle: (e) => { app.keep.asleep = e.target.open; } },
          h('summary', {}, title, h('b', {}, list.length)),
          body
        )
        : h('section.group', {}, h('h3', {}, title, h('b', {}, list.length)), body);
    }),
    mains(app).length
      ? null
      : empty(
        app.view.ready
          ? 'No sessions yet'
          : 'Reading your session logs',
        app.view.ready
          ? `Nothing in the last ${v.days} days. Start a Claude Code session and it will walk in.`
          : 'This takes a few seconds the first time.'
      )
  ];
}
function duty(app) {
  const d = app.view.lead.duty || {};
  return h(
    `div.duty${d.on ? '.on' : ''}`,
    {},
    h('i'),
    h(
      'span.grow',
      {},
      d.on
        ? h('span', {}, 'On duty', d.name ? `, run by "${d.name}"` : '')
        : h('span', {}, 'Off duty. Type ', h('code', {}, app.command), ' in Claude Code and the lead will deliver your messages.')
    ),
    d.on
      ? null
      : button('Copy', () => copy(app.command, 'Copied. Paste it into a Claude Code session'), 'small')
  );
}

// ------------------------------------------------------------------ One agent
export function agent(app, id) {
  const a = app.byId.get(id);
  if (!a) return [back(app), empty('This agent has left', 'It is no longer in the time range you chose.')];
  const boss = a.parent && app.byId.get(a.parent), hs = helpersOf(app, a.id);
  const fact = (k, v) => (v ? h('div', {}, h('dt', {}, k), h('dd', {}, v)) : null);
  return [
    back(app),
    h(
      'section.hero',
      {},
      avatar(a, 56),
      h('div.grow', {}, h('h2', {}, a.name), a.job ? h('p.job', {}, a.job) : null, h(
        'p',
        {},
        a.parent
          ? ['Helper for ', h('button.link', { type: 'button', onclick: () => app.open('agent', boss.id) }, boss?.name)]
          : `${a.role}, ${a.project}`
      )),
      badge(a.state)
    ),
    h('p.lead', {}, a.line),
    ...(a.warnings || []).map((w) => h('p.warnbox', {}, icon('warn', 16), w.text)),
    a.parent
      ? h('div.actions', {}, button(`Message ${boss?.name || 'its agent'}`, () => app.open('chat', a.parent), 'main', 'chat'))
      : h(
        'div.actions',
        {},
        button('Message', () => app.open('chat', a.id), 'main', 'chat'),
        button(
          'Copy reopen command',
          () => copy(resume(a), 'Copied. Paste it into a terminal'),
          '',
          'copy'
        ),
        button('Give a task', () => { app.keep.assignee = a.id; app.open('tasks'); }, '', 'plus')
      ),
    a.dialog
      ? h('p.note', {}, 'It is showing a pop-up. That can only be answered in its own window.')
      : null,
    a.plan?.length
      ? h(
        'section.block',
        {},
        h('h3', {}, 'Plan', h('b', {}, `${a.plan.filter((p) => p.status === 'completed').length} of ${a.plan.length}`)),
        h('ol.plan', {}, a.plan.map((p) => h(`li.${p.status}`, {}, p.text)))
      )
      : null,
    a.recap
      ? h(
        'section.block',
        {},
        h('h3', {}, 'Latest update', h('b', {}, ago(a.recap.at))),
        h('p', {}, a.recap.text)
      )
      : null,
    a.prompt
      ? h(
        'section.block',
        {},
        h('h3', {}, 'You last asked', h('b', {}, ago(a.prompt.at))),
        h('p', {}, a.prompt.text)
      )
      : null,
    app.shelf.view(a),
    hs.length
      ? h(
        'section.block',
        {},
        h('h3', {}, 'Helpers', h('b', {}, a.helpers.total)),
        hs.map((x) => row(app, x))
      )
      : null,
    a.log?.length
      ? h('section.block', {}, h('h3', {}, 'Recent steps'), h('ul.log', {}, a.log.slice(0, 10).map((x) => h(
        'li',
        {},
        h('time', {}, clock(x.at)),
        h('span', {}, x.label)
      ))))
      : null,
    a.files?.length
      ? h(
        'section.block',
        {},
        h('h3', {}, 'Files changed', h('b', {}, a.fileCount)),
        h('ul.files', {}, a.files.map((f) => h('li', {}, icon('file', 14), h('span', {}, f))))
      )
      : null,
    h(
      'dl.facts',
      {},
      fact('Branch', a.branch),
      fact('Folder', a.cwd),
      fact('Model', model(a.model)),
      fact('Started', a.started && `${dayName(a.started)}, ${clock(a.started)}`),
      fact('Output today', a.tokensToday ? `${short(a.tokensToday)} tokens` : ''),
      fact('Steps taken', a.tools),
      fact('Recorded cost', a.cost ? `$${a.cost.toFixed(2)} (estimate)` : '')
    )
  ];
}
const back = (app) => h('button.backlink', { type: 'button', onclick: () => app.open('now') }, icon('back', 16), 'Everyone');

// ------------------------------------------------------------------ Chat
export const channelsOf = (app) => ['company', ...new Set(mains(app).map((a) => a.project))];
export function inRoom(app, m, room) {
  if (room === '#company') return m.kind === 'update'
    || (m.kind === 'office' && m.to === '#company')
    || (m.kind === 'lead' && m.to === '#company');
  if (room.startsWith('#')) return m.project === room.slice(1)
    && (['brief', 'report', 'peer', 'update'].includes(m.kind) || m.to === room);
  if (room === 'lead') return (m.from === 'you' && m.to === 'lead') || (m.from === 'lead' && m.to === 'you');
  return (m.from === room && m.to === 'you') || (m.from === 'you' && m.to === room)
    || (m.kind === 'peer' && (m.from === room || m.to === room));
}
export const unread = (app, room) => {
  const seen = app.read[room] || app.born;
  return app.view.messages.filter((m) => m.at > seen && m.from !== 'you' && inRoom(app, m, room)).length;
};
export function chat(app, room) {
  room = room || app.keep.room || '#company';
  app.keep.room = room;
  const a = room.startsWith('#')
    ? null
    : person(app, room),
    rooms = channelsOf(app).map((c) => `#${c}`),
    v = app.view;
  const item = (id, label, lead_) => {
    const n = id === room ? 0 : unread(app, id);
    return h(
      `button.room${id === room ? '.on' : ''}${n ? '.new' : ''}`,
      { type: 'button', 'aria-current': id === room ? 'true' : null, onclick: () => app.open('chat', id) },
      lead_,
      h('span.grow', {}, label),
      n
        ? h('b', {}, n > 99 ? '99+' : n)
        : null
    );
  };
  const all = v.messages.filter((m) => inRoom(app, m, room)),
    roots = new Map(all.filter((m) => m.kind === 'brief').map((m) => [m.thread, m])),
    replies = new Map();
  for (const m of all) if (m.kind === 'report' && roots.has(m.thread)) (
    replies.get(m.thread) || replies.set(m.thread, []).get(m.thread)
  ).push(m);
  const list = all.filter((m) => !(m.kind === 'report' && roots.has(m.thread))).slice(-150), out = [];
  let last = null;
  for (const m of list) {
    const day = dayName(m.at);
    if (!last || dayName(last.at) !== day) {
      out.push(h('div.day', {}, h('span', {}, day)));
      last = null;
    }
    const joined = last
      && last.from === m.from
      && last.kind === m.kind
      && last.to === m.to
      && m.at - last.at < 5 * 60000;
    out.push(message(app, m, joined, replies.get(m.thread), room));
    last = m;
  }
  const members = room === '#company' ? mains(app) : mains(app).filter((x) => `#${x.project}` === room);
  return [
    h(
      'aside.rooms',
      { 'data-scroll': 'rooms' },
      h('h3', {}, 'Channels'),
      rooms.map((r) => item(r, r.slice(1), icon('hash', 15))),
      h('h3', {}, 'Direct messages'),
      item('lead', lead(app).name, avatar(lead(app), 22)),
      mains(app).map((x) => item(x.id, [x.name, job(x)], avatar(x, 22)))
    ),
    h(
      'section.talk',
      {},
      h(
        'header.head',
        {},
        a
          ? avatar(a, 34)
          : h('span.hashbox', {}, icon('hash', 18)),
        h(
          'div.grow',
          {},
          h('h2', {}, a ? [a.name, job(a)] : room.slice(1)),
          h(
            'p',
            {},
            a
              ? (
                room === 'lead' ? 'Hands out work and passes on your messages' : `${STATE[a.state]}. ${a.line}`
              ) : room === '#company'
              ? `Updates from everyone, ${members.length} agents`
              : `${members.length} ${members.length === 1 ? 'agent' : 'agents'} and their helpers`
          )
        ),
        a
          && a.id
          && a.id !== 'lead'
          ? h(
            'button.iconbtn',
            {
              type: 'button',
              title: 'Open agent page',
              'aria-label': 'Open agent page',
              onclick: () => app.open('agent', a.id)
            },
            icon('people', 18)
          )
          : null
      ),
      h(
        'div.messages',
        { 'data-scroll': `chat:${room}`, 'data-stick': '1' },
        out.length
          ? out
          : empty('Nothing here yet', a ? 'Send the first message below.' : 'Updates appear here as agents work.')
      )
    )
  ];
}
const VERB = {
  brief: 'briefed',
  report: 'reported to',
  peer: 'to',
  ask: 'asks',
  update: '',
  prompt: '',
  reply: ''
},
  DELIVERY = { queued: 'Waiting for the lead', taken: 'The lead has it', sent: 'Delivered', failed: 'Not delivered' };
function message(app, m, joined, replies, room) {
  const from = person(app, m.from, m.fromName),
    to = m.to
    && !m.to.startsWith('#')
    && !(m.to === 'you')
    && m.to !== room
    && (m.to || m.toName)
    ? person(app, m.to, m.toName)
    : m.toName
    && !m.to
    ? { name: m.toName }
    : null,
    long = m.text.length > 520
    || m.text.split('\n').length > 9;
  return h(
    `article.msg${joined ? '.joined' : ''}${m.kind === 'ask' ? '.asks' : ''}`,
    {},
    joined
      ? h('time.side', {}, clock(m.at))
      : avatar(from, 34),
    h(
      'div.grow',
      {},
      joined
        ? null
        : h(
          'div.by',
          {},
          from.id
            && !['you', 'lead'].includes(from.id)
            ? h('button.who', { type: 'button', onclick: () => app.open('agent', from.id) }, from.name)
            : h('strong', {}, from.name),
          to
            ? h('span', {}, `${VERB[m.kind] || 'to'} ${to.name}`)
            : m.kind === 'ask'
            ? h('span', {}, 'asks you')
            : null,
          h('time', {}, clock(m.at))
        ),
      m.title
        && ['peer', 'brief'].includes(m.kind)
        ? h('strong.title', {}, m.title)
        : null,
      h(`div.text${long ? '.long' : ''}`, {}, m.text),
      long
        ? h(
          'button.link',
          {
            type: 'button',
            onclick: (e) => {
              const t = e.target.previousElementSibling.classList.toggle('all');
              e.target.textContent = t ? 'Show less' : 'Show all';
            }
          },
          'Show all'
        )
        : null,
      m.status
        && m.from === 'you'
        ? h(`span.sent.${m.status}`, {}, DELIVERY[m.status], m.note ? `: ${m.note}` : '')
        : null,
      replies?.length
        ? h(
          'details.thread',
          {},
          h(
            'summary',
            {},
            `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}, ${ago(replies.at(-1).at)}`
          ),
          replies.map((r) => message(app, r, false, null, room))
        )
        : null
    )
  );
}
export function chatNote(app, room) {
  const a = app.byId.get(room), on = app.view.lead.duty?.on;
  if (a?.dialog) return 'This agent is showing a pop-up, which has to be answered in its own window. A message will reach it after that.';
  if (a && !a.open) return [
    'This session is closed, so it cannot be reached. ',
    h(
      'button.link',
      { type: 'button', onclick: () => copy(resume(a), 'Copied. Paste it into a terminal') },
      'Copy the command that reopens it'
    ),
    '.'
  ];
  if (!on) return [
    'Nobody is on duty, so messages will wait. Type ',
    h('code', {}, app.command),
    ' in Claude Code to put the lead on duty.'
  ];
  if (room === '#company') return 'Goes to every open agent, through the lead.';
  if (room.startsWith('#')) return 'Goes to every open agent in this project, through the lead.';
  return a ? 'The lead passes this on. For approvals, answer in the agent\'s own window.' : '';
}

// ------------------------------------------------------------------ Tasks
export function tasks(app) {
  const v = app.view, col = { todo: [], doing: [], waiting: [], done: [] };
  for (const t of [...v.tasks].reverse()) col[t.status]?.push(taskCard(app, t));
  for (const a of mains(app)) {
    const c = { working: 'doing', stopped: 'doing', waiting: 'waiting', done: 'done' }[a.state];
    if (c) col[c].push(workCard(app, a));
  }
  const people = [['', 'Nobody yet'], ['lead', lead(app).name], ...mains(app).filter((a) => a.open).map((
    a
  ) => [a.id, both(a), a.name])],
    pick = app.keep.assignee
    || '';
  const add = (e) => {
    e.preventDefault();
    const f = e.target, title = f.title_.value.trim();
    if (!title) return f.title_.focus();
    const who = f.who.value;
    app.keep.assignee = '';
    app.post(
      '/api/task',
      {
        op: 'add',
        title,
        assignee: who,
        assigneeName: who ? people.find((p) => p[0] === who)?.at(-1) || '' : ''
      },
      who
        ? 'Added and handed over'
        : 'Added to the board'
    );
    f.reset();
  };
  return [
    head('Task board', 'Your own to-dos, next to what each agent is doing'),
    h(
      'form.addtask',
      { onsubmit: add },
      h('input', {
        name: 'title_',
        placeholder: 'What needs doing?',
        maxlength: '160',
        'aria-label': 'New task',
        'data-keep': 'task'
      }),
      h(
        'select',
        { name: 'who', 'aria-label': 'Give it to' },
        people.map(([id, n]) => h('option', { value: id, selected: id === pick }, n))
      ),
      h('button.btn.main', { type: 'submit' }, 'Add')
    ),
    h(
      'div.board',
      {},
      [['todo', 'To do'], ['doing', 'In progress'], ['waiting', 'Waiting on you'], ['done', 'Done']].map(
        ([k, title]) => h(
          'section.col',
          {
            'data-scroll': `col${k}`,
            ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('over'); },
            ondragleave: (e) => e.currentTarget.classList.remove('over'),
            ondrop: (e) => {
              e.preventDefault();
              e.currentTarget.classList.remove('over');
              const id = e.dataTransfer.getData('text/plain');
              if (/^t\w+$/.test(id)) app.post('/api/task', { id, status: k }, 'Moved');
            }
          },
          h('h3', {}, title, h('b', {}, col[k].length)),
          col[k].length
            ? col[k]
            : h('p.none', {}, 'Nothing here')
        )
      )
    )
  ];
}
function taskCard(app, t) {
  return h(
    'article.card',
    { draggable: true, ondragstart: (e) => e.dataTransfer.setData('text/plain', t.id) },
    h('strong', {}, t.title),
    t.note
      ? h('p', {}, t.note)
      : null,
    h(
      'footer',
      {},
      t.assignee
        ? [
          avatar(person(app, t.assignee, t.assigneeName), 20),
          h('span.grow', {}, person(app, t.assignee, t.assigneeName).name)
        ]
        : h('span.grow', {}, 'Nobody yet'),
      h(
        'select',
        {
          'aria-label': `Move ${t.title}`,
          onchange: (e) => app.post('/api/task', { id: t.id, status: e.target.value }, 'Moved')
        },
        [['todo', 'To do'], ['doing', 'In progress'], ['waiting', 'Waiting'], ['done', 'Done']].map(
          ([k, n]) => h('option', { value: k, selected: k === t.status }, n)
        )
      ),
      h(
        'button.iconbtn',
        {
          type: 'button',
          title: 'Remove',
          'aria-label': `Remove ${t.title}`,
          onclick: () => app.post('/api/task', { op: 'remove', id: t.id }, 'Removed')
        },
        icon('trash', 15)
      )
    )
  );
}
const workCard = (app, a) => h(
  `button.card.work.${a.state}`,
  { type: 'button', onclick: () => app.open('agent', a.id) },
  h('span.cardtop', {}, avatar(a, 22), h('strong', {}, a.name)),
  a.job
    ? h('p.job', {}, a.job)
    : null,
  h('p', {}, a.line),
  a.plan?.length
    ? steps(a.plan)
    : null
);

// ------------------------------------------------------------------ Team
export function team(app) {
  const depts = new Map();
  for (const a of mains(app)) (depts.get(a.department) || depts.set(a.department, []).get(a.department)).push(a);
  const l = lead(app);
  const card = (a, sub, go) => h('button.person', { type: 'button', onclick: go }, avatar(a, 38), h(
    'span.grow',
    {},
    h('strong', {}, a.name),
    a.job
      ? h('small.job', { title: a.job }, a.job)
      : null,
    h(
      `small${STATE[a.state] ? `.${a.state}` : ''}`,
      {},
      STATE[a.state]
        ? h('i')
        : null,
      STATE[a.state]
        ? `${STATE[a.state]}, ${sub.toLowerCase()}`
        : sub
    )
  ));
  return [
    head(
      'Team',
      `${mains(app).length} agents in ${depts.size} ${depts.size === 1 ? 'department' : 'departments'}`
    ),
    h(
      'div.org',
      {},
      h('div.top', {}, h('div.person.you', {}, avatar(YOU, 38), h(
        'span.grow',
        {},
        h('strong', {}, app.config.company || 'You'),
        h('small', {}, app.config.company ? 'You run it' : 'You run the company')
      ))),
      h('div.top', {}, card(l, app.view.lead.duty?.on ? 'On duty' : 'Off duty', () => app.open('chat', 'lead'))),
      h('div.depts', {}, [...depts].map(([d, list]) => h(
        'section.dept',
        {},
        h('h3', {}, d, h('b', {}, list.length)),
        list.map((a) => h(
          'div.branch',
          {},
          card(a, a.role, () => app.open('agent', a.id)),
          helpersOf(app, a.id).length
            ? h('div.helpers', {}, helpersOf(app, a.id).map((x) => h(
              'button.chip',
              { type: 'button', title: x.job, onclick: () => app.open('agent', x.id) },
              avatar(x, 18),
              x.name
            )))
            : null
        ))
      )))
    ),
    h('p.note', {}, 'A role is worked out from what an agent mostly does. Set departments in Settings.')
  ];
}

// ------------------------------------------------------------------ Reports
export function reports(app, tab) {
  tab = tab || app.keep.report || 'standup';
  app.keep.report = tab;
  const tabs = [['standup', 'Standup'], ['timeline', 'Timeline'], ['usage', 'Usage'], ['overlaps', 'Overlaps']];
  return [
    head('Reports', null),
    h('nav.tabs', {}, tabs.map(([k, n]) => h(
      `button${k === tab ? '.on' : ''}`,
      { type: 'button', 'aria-pressed': String(k === tab), onclick: () => app.open('reports', k) },
      n,
      k === 'overlaps'
        && app.view.conflicts.length
        ? h('b', {}, app.view.conflicts.length)
        : null
    ))),
    ({ standup, timeline, usage, overlaps }[tab] || standup)(app)
  ];
}
function standup(app) {
  const depts = new Map();
  for (const s of app.view.standup) {
    const a = app.byId.get(s.id);
    if (a && (s.before.length || s.today.length || s.next || s.blocked)) (
      depts.get(a.department) || depts.set(a.department, []).get(a.department)
    ).push([a, s]);
  }
  const text = () => [...depts].map(
    ([d, rows]) => [`*${d}*`, ...rows.map(
      ([a, s]) => [
        `• ${a.job ? `${a.job} (${a.name})` : a.name}`,
        s.before.length
          && `   Before: ${s.before.join(' ')}`,
        s.today.length
          && `   Today: ${s.today.join(' ')}`,
        s.next
          && `   Now: ${s.next}`,
        s.blocked
          && `   Blocked: ${s.blocked}`
      ].filter(Boolean).join('\n')
    )].join('\n')
  ).join('\n\n');
  if (!depts.size) return empty('Nothing to report', 'Nobody has worked in the last three days.');
  const part = (k, v, c) => (
    v?.length ? h(`div.part${c ? `.${c}` : ''}`, {}, h('b', {}, k), h('span', {}, Array.isArray(v) ? v.join(' ') : v)) : null
  );
  return h(
    'div',
    {},
    h(
      'div.toolbar',
      {},
      h('span.grow', {}, new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
      button('Copy for a message', () => copy(text(), 'Copied'), 'small', 'copy')
    ),
    [...depts].map(([d, rows]) => h('section.group', {}, h('h3', {}, d), rows.map(([a, s]) => h(
      'article.stand',
      {},
      avatar(a, 34),
      h(
        'div.grow',
        {},
        h('strong', {}, a.name, job(a)),
        part('Before', s.before),
        part('Today', s.today),
        part('Now', s.next),
        part('Blocked', s.blocked, 'bad')
      )
    ))))
  );
}
function tip(app, e, lines) {
  const t = app.tip;
  if (!lines) { t.hidden = true; return; }
  t.replaceChildren(...lines.map((x, i) => h(i ? 'span' : 'strong', {}, x)));
  t.hidden = false;
  const r = t.getBoundingClientRect();
  t.style.left = `${Math.min(innerWidth - r.width - 8, Math.max(8, e.clientX - r.width / 2))}px`;
  t.style.top = `${e.clientY - r.height - 14 < 8 ? e.clientY + 18 : e.clientY - r.height - 14}px`;
}
function timeline(app) {
  const hours = app.keep.hours
    || 12,
    end = app.view.now,
    start = end - hours * 3600000,
    rows = mains(app).filter((a) => a.spans?.some((s) => s.e > start)),
    W = 1000,
    x = (t) => Math.max(0, (t - start) / (end - start)) * W,
    label = { work: 'Working', wait: 'Waiting for you' },
    dur = (ms) => {
      const m = Math.max(1, Math.round(ms / 60000));
      return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
    },
    marks = [];
  const step = hours > 12 ? 4 : hours > 6 ? 2 : 1, d = new Date(start);
  d.setMinutes(0, 0, 0);
  for (let t = d.getTime() + 3600000; t < end; t += 3600000) if (new Date(t).getHours() % step === 0) marks.push(t);
  const total = (a, k) => a.spans.filter((s) => s.k === k).reduce(
    (n, s) => n + Math.max(0, Math.min(end, s.e) - Math.max(start, s.s)),
    0
  );
  return h(
    'div',
    {},
    h(
      'div.toolbar',
      {},
      h('span.legend', {}, h('i.work'), 'Working', h('i.wait'), 'Waiting for you'),
      h('span.grow'),
      h('span.seg', {}, [6, 12, 24].map((n) => h(
        `button${n === hours ? '.on' : ''}`,
        {
          type: 'button',
          'aria-pressed': String(n === hours),
          onclick: () => { app.keep.hours = n; app.render(true); }
        },
        `${n} h`
      )))
    ),
    rows.length
      ? h(
        'div.gantt',
        {},
        rows.map((a) => h(
          'div.lane',
          {},
          h(
            'button.who',
            { type: 'button', title: both(a), onclick: () => app.open('agent', a.id) },
            avatar(a, 22),
            h('span', {}, a.name, job(a))
          ),
          svg(
            'svg',
            {
              viewBox: `0 0 ${W} 22`,
              preserveAspectRatio: 'none',
              role: 'img',
              'aria-label': `${a.name}: worked ${dur(total(a, 'work'))}`
            },
            marks.map((t) => svg('line', { x1: x(t), x2: x(t), y1: 0, y2: 22, class: 'grid' })),
            a.spans.filter((s) => s.e > start).map((s) => svg('rect', {
              x: x(s.s),
              y: 5,
              width: Math.max(3, x(s.e) - x(s.s)),
              height: 12,
              rx: 2,
              class: s.k,
              onpointermove: (e) => tip(app, e, [label[s.k], `${clock(s.s)} to ${clock(s.e)}, ${dur(s.e - s.s)}`]),
              onpointerleave: () => tip(app)
            }))
          )
        )),
        h('div.axis', {}, h('span'), h('div', {}, marks.map((t) => h('time', { vars: { '--x': `${x(t) / 10}%` } }, clock(t))))),
        h('details.group', {}, h('summary', {}, 'As a table'), h(
          'table',
          {},
          h('thead', {}, h('tr', {}, ['Agent', 'Working', 'Waiting for you'].map((t) => h('th', {}, t)))),
          h('tbody', {}, rows.map((a) => h(
            'tr',
            {},
            h('td', {}, both(a)),
            h('td', {}, total(a, 'work') ? dur(total(a, 'work')) : '0'),
            h('td', {}, total(a, 'wait') ? dur(total(a, 'wait')) : '0')
          )))
        ))
      )
      : empty('Quiet so far', `Nobody has worked in the last ${hours} hours.`)
  );
}
function usage(app) {
  const u = app.view.usage,
    max = Math.max(1, ...u.days.map((d) => d.tokens)),
    W = 520,
    H = 150,
    bw = W / u.days.length,
    today = u.days.at(-1),
    costs = mains(app).filter((a) => a.cost).sort((a, b) => b.cost - a.cost).filter(
      (a, i, l) => !i || a.cost !== l[i - 1].cost
    ).slice(0, 8),
    date = (d) => new Date(`${d}T12:00`),
    bars = (rows) => {
      const m = Math.max(1, ...rows.map((r) => r.tokens));
      return h('div.hbars', {}, rows.slice(0, 8).map((r) => h(
        'div',
        {},
        h('span', {}, r.name),
        h('i', { vars: { '--w': `${r.tokens / m * 100}%` } }),
        h('b', {}, short(r.tokens))
      )));
    };
  return h(
    'div',
    {},
    h('p.lead', {}, `${short(today.tokens)} output tokens today`),
    h('div.chart', {}, svg(
      'svg',
      { viewBox: `0 0 ${W} ${H + 22}`, role: 'img', 'aria-label': 'Output tokens per day' },
      svg('line', { x1: 0, x2: W, y1: H, y2: H, class: 'base' }),
      u.days.map((d, i) => {
        const hgt = d.tokens
          ? Math.max(2, d.tokens / max * (H - 18))
          : 0,
          bx = i * bw + Math.max(2, bw * 0.18),
          w = bw - Math.max(4, bw * 0.36),
          r = Math.min(4, hgt, w / 2),
          t = svg('text', { x: i * bw + bw / 2, y: H + 16, class: 'tick' });
        t.textContent = date(d.day).toLocaleDateString(undefined, u.days.length > 8 ? { day: 'numeric' } : { weekday: 'short' });
        const top = d.tokens === max ? svg('text', { x: i * bw + bw / 2, y: H - hgt - 5, class: 'val' }) : null;
        if (top) top.textContent = short(d.tokens);
        return svg(
          'g',
          {
            onpointermove: (e) => tip(app, e, [
              `${d.tokens.toLocaleString()} tokens`,
              date(d.day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
            ]),
            onpointerleave: () => tip(app)
          },
          svg('rect', { x: i * bw, y: 0, width: bw, height: H, class: 'hit' }),
          hgt
            ? svg('path', {
              class: `bar${i === u.days.length - 1 ? ' now' : ''}`,
              d: `M${bx} ${H}V${H - hgt + r}q0 ${-r} ${r} ${-r}H${bx + w - r}q${r} 0 ${r} ${r}V${H}Z`
            })
            : null,
          t,
          top
        );
      })
    )),
    h('section.block', {}, h('h3', {}, 'By project'), bars(u.projects)),
    h('section.block', {}, h('h3', {}, 'By model'), bars(u.models.map((m) => ({ ...m, name: model(m.name) })))),
    costs.length
      ? h('section.block', {}, h('h3', {}, 'Recorded cost per session'), h('table', {}, h(
        'tbody',
        {},
        costs.map((a) => h('tr', {}, h('td', {}, both(a)), h('td', {}, `$${a.cost.toFixed(2)}`)))
      )))
      : null,
    h(
      'p.note',
      {},
      'Output tokens, counted from the logs on this computer. Costs are Claude Code\'s own estimates; a subscription is not billed this way.'
    )
  );
}
function overlaps(app) {
  const c = app.view.conflicts, stuck = mains(app).filter((a) => a.warnings?.some((w) => w.kind !== 'overlap'));
  return h(
    'div',
    {},
    c.length
      ? [
        h(
          'p.lead',
          {},
          `${c.length} ${c.length === 1 ? 'file was' : 'files were'} changed by more than one agent in the last day. Check these before merging.`
        ),
        c.map((x) => h(
          'article.overlap',
          {},
          h('strong', {}, x.file.split('/').slice(-2).join('/')),
          h('div', {}, x.agents.map((i) => app.byId.get(i)).filter(Boolean).map((a) => h(
            'button.chip',
            { type: 'button', onclick: () => app.open('agent', a.id) },
            avatar(a, 18),
            both(a),
            a.branch
              ? h('small', {}, a.branch)
              : null
          )))
        ))
      ]
      : empty('No overlaps', 'No file was changed by more than one agent in the last day.'),
    stuck.length
      ? h('section.group', {}, h('h3', {}, 'May be stuck'), stuck.map((a) => row(
        app,
        a,
        a.warnings.find((w) => w.kind !== 'overlap').text
      )))
      : null
  );
}

// ------------------------------------------------------------------ Settings
export function settings(app) {
  const c = app.config,
    set = (k, v) => app.save({ [k]: v }),
    line = (label, hint, control) => h(
      'label.set',
      {},
      h('span.grow', {}, h('strong', {}, label), hint && h('small', {}, hint)),
      control
    ),
    text = (k, ph, n) => h('input', {
      value: c[k],
      placeholder: ph,
      maxlength: String(n),
      'data-keep': k,
      onchange: (e) => set(k, e.target.value)
    }),
    pick = (k, opts) => h(
      'select',
      { onchange: (e) => set(k, e.target.value) },
      opts.map(([v, n]) => h('option', { value: v, selected: v === c[k] }, n))
    ),
    num = (k, a, b) => h('input.num', {
      type: 'number',
      min: String(a),
      max: String(b),
      value: String(c[k]),
      'data-keep': k,
      onchange: (e) => set(k, Number(e.target.value))
    }),
    flag = (k, on) => h('input.switch', {
      type: 'checkbox',
      checked: !!c[k],
      onchange: async (e) => {
        if (on && e.target.checked && !(await on())) { e.target.checked = false; return; }
        set(k, e.target.checked);
      }
    });
  const folders = [...new Map(mains(app).map((a) => [a.folder || a.project, a])).entries()],
    saveP = (f, k, v) => app.save({ projects: { ...c.projects, [f]: { ...c.projects[f], [k]: v } } });
  return [
    head('Settings', app.view.configProblem || null),
    h(
      'div.themes',
      { role: 'radiogroup', 'aria-label': 'Office design' },
      Object.entries(THEMES).map(([k, t]) => h(
        `button.theme.${k}${k === c.theme ? '.on' : ''}`,
        {
          type: 'button',
          role: 'radio',
          'aria-checked': String(k === c.theme),
          onclick: () => set('theme', k)
        },
        h('img', { src: `pictures/${k}.jpg`, alt: '', width: '320', height: '180' }),
        h('strong', {}, t.name),
        h('small', {}, t.note)
      ))
    ),
    h(
      'section.group',
      {},
      line('Light', 'Follow the clock, or fix it', pick('light', [
        ['auto', 'Follow the clock'],
        ['day', 'Day'],
        ['evening', 'Evening'],
        ['night', 'Night']
      ])),
      line('Picture', 'Light is for older computers', pick('quality', [['full', 'Full quality'], ['light', 'Light']])),
      line('Name tags', null, pick('labels', [['auto', 'When useful'], ['always', 'Always'], ['off', 'Off']]))
    ),
    h(
      'section.group',
      {},
      h('h3', {}, 'Company'),
      line('Company name', null, text('company', 'Deskfloor', 40)),
      line('Team lead\'s name', null, text('leadName', 'Team lead', 30))
    ),
    h(
      'section.group',
      {},
      h('h3', {}, 'What counts'),
      line('Days to show', null, num('days', 1, 90)),
      line('Hours finished agents stay', null, num('doneHours', 1, 336)),
      line('Days a question stays open', null, num('askDays', 1, 30))
    ),
    h(
      'section.group',
      {},
      h('h3', {}, 'Alerts'),
      line('Tell me when someone needs me', 'A browser notification', flag('notifications', async () => {
        if (!('Notification' in window)) { toast('This browser has no notifications'); return false; }
        const ok = (await Notification.requestPermission()) === 'granted';
        if (!ok) toast('Notifications are blocked in this browser');
        return ok;
      })),
      line('Chime', 'A soft sound with each alert', flag('sound'))
    ),
    h(
      'section.group',
      {},
      h('h3', {}, 'Sharing your screen'),
      line('Privacy mode', 'Replaces names and text with stand-ins', flag('privacy')),
      line('Wall display', 'Hides the panels and tours the office', button('Start', () => app.wall(true), 'small', 'screen'))
    ),
    mains(app).length
      && !c.privacy
      ? h(
        'section.group',
        {},
        h('h3', {}, 'Agents'),
        h(
          'p.note',
          {},
          'Everyone gets a random name and keeps it. Type your own to change it, or clear it to go back.'
        ),
        h('div.people', { 'data-scroll': 'people' }, mains(app).map((a) => h(
          'label',
          {},
          avatar(a, 26),
          h('input', {
            value: c.names[a.id]
              || '',
            placeholder: c.names[a.id]
              ? 'Random name'
              : a.name,
            maxlength: '40',
            'aria-label': `Name for ${a.job || a.name}`,
            'data-keep': `p${a.id}`,
            onchange: (e) => {
              const names = { ...c.names }, v = e.target.value.trim();
              if (v) names[a.id] = v; else delete names[a.id];
              app.save({ names });
            }
          }),
          h('small', { title: a.job }, a.job)
        )))
      )
      : null,
    folders.length
      ? h('section.group', {}, h('h3', {}, 'Projects'), h('div.projects', {}, folders.map(([f, a]) => h(
        'div',
        {},
        h('input', {
          type: 'color',
          value: a.color,
          'aria-label': `Colour for ${f}`,
          onchange: (e) => saveP(f, 'color', e.target.value)
        }),
        h('input', {
          value: c.projects[f]?.name
            || '',
          placeholder: a.project,
          maxlength: '40',
          'aria-label': `Name for ${f}`,
          'data-keep': `n${f}`,
          onchange: (e) => saveP(f, 'name', e.target.value)
        }),
        h('input', {
          value: c.projects[f]?.department
            || '',
          placeholder: a.department === a.project
            ? 'Department'
            : a.department,
          maxlength: '40',
          'aria-label': `Department for ${f}`,
          'data-keep': `d${f}`,
          onchange: (e) => saveP(f, 'department', e.target.value)
        })
      ))))
      : null,
    h('p.note', {}, 'Saved in ~/.claude/deskfloor/config.json. Everything stays on this computer.')
  ];
}
