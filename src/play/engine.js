// engine.js - the house rules and the strategy behind the coach. No page code here.
// Ported from the C++ simulator; test.js checks that both make the same choices.
const HIDDEN = 20, EMPTY = 30, MEAN = 760 / 150;
const COUNT = [5, 10, 15, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]; // how many of -2, -1, 0, 1 ... 12
const HOUSE = { rows: 4, cols: 6, flips: 4, swaps: 2, set: 3, match: 'both', last: 1, double: true, target: 100 }; // our rules
let SETUP = HOUSE, ROWS, COLS, CARDS, LINES, THROUGH, NEAR;
const at = (r, c) => c * ROWS + r;
function useSetup(s) { // call before dealing or thinking
  SETUP = s = { ...HOUSE, ...s }; ROWS = s.rows; COLS = s.cols; CARDS = ROWS * COLS; LINES = [];
  const run = () => Array.from({ length: s.set }, (_, k) => k), across = s.match !== 'cols', down = s.match !== 'rows';
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (across && c + s.set <= COLS) LINES.push(run().map(k => at(r, c + k)));
    if (down && r + s.set <= ROWS) LINES.push(run().map(k => at(r + k, c)));
  }
  THROUGH = Array.from({ length: CARDS }, (_, i) => LINES.filter(l => l.includes(i)));
  // slots one or two steps away in line, and where a third matching card could go
  NEAR = Array.from({ length: CARDS }, (_, i) => {
    const r = i % ROWS, c = (i - r) / ROWS, out = [], on = (y, x) => y >= 0 && y < ROWS && x >= 0 && x < COLS ? at(y, x) : -1;
    for (const [dy, dx] of [...(down ? [[1, 0], [-1, 0]] : []), ...(across ? [[0, 1], [0, -1]] : [])]) {
      const one = on(r + dy, c + dx), two = on(r + 2 * dy, c + 2 * dx), back = on(r - dy, c - dx);
      if (one >= 0) out.push({ other: one, need: [two, back], touching: true });
      if (two >= 0) out.push({ other: two, need: [one], touching: false });
    }
    return out;
  });
}
useSetup(HOUSE);

