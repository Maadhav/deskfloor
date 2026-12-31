// Big teams get floors. A floor holds one room of people who can still be read at a glance, and a department sits together where it fits.
export const ROOM = 20, OWN = 8; // desks in a room, and how many people earn a department its own floor

const dept = (a) => a.department || a.project || 'Everyone else';

export class Floors {
  constructor() { this.at = new Map(); this.here = 1; this.next = 1; this.list = []; }
  add() { return this.next++; }
  count(f) {
    let n = 0;
    for (const x of this.at.values()) if (x === f) n++;
    return n;
  }
  // The first time, people are sorted into floors. After that everyone keeps their floor and only newcomers are placed.
  sync(agents) {
    const mains = agents.filter((a) => !a.parent), ids = new Set(mains.map((a) => a.id));
    for (const id of this.at.keys()) if (!ids.has(id)) this.at.delete(id);
    if (!this.at.size) { this.next = 1; this.fill(mains); } else for (const a of mains) if (!this.at.has(a.id)) this.at.set(
      a.id,
      this.seat(a, mains)
    );
    const floors = new Map();
    for (const a of mains) {
      const f = this.at.get(a.id);
      (floors.get(f) || floors.set(f, []).get(f)).push(a);
    }
    this.list = [...floors].sort((x, y) => x[0] - y[0]).map(([id, people]) => {
      const by = new Map();
      for (const a of people) by.set(dept(a), (by.get(dept(a)) || 0) + 1);
      const names = [...by].sort((x, y) => y[1] - x[1]).map(([k]) => k),
        n = (s) => people.filter((a) => a.state === s).length;
      return {
        id,
        names,
        name: names.length === 1
          ? names[0]
          : names.length === 2
          ? names.join(' and ')
          : `${names[0]} and ${names.length - 1} more`,
        people: people.length,
        waiting: n('waiting'),
        stopped: n('stopped'),
        working: n('working')
      };
    });
    const seen = new Map();
    for (const f of this.list) seen.set(f.name, (seen.get(f.name) || 0) + 1);
    const k = new Map();
    for (const f of this.list) if (seen.get(f.name) > 1) {
      const i = (k.get(f.name) || 0) + 1;
      k.set(f.name, i);
      f.name = `${f.name} ${i}`;
    }
    if (!this.list.some((f) => f.id === this.here)) this.here = this.list[0]?.id ?? 1;
    return this.list;
  }
  fill(mains) {
    if (mains.length <= ROOM) {
      const f = this.add();
      for (const a of mains) this.at.set(a.id, f);
      return;
    }
    const groups = new Map();
    for (const a of mains) (groups.get(dept(a)) || groups.set(dept(a), []).get(dept(a))).push(a);
    const small = [], put = (list) => {
      const f = this.add();
      for (const a of list) this.at.set(a.id, f);
      return f;
    };
    for (const g of [...groups.values()].sort((x, y) => y.length - x.length)) {
      while (g.length > ROOM) put(g.splice(0, ROOM));
      if (g.length >= OWN) put(g); else if (g.length) small.push(g);
    }
    const shared = new Map();
    for (const g of small) {
      let best = null;
      for (const [f, n] of shared) if (n + g.length <= ROOM && (best === null || n > shared.get(best))) best = f;
      if (best === null) shared.set(put(g), g.length); else {
        for (const a of g) this.at.set(a.id, best);
        shared.set(best, shared.get(best) + g.length);
      }
    }
  }
  seat(a, mains) {
    const load = new Map(), mine = new Set();
    for (const x of mains) {
      const f = this.at.get(x.id);
      if (f === undefined) continue;
      load.set(f, (load.get(f) || 0) + 1);
      if (dept(x) === dept(a)) mine.add(f);
    }
    const free = [...load].filter(([, n]) => n < ROOM).sort((x, y) => mine.has(y[0]) - mine.has(x[0]) || x[1] - y[1]);
    return free.length ? free[0][0] : this.add();
  }
  of(a) { return a ? this.at.get(a.parent || a.id) : undefined; }
}
