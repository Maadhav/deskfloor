// A pretend team, for trying the office out (?demo=1). Nothing here comes from your computer.
import { PALETTE } from './office.js';
const M = 60000, H = 60 * M;
const steps = (done, names) => names.map((text, i) => ({
  text,
  status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending'
}));
export function demoView() {
  const now = Date.now(), t = Math.floor(now / 9000), pick = (a, k = 0) => a[(t + k) % a.length];
  const A = (o) => ({
    parent: null,
    open: true,
    started: now - 3 * H,
    last: now - 20000,
    model: 'claude-opus-5-6',
    plan: [],
    tokens: 84000,
    tokensToday: 41000,
    cost: 3.2,
    tools: 120,
    files: [],
    fileCount: 0,
    branch: 'main',
    cwd: '/work/shop-web',
    helpers: { total: 0, working: 0 },
    warnings: [],
    log: [],
    spans: [],
    ...o
  });
  const live = [
    ['Running the test suite', 'terminal'],
    ['Editing checkout.ts', 'code'],
    ['Reading payment-client.ts', 'read'],
    ['Editing cart-summary.tsx', 'code']
  ],
    live2 = [['Searching the code', 'read'], ['Writing migration 0042', 'code'], ['Running a command', 'terminal']];
  const s = (...a) => a.map(([from, to, k]) => ({ s: now - from * M, e: now - to * M, k }));
  const agents = [
    A({
      id: 'a1',
      job: 'Checkout redesign',
      project: 'shop-web',
      color: PALETTE[0],
      state: 'working',
      line: pick(live)[0],
      kind: pick(live)[1],
      branch: 'checkout-v2',
      plan: steps(3, [
        'Read the current flow',
        'Agree the new steps',
        'Build the address form',
        'Build the payment step',
        'Write the tests',
        'Check on a phone'
      ]),
      files: ['src/checkout/checkout.ts', 'src/checkout/address-form.tsx', 'src/cart/cart-summary.tsx'],
      fileCount: 3,
      helpers: { total: 3, working: 2 },
      prompt: { text: 'Redesign the checkout so it fits on one page', at: now - 2 * H },
      recap: {
        at: now - 40 * M,
        text: 'The address form is finished and works on a phone. Payment is next.'
      },
      spans: s([170, 128, 'work'], [128, 121, 'wait'], [121, 60, 'work'], [52, 0, 'work']),
      warnings: [{ kind: 'overlap', text: 'Also being edited by Elio: cart-summary.tsx' }]
    }),
    A({
      id: 'a1h1',
      parent: 'a1',
      job: 'Test writer',
      type: 'general-purpose',
      state: 'working',
      line: 'Writing address-form.test.tsx',
      kind: 'code'
    }),
    A({
      id: 'a1h2',
      parent: 'a1',
      job: 'Accessibility check',
      type: 'Explore',
      state: 'working',
      line: 'Reading form-field.tsx',
      kind: 'read'
    }),
    A({
      id: 'a1h3',
      parent: 'a1',
      job: 'Find old styles',
      type: 'Explore',
      state: 'done',
      line: 'Report handed back',
      kind: 'read'
    }),
    A({
      id: 'a2',
      job: 'Release notes 4.2',
      project: 'docs',
      color: PALETTE[4],
      state: 'waiting',
      line: 'Publish the notes now, or wait for the billing fix?',
      kind: 'ask',
      cwd: '/work/docs',
      recap: {
        at: now - 6 * M,
        text: 'The notes are written and checked. Two items mention the billing fix, which has not landed.'
      },
      last: now - 6 * M,
      spans: s([96, 6, 'work'], [6, 0, 'wait'])
    }),
    A({
      id: 'a3',
      job: 'Orders database',
      project: 'orders-api',
      color: PALETTE[2],
      state: 'working',
      line: pick(live2)[0],
      kind: pick(live2)[1],
      branch: 'orders-index',
      cwd: '/work/orders-api',
      plan: steps(1, ['Measure the slow queries', 'Add the index', 'Run on a copy', 'Write it up']),
      helpers: { total: 1, working: 1 },
      spans: s([74, 40, 'work'], [33, 0, 'work'])
    }),
    A({
      id: 'a3h1',
      parent: 'a3',
      job: 'Query timings',
      type: 'general-purpose',
      state: 'working',
      line: 'Running a command',
      kind: 'terminal'
    }),
    A({
      id: 'a4',
      job: 'Cart bug',
      project: 'shop-web',
      color: PALETTE[1],
      state: 'stopped',
      line: 'Usage limit reached. It can carry on at 6 pm.',
      kind: 'error',
      last: now - 52 * M,
      branch: 'fix-cart-total',
      files: ['src/cart/cart-summary.tsx'],
      fileCount: 1,
      spans: s([130, 52, 'work'])
    }),
    A({
      id: 'a5',
      job: 'Search speed',
      project: 'search',
      color: PALETTE[3],
      state: 'done',
      line: 'Finished',
      kind: 'read',
      last: now - 95 * M,
      cwd: '/work/search',
      recap: {
        at: now - 95 * M,
        text: 'Search is about three times faster on the sample data. The change is in a pull request.'
      },
      spans: s([260, 95, 'work'])
    }),
    A({
      id: 'a6',
      job: 'Phone app icons',
      project: 'mobile',
      color: PALETTE[5],
      state: 'asleep',
      line: 'No recent work',
      kind: 'sleep',
      open: false,
      last: now - 50 * H,
      cwd: '/work/mobile'
    }),
  ];
  const msg = (id, ago, from, to, kind, text) => ({ id, at: now - ago * M, from, to, kind, text });
  const first = {
    a1: 'Mika',
    a1h1: 'Otto',
    a1h2: 'Suki',
    a1h3: 'Fen',
    a2: 'Amara',
    a3: 'Ravi',
    a3h1: 'Juno',
    a4: 'Elio',
    a5: 'Freya',
    a6: 'Kofi'
  };
  for (const a of agents) a.name = first[a.id];
  const messages = [
    msg('m1', 118, 'a1', 'a1h3', 'brief', 'Find every place that still uses the old button styles.'),
    msg('m2', 96, 'a1h3', 'a1', 'report', 'Eleven files still use them. The list is grouped by folder.'),
    msg('m3', 41, 'you', 'a3', 'you', 'Try it on a copy of the database first.'),
    msg(
      'm4',
      39,
      'a3',
      'you',
      'reply',
      'Yes. I will run it on the copy and send timings before touching the real one.'
    ),
    msg('m5', 12, 'a1', 'a1h1', 'brief', 'Write tests for the new address form.'),
    msg('m6', 6, 'a2', 'you', 'ask', 'Publish the notes now, or wait for the billing fix?')
  ];
  const day = (k) => {
    const d = new Date(now - k * 24 * H);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const recaps = agents.filter((a) => a.recap).map((a) => ({ id: a.id, at: a.recap.at, text: a.recap.text })).sort(
    (a, b) => b.at - a.at
  );
  return {
    demo: true,
    now,
    days: 7,
    ready: true,
    agents,
    messages,
    lead: {
      headline: '1 agent needs you. 2 agents are working with 3 helpers.',
      waiting: 1,
      working: 2,
      stopped: 1,
      done: 1,
      asleep: 1,
      helpersWorking: 3,
      helpersToday: 4,
      tokensToday: 214000,
      recaps,
      duty: { on: true, name: 'Office desk' }
    },
    usage: {
      days: [6, 5, 4, 3, 2, 1, 0].map((k, i) => ({ day: day(k), tokens: [96, 184, 141, 262, 38, 173, 214][i] * 1000 })),
      projects: [['shop-web', 512], ['orders-api', 221], ['docs', 143], ['search', 154], ['mobile', 78]].map(
        ([name, n]) => ({ name, tokens: n * 1000 })
      ),
      models: [['claude-opus-5-6', 806], ['claude-sonnet-5-6', 302]].map(([name, n]) => ({ name, tokens: n * 1000 }))
    }
  };
}

// A bigger pretend company, for seeing how a full building looks (?demo=100).
const MORE = 'Ada Akira Alba Amir Ana Anders Anika Arlo Asha Aya Bas Bea Bodhi Carmen Cleo Dara Dov Eero Eli Elsa Emeka Enzo Esme Ezra Farah Felix Gaia Gus Hana Hugo Ida Ines Ivo Jaya Jonah Kaia Kai Keiko Lara Leif Lena Leo Lina Luca Lulu Maia Malik Mara Mateo Mei Milo Mina Nadia Nia Nico Nils Noor Nova Odin Olga Omar Oona Orla Oscar Pia Priya Quinn Rafa Remy Rhea Rio Rosa Rumi Sami Sana Selma Shay Siri Sol Soren Tala Tariq Tess Theo Tomas Uma Vera Vik Willa Xena Yara Yuki Zara Zeke Zola Bruno Dalia Edda Femi Greta Hiro Isla Juna Kesi Lars Marta Nuno Orin Petra Rune Sora'.split(
  ' '
);
const WORK = [
  ['Storefront', 'shop-web', [
    'Product page speed',
    'Gift cards',
    'Basket on phones',
    'Size guide',
    'Saved items',
    'Search filters',
    'Guest checkout',
    'Photo zoom',
    'Stock labels',
    'Delivery dates',
    'Refund page'
  ]],
  ['Platform', 'orders-api', [
    'Order events',
    'Rate limits',
    'Nightly backups',
    'Login tokens',
    'Queue retries',
    'Payment hooks',
    'Error budget',
    'Cache rules',
    'Audit log'
  ]],
  ['Data', 'insights', ['Weekly sales report', 'Churn study', 'Event names', 'Forecast model', 'Data quality', 'Cohort charts']],
  ['Design', 'design-kit', ['Button family', 'Colour tokens', 'Icon set', 'Empty states', 'Dark theme']],
  ['Content', 'docs', ['Help centre', 'Launch post', 'API guide', 'Translations', 'Style guide']],
  ['Growth', 'campaigns', ['Spring email', 'Landing test', 'Referral page', 'Ad copy']],
  ['Security', 'guard', ['Access review', 'Key rotation', 'Dependency scan']]
];
export function crowd(v, n) {
  const have = v.agents.filter((a) => !a.parent).length;
  if (!(n > have)) return v;
  n = Math.min(n, 400);
  const now = v.now, share = [0.27, 0.22, 0.15, 0.12, 0.1, 0.08, 0.06];
  for (let i = have; i < n; i++) {
    let u = ((i * 0.618034) % 1), d = 0;
    while (d < 6 && u > share[d]) u -= share[d++];
    const [department, project, jobs] = WORK[d],
      r = (i * 0.7548777 + 0.13) % 1,
      state = r < 0.5
      ? 'working'
      : r < 0.56
      ? 'waiting'
      : r < 0.59
      ? 'stopped'
      : r < 0.8
      ? 'done'
      : 'asleep',
      kind = ['code', 'terminal', 'read', 'web', 'data'][i % 5],
      a = {
        ...v.agents[0],
        id: `c${i}`,
        name: `${MORE[i % MORE.length]}${i >= MORE.length ? ` ${'ABCDEFGH'[Math.floor(i / MORE.length) % 8]}` : ''}`,
        job: jobs[i % jobs.length],
        department,
        project,
        role: 'Engineer',
        cwd: `/work/${project}`,
        branch: 'main',
        color: PALETTE[(i * 7) % PALETTE.length],
        state,
        kind,
        plan: i % 3
          ? []
          : steps(i % 5, ['Read', 'Plan', 'Build', 'Test', 'Write up']),
        files: [],
        fileCount: 0,
        prompt: null,
        recap: null,
        warnings: [],
        log: [],
        helpers: { total: 0, working: 0 },
        last: now - i * 7 * M,
        tokensToday: 9000 + (i * 7919) % 60000,
        line: {
          working: {
            code: 'Editing files',
            terminal: 'Running the tests',
            read: 'Reading the code',
            web: 'Looking something up',
            data: 'Going through the numbers'
          }[kind],
          waiting: 'Which of these two should I use?',
          stopped: 'Usage limit reached',
          done: 'Finished',
          asleep: 'No recent work'
        }[state],
        spans: [{ s: now - (60 + (i * 37) % 200) * M, e: now - (i * 13) % 50 * M, k: 'work' }]
      };
    v.agents.push(a);
    if (state === 'working' && i % 4 === 0) {
      a.helpers = { total: 1, working: 1 };
      v.agents.push({
        ...a,
        id: `c${i}h`,
        parent: a.id,
        name: `${MORE[(i * 5 + 3) % MORE.length]} H`,
        job: 'Second pair of eyes',
        type: 'Explore',
        plan: [],
        spans: [],
        line: 'Reading the code',
        kind: 'read'
      });
    }
  }
  const mains = v.agents.filter((a) => !a.parent),
    k = (s) => mains.filter((a) => a.state === s).length,
    hw = v.agents.filter((a) => a.parent && a.state === 'working').length;
  Object.assign(v.lead, {
    waiting: k('waiting'),
    working: k('working'),
    stopped: k('stopped'),
    done: k('done'),
    asleep: k('asleep'),
    helpersWorking: hw,
    headline: `${k('waiting')} ${k('waiting') === 1 ? 'agent needs' : 'agents need'} you. ${k('working')} agents are working with ${hw} ${hw === 1 ? 'helper' : 'helpers'}.`
  });
  return v;
}