const Rules = {
  deal(players, starter, rand = Math.random) {
    const deck = [], packs = Math.ceil((players * CARDS + 25) / 150); COUNT.forEach((n, k) => { for (let i = 0; i < n * packs; i++) deck.push(k - 2); });
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    let id = 0;
    const boards = Array.from({ length: players }, () => ({ card: deck.splice(0, CARDS), see: Array(CARDS).fill(HIDDEN), id: Array.from({ length: CARDS }, () => ++id) }));
    for (const b of boards) for (let k = 0; k < Math.min(SETUP.flips, CARDS - 1); k++) { let i = at(k % ROWS, (k + Math.floor(k / ROWS)) % COLS); while (b.see[i] !== HIDDEN) i = (i + 1) % CARDS; b.see[i] = b.card[i]; }
    return { boards, deck, pile: [deck.pop()], turn: starter, ender: -1, left: 0, over: false, turns: 0, nextId: id };
  },
  hidden: b => b.see.filter(v => v === HIDDEN).length,
  points: b => b.see.reduce((s, v) => v < HIDDEN ? s + v : s, 0),
  draw(g) {
    if (!g.deck.length) { const top = g.pile.pop(); g.deck = g.pile; g.pile = [top]; for (let i = g.deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [g.deck[i], g.deck[j]] = [g.deck[j], g.deck[i]]; } }
    return g.deck.pop();
  },
  replace(g, i, v) { const b = g.boards[g.turn], out = b.card[i]; b.card[i] = b.see[i] = v; b.id[i] = ++g.nextId; return out; },
  findSet: see => LINES.find(l => see[l[0]] < HIDDEN && l.every(i => see[i] === see[l[0]])),
  // removes a line and slides; `along` is any other arrays that move with the cards
  slide(see, line, downFirst, along = []) {
    const move = (to, i) => { if (to !== i) { see[to] = see[i]; see[i] = EMPTY; for (const a of along) { a[to] = a[i]; a[i] = 0; } } };
    for (const i of line) { see[i] = EMPTY; for (const a of along) a[i] = 0; }
    const left = () => { for (let r = 0; r < ROWS; r++) for (let c = 0, to = 0; c < COLS; c++) if (see[at(r, c)] !== EMPTY) move(at(r, to++), at(r, c)); };
    const down = () => { for (let c = 0; c < COLS; c++) for (let r = ROWS - 1, to = ROWS - 1; r >= 0; r--) if (see[at(r, c)] !== EMPTY) move(at(to--, c), at(r, c)); };
    if (downFirst) { down(); left(); } else { left(); down(); }
    return see;
  },
  removeSet(g, player, line, downFirst) { const b = g.boards[player], v = b.see[line[0]]; Rules.slide(b.see, line, downFirst, [b.card, b.id]); g.pile.push(...line.map(() => v)); return v; },
  discard(g, card, removed) { g.pile.push(card); if (removed) { const n = g.pile.length; [g.pile[n - 1], g.pile[n - 2]] = [g.pile[n - 2], g.pile[n - 1]]; } },
  settled(see) { // fewest points after removing every set
    const line = Rules.findSet(see); if (!line) return see.reduce((s, v) => v < HIDDEN ? s + v : s, 0);
    return Math.min(Rules.settled(Rules.slide([...see], line, false)), Rules.settled(Rules.slide([...see], line, true)));
  },
  endTurn(g) {
    g.turns++;
    if (g.ender < 0 && !Rules.hidden(g.boards[g.turn])) { g.ender = g.turn; g.left = g.boards.length * SETUP.last; }
    if ((g.ender >= 0 && --g.left <= 0) || g.turns > 120 * g.boards.length) return Rules.finish(g);
    g.turn = (g.turn + 1) % g.boards.length;
  },
  finish(g) {
    g.over = true;
    g.raw = g.boards.map((b, p) => {
      b.see = b.see.map((v, i) => v === HIDDEN ? b.card[i] : v);
      for (let line; (line = Rules.findSet(b.see));) { const go = d => Rules.settled(Rules.slide([...b.see], line, d)); Rules.removeSet(g, p, line, go(true) < go(false)); }
      return Rules.points(b);
    });
    g.score = [...g.raw]; const e = g.ender;
    if (SETUP.double && e >= 0 && g.raw[e] > 0 && g.raw.some((s, p) => p !== e && s <= g.raw[e])) g.score[e] *= 2;
  },
};

const BEST = { early: 15, late: 6, switchAt: 8, touching: .35, split: .2, takeGain: 5, takeMax: 1, secondCover: 1, denyMatch: 4, outPoints: 20, outLead: 5, outDump: 1, takeLate: 2, takeEdge: 1 };

// Looks at the current player's position. Every value is a change in points, so lower is better.
class Coach {
  constructor(g, noise = 0, w = BEST) {
    const size = CARDS / 24; this.w = w = size === 1 ? w : { ...w, switchAt: w.switchAt * size, outPoints: w.outPoints * size }; this.one = SETUP.swaps === 1; this.noise = noise; const b = g.boards[g.turn]; this.see = b.see; this.hiddenN = Rules.hidden(b); this.points = Rules.points(b); this.last = g.ender >= 0; this.top = g.pile[g.pile.length - 1];
    this.odds = COUNT.map(n => n / 150); this.mean = MEAN;
    if (w.count) { // the odds of each card, from every card it can see
      const packs = Math.ceil((g.boards.length * CARDS + 25) / 150), left = COUNT.map(n => n * packs); for (const v of g.pile) left[v + 2]--; for (const o of g.boards) for (const v of o.see) if (v < HIDDEN) left[v + 2]--;
      const all = left.reduce((s, n) => s + Math.max(0, n), 0); if (all > 0) { this.odds = left.map(n => Math.max(0, n) / all); this.mean = this.odds.reduce((s, q, k) => s + q * (k - 2), 0); }
    }
    this.rival = Infinity; g.boards.forEach((o, p) => { if (p !== g.turn) this.rival = Math.min(this.rival, Rules.points(o) + this.mean * Rules.hidden(o) - w.outDump * Math.max(0, ...o.see.filter(v => v < HIDDEN))); });
    this.hid = this.last ? this.mean : (this.hiddenN > w.switchAt ? w.early : w.late) + this.mean - MEAN; this.pairs = !this.last && this.hiddenN > 0; this.cover2 = this.last ? 0 : w.secondCover;
    this.leaves = {}; if (!this.last) { const nb = g.boards[(g.turn + 1) % g.boards.length].see; for (let v = 1; v <= 12; v++) if (nb.some((x, i) => x !== EMPTY && Coach.completes(nb, i, v))) this.leaves[v] = w.denyMatch; }
    this.closing = this.hiddenN === 1 && !this.last; this.total = this.whole(this.see); this.memo = new Map();
  }
  static completes(see, i, v) { return THROUGH[i].some(l => l.every(k => k === i || see[k] === v)); }
  leave(v) { return this.leaves[v] || 0; }
  worth(x) { return x === HIDDEN ? this.hid : x === EMPTY ? 0 : x; }
  static partners(see, i, v) { return v >= HIDDEN || v < 1 ? [] : NEAR[i].filter(e => see[e.other] === v && e.need.some(k => k >= 0 && see[k] !== EMPTY)); }
  bonus(see, i, v) { return this.pairs ? Coach.partners(see, i, v).reduce((s, e) => s + (e.touching ? this.w.touching : this.w.split), 0) * 2 * v : 0; }
  whole(see) { let s = 0; for (let i = 0; i < CARDS; i++) if (see[i] !== EMPTY) s += this.worth(see[i]) - .5 * this.bonus(see, i, see[i]); return s; }
  settle(see) { const line = Rules.findSet(see); return line ? Math.min(this.settle(Rules.slide([...see], line, false)), this.settle(Rules.slide([...see], line, true))) : this.whole(see); }
  put(i, v, see = this.see, now = this.total) { // putting card v on slot i, by itself
    if (Coach.completes(see, i, v)) { const n = [...see]; n[i] = v; return this.settle(n) - now; }
    return v - this.worth(see[i]) - this.bonus(see, i, v) + this.bonus(see, i, see[i]);
  }
  mayGoOut(total) { return total <= this.w.outPoints && (total <= 0 || total < this.rival - this.w.outLead); }
  mayCover(i, v) { return !this.closing || this.see[i] !== HIDDEN || this.mayGoOut(this.points + (Coach.completes(this.see, i, v) ? -(SETUP.set - 1) * v : v)); }
  afterCost(x) { return x === HIDDEN ? this.cover2 : this.leave(x); } // of the card that is covered with the second swap
  table(v) { // best and runner-up second swaps for card v on the board as it is
    if (!this.memo.has(v)) { const t = []; for (let i = 0; i < CARDS; i++) if (this.see[i] !== EMPTY && this.mayCover(i, v)) t.push([this.put(i, v) + this.afterCost(this.see[i]), i]); t.sort((a, b) => a[0] - b[0]); this.memo.set(v, t.slice(0, 2)); }
    return this.memo.get(v);
  }
  use(i, v) { if (this.one) return this.leave(v); const t = this.table(v), x = t[0] && t[0][1] === i ? t[1] : t[0]; return Math.min(this.leave(v), x ? x[0] : Infinity); }
  visible(i, v) { // first swap on a face-up card, plus the best second swap
    const out = this.see[i], q = [...this.see]; q[i] = v;
    const after = (see, now, from) => { let lo = this.leave(out); if (!this.one) for (let j = 0; j < CARDS; j++) if (j !== from && see[j] !== EMPTY && !(see[j] === HIDDEN && this.closing)) lo = Math.min(lo, this.put(j, out, see, now) + this.afterCost(see[j])); return now + lo - this.total; };
    if (Coach.completes(this.see, i, v)) {
      const line = Rules.findSet(q), o = [false, true].map(d => Rules.slide([...q], line, d)); if (o.some(x => Rules.findSet(x))) return this.put(i, v) + this.use(i, out);
      return Math.min(...o.map(x => after(x, this.whole(x), -1)));
    }
    return after(q, this.total + this.put(i, v), i);
  }
  cover(i, v) { // first swap on a hidden card: the average over what could be underneath
    const here = this.put(i, v), back = this.leave(v); let e = 0;
    for (let x = -2; x <= 12; x++) e += this.odds[x + 2] * (this.one ? here + this.leave(x) : Math.min(here + this.use(i, x), this.put(i, x) + back));
    return e;
  }
  first(i, v) { return this.see[i] === HIDDEN ? this.cover(i, v) : this.visible(i, v); }
  // { slot, value } for the best first swap; `all` lists every slot
  plan(v, wantAll) {
    let best = { slot: -1, value: Infinity }; const all = [];
    for (let i = 0; i < CARDS; i++) {
      if (this.see[i] === EMPTY || this.see[i] === v) continue; const ok = this.mayCover(i, v); if (!ok && !wantAll) continue;
      let e = this.first(i, v); if (this.see[i] === HIDDEN) e -= 1e-4 * Math.floor(i / ROWS); if (this.noise) e += this.noise * (Math.random() * 2 - 1) * 1.732;
      if (ok && e < best.value) best = { slot: i, value: e }; if (wantAll) all.push({ slot: i, value: e, risky: !ok });
    }
    return wantAll ? { ...best, all } : best;
  }
  matches(v) { return v >= 1 && this.see.includes(v); }
  drawValue() { let s = 0; for (let x = -2; x <= 12; x++) s += this.odds[x + 2] * Math.min(this.leave(x), this.plan(x).value); return s; } // what an unknown card is worth
  // Take the discard? { take, slot, value, need }: worth taking when value <= need
  take() {
    const v = this.top, w = this.w, late = !this.last && this.hiddenN <= w.takeLate, fits = v <= w.takeMax || this.matches(v), p = this.plan(v); let need = -w.takeGain;
    if (!this.last && !late && !fits) return { take: false, ...p, need: Math.min(need, p.value - 1.5), dull: true };
    if (late) { const d = this.drawValue() - w.takeEdge; need = fits ? Math.max(need, d) : d; }
    if (this.last) { need = 0; for (let x = -2; x <= 12; x++) need += this.odds[x + 2] * Math.min(0, this.plan(x).value); }
    return { take: p.slot >= 0 && p.value <= need, ...p, need };
  }
  place(v) { const p = this.plan(v); return p.slot >= 0 && p.value <= this.leave(v) ? p.slot : -1; }
  second(v, from, wantAll) { // slot, `from` to put it back, or -1 to discard
    const pass = this.leave(v) - 1e-9; let lo = pass, slot = -1; const all = [];
    const back = from < 0 ? Infinity : this.put(from, v) + this.leave(this.see[from]);
    for (let i = 0; i < CARDS; i++) if (i !== from && this.see[i] !== EMPTY) { const ok = this.mayCover(i, v), e = this.put(i, v) + this.afterCost(this.see[i]) + (this.noise ? this.noise * (Math.random() * 2 - 1) * 1.732 : 0); if (ok && e < lo) { lo = e; slot = i; } if (wantAll) all.push({ slot: i, value: e, risky: !ok }); }
    const choice = back < pass && (slot < 0 || back <= lo) ? from : slot;
    return wantAll ? { slot: choice, value: choice < 0 ? this.leave(v) : choice === from ? back : lo, back, discard: this.leave(v), all } : choice;
  }
  downFirst(leftDown, downLeft) { return this.settle(downLeft) < this.settle(leftDown); }
}

// Plays the rest of the current player's turn, calling log(step) as it goes.
function playTurn(g, noise = 0, log = () => {}, w = BEST) {
  const p = g.turn, b = g.boards[p]; let c = new Coach(g, noise, w), t = c.take(), card, slot, removed = false;
  if (t.take) { card = g.pile.pop(); slot = t.slot; log({ do: 'take', card }); } else { card = Rules.draw(g); slot = c.place(card); log({ do: 'draw', card }); }
  const put = (what, i) => {
    const was = b.see[i], out = Rules.replace(g, i, card); log({ do: what, card, slot: i, out, was }); card = out; removed = false;
    for (let line; (line = Rules.findSet(b.see));) { const o = [false, true].map(d => Rules.slide([...b.see], line, d)), v = Rules.removeSet(g, p, line, new Coach(g).downFirst(o[0], o[1])); removed = true; log({ do: 'set', card: v }); }
  };
  if (slot < 0) log({ do: 'pass', card });
  else { put('put', slot); const next = SETUP.swaps === 1 ? -1 : new Coach(g, noise, w).second(card, removed ? -1 : slot); if (next >= 0) put(!removed && next === slot ? 'back' : 'then', next); }
  Rules.discard(g, card, removed); log({ do: 'discard', card }); Rules.endTurn(g);
}
if (typeof module !== 'undefined') module.exports = { HOUSE, useSetup, HIDDEN, EMPTY, MEAN, COUNT, at, Rules, Coach, playTurn, BEST };
