// deep.js - the Master bot. A small network, trained on the simulator by playing against itself, says how a round is likely to end;
// for every move the bot averages that over the cards it cannot see and keeps the best. It is given only what a player can see.
// Ported from the C++ trainer; deep-test.js checks that both make the same choices. House board only: other setups use Max.
if (typeof module !== 'undefined') Object.assign(globalThis, require('./engine.js'));
const Brain = (() => {
  const R = 4, N = 24, H1 = 64, H2 = 32, OWN = 384, OWNS = OWN + 48, TOP = OWNS + 12, OPP = TOP + 16, OTH = OPP + 48, UNS = OTH + 24, PLS = UNS + 16, IN = PLS + 5, DRAWING = IN - 1, ANY = -99, ALL = (1 << N) - 1;
  const below = n => { let m = 0; for (let i = 0; i < N; i++) if (i % R + n < R) m |= 1 << i; return m; }, B1 = below(1), B2 = below(2);
  const bits = m => { m -= m >> 1 & 0x55555555; m = (m & 0x33333333) + (m >> 2 & 0x33333333); return ((m + (m >> 4) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  const bucket = h => h < 5 ? h : h < 7 ? 5 : h < 10 ? 6 : h < 15 ? 7 : 8, showing = (q, v) => { let m = 0; for (let i = 0; i < N; i++) if (q[i] === v) m |= 1 << i; return m; };
  let A, AB, B, BB, C, CB, L; const P = { t: 0, s: 0, done: 0 };
  function load(text) { // rows of 8-bit weights, each with its own scale
    const raw = Uint8Array.from(atob(text), c => c.charCodeAt(0)), v = new DataView(raw.buffer); let at = 0; const row = n => { const s = v.getFloat32(at, true); at += 4; const o = new Float32Array(n); for (let k = 0; k < n; k++) o[k] = v.getInt8(at++) * s; return o; };
    const grid = (rows, n) => { const o = new Float32Array(rows * n); for (let k = 0; k < rows; k++) o.set(row(n), k * n); return o; };
    A = grid(IN, H1); AB = row(H1); B = grid(H2, H1); BB = row(H2); C = grid(2, H2); CB = grid(2, 1); L = grid(2, IN);
  }
  const pattern = (m, filled) => { // pairs a third card could still join, and the slots that would finish one
    const r = m >> R, l = m << R, d = m >> 1 & B1, u = (m & B1) << 1, a = ((r & m >> 2 * R) | (l & m << 2 * R) | (d & m >> 2 & B2) | (u & (m & B2) << 2)) & ALL & filled & ~m, s = ((l & r) | (u & d)) & ALL & filled & ~m; P.t = bits(a); P.s = bits(s); P.done = a | s; return P; };
  const acc = () => ({ h: new Float32Array(H1), o0: 0, o1: 0 }), copy = (t, a) => { t.h.set(a.h); t.o0 = a.o0; t.o1 = a.o1; return t; };
  const add = (t, k, x = 1) => { const h = t.h, b = k * H1; for (let j = 0; j < H1; j++) h[j] += A[b + j] * x; t.o0 += L[k] * x; t.o1 += L[IN + k] * x; };
  const plus = (t, m) => { for (let j = 0; j < H1; j++) t.h[j] += m.h[j]; t.o0 += m.o0; t.o1 += m.o1; }, z = new Float32Array(H1);
  const out = (t, head) => { const h = t.h; for (let j = 0; j < H1; j++) { const v = h[j]; z[j] = v > 0 ? v < 4 ? v : 4 : 0; } let y = CB[head] + (head ? t.o1 : t.o0); for (let k = 0; k < H2; k++) { let s = BB[k], b = k * H1; for (let j = 0; j < H1; j += 4) s += B[b + j] * z[j] + B[b + j + 1] * z[j + 1] + B[b + j + 2] * z[j + 2] + B[b + j + 3] * z[j + 3]; if (s > 0) y += s * C[head * H2 + k]; } return y; };
  const eachPair = (q, filled, f) => { let m = 0; const seen = {}; for (let i = 0; i < N; i++) if (q[i] < HIDDEN) seen[q[i]] = seen[q[i]] | 1 << i; for (const v in seen) { m = seen[v]; f(+v, m); } };
  function own(t, q, hidden, points) {
    let filled = 0, hid = 0; for (let i = 0; i < N; i++) if (q[i] !== EMPTY) { filled |= 1 << i; if (q[i] === HIDDEN) hid |= 1 << i; add(t, i * 16 + (q[i] === HIDDEN ? 15 : q[i] + 2)); }
    eachPair(q, filled, (v, s) => { if (v < 1 || !(s & (s - 1))) return; pattern(s, filled); if (!P.done) return; const b = OWN + (v - 1) * 4, n = bits(P.done & hid); if (P.t) add(t, b, P.t); if (P.s) add(t, b + 1, P.s); if (n) add(t, b + 2, n); add(t, b + 3); });
    add(t, OWNS + bucket(hidden)); add(t, OWNS + 9, hidden / 12); add(t, OWNS + 10, points / 25); add(t, OWNS + 11, bits(filled) / 12); return t;
  }
  const known = new WeakMap(); // the last look at going out, for the rest of the same turn
  const hid = q => q.reduce((n, v) => n + (v === HIDDEN), 0), pts = q => q.reduce((s, v) => v < HIDDEN ? s + v : s, 0), tmp = acc(), tmp2 = acc(), tmp3 = acc();
  class Deep {
    constructor(g, most = 6, tries = 50, bare = false) { // bare: the look-ahead decides, so skip the preparation
      this.g = g; this.me = g.turn; this.b = g.boards[g.turn]; this.see = this.b.see; this.hidden = hid(this.see); this.points = pts(this.see); this.most = most; this.guide = new Coach(g, 0, BEST); this.last = this.guide.last; if (this.last || bare) return;
      const n = g.boards.length, packs = Math.ceil((n * N + 25) / 150), left = COUNT.map(c => c * packs); for (const v of g.pile) left[v + 2]--; for (const o of g.boards) for (const v of o.see) if (v < HIDDEN) left[v + 2]--;
      const all = left.reduce((s, c) => s + c, 0); this.u = left.map((c, k) => all > 0 ? c / all : COUNT[k] / 150);
      const t = this.rest = acc(), f = (k, x) => add(t, k, x); t.h.set(AB); const nb = g.boards[(this.me + 1) % n].see, nh = hid(nb), np = pts(nb); let filled = 0, high = 0; for (let i = 0; i < N; i++) if (nb[i] !== EMPTY) filled |= 1 << i;
      f(OPP + bucket(nh)); f(OPP + 9, nh / 12); f(OPP + 10, np / 25); f(OPP + 11, (np + 5.07 * nh) / 40); eachPair(nb, filled, (v, s) => { if (v < 1) return; high = Math.max(high, v); f(OPP + 12 + v - 1); if (pattern(s, filled).done) f(OPP + 24 + v - 1); }); f(OPP + 36, high / 6);
      let low = 1e9, sum = 0, soon = 99; g.boards.forEach((o, p) => { if (p === this.me) return; const h = hid(o.see), e = pts(o.see) + 5.07 * h; low = Math.min(low, e); sum += e; soon = Math.min(soon, h); }); const before = g.boards[(this.me + n - 1) % n].see;
      f(OTH + bucket(soon)); f(OTH + 9, soon / 12); f(OTH + 10, low / 40); f(OTH + 11, sum / (n - 1) / 40); f(OTH + 12, hid(before) / 12); f(OTH + 13, pts(before) / 25); f(OTH + 14, Math.min(low, 60) ** 2 / 1600); f(OTH + 15, soon < 3 ? 1 : 0); f(OTH + 16, 1 / (1 + soon));
      for (let v = 0; v < 15; v++) f(UNS + v, (this.u[v] - COUNT[v] / 150) * 15); f(UNS + 15, all / 75 - 1); f(PLS + Math.min(n, 5) - 2);
      this.mix = acc(); for (let v = 0; v < 15; v++) add(this.mix, TOP + v, this.u[v]); if (this.hidden <= 2) { const k = known.get(g); if (k?.turns === g.turns) this.outs = k.outs; else { this.ending(tries); known.set(g, { turns: g.turns, outs: this.outs }); } }
    }
    ending(tries) { // what each total is worth if this turn ends the round for me: everyone else's last turn, played out on imagined cards
      const o = this.outs = new Float64Array(80), { g, me } = this; tries = Math.ceil(Math.min(tries, 160 / (g.boards.length - 1))); // bigger tables take longer each time
      for (let k = 0; k < tries; k++) {
        const pool = [...g.deck]; g.boards.forEach(b => b.see.forEach((v, i) => { if (v === HIDDEN) pool.push(b.card[i]); })); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } // shuffled again, so nothing here depends on the real ones
        const s = { ...g, boards: g.boards.map(b => ({ see: [...b.see], card: b.see.map(v => v === HIDDEN ? pool.pop() : v === EMPTY ? 0 : v), id: [...b.id] })), deck: pool, pile: [...g.pile], ender: me, left: g.boards.length, track: [], sets: [], stung: [], crab: [], grabbed: [], charged: [] }; Rules.endTurn(s); while (!s.over) playTurn(s, 0);
        let sum = 0, low = 999; s.raw.forEach((v, p) => { if (p !== me) { sum += v; low = Math.min(low, v); } }); sum /= s.raw.length - 1; for (let T = -15; T < 65; T++) o[T + 15] += (sum - (T > 0 && low < T ? 2 * T : T)) / tries / 10;
      }
    }
    end(T) { return T < 65 ? this.outs[Math.max(T, -15) + 15] : this.outs[79] - (T - 64) * .2; }
    top(a, v, head = 0) { const t = copy(tmp3, a); if (v === ANY) plus(t, this.mix); else add(t, TOP + v + 2); return out(t, head); }
    board(q, hidden, points, v) { return hidden ? this.top(own(copy(tmp2, this.rest), q, hidden, points), v) : this.end(points); }
    leaves(q, v, f) { const line = Rules.findSet(q); if (!line) return f(q, v); const n = q[line[0]], a = Rules.slide([...q], line, false), b = Rules.slide([...q], line, true), x = this.leaves(a, n, f); return a.join() === b.join() ? x : Math.max(x, this.leaves(b, n, f)); }
    judge(q, v) { return this.leaves(q, v, (y, t) => this.board(y, hid(y), pts(y), t)); }
    after(q, hidden, points, x, set, tell) { // the best use of card x with board q in front of me
      const a = own(copy(acc(), this.rest), q, hidden, points); let best = hidden ? this.top(a, set === ANY ? x : set) : this.end(points), slot = -1, filled = 0, H = 0; for (let i = 0; i < N; i++) { if (q[i] !== EMPTY) filled |= 1 << i; if (q[i] === HIDDEN) H |= 1 << i; }
      const mask = {}, done = {}; eachPair(q, filled, (v, s) => { mask[v] = s; if (v > 0 && (s & (s - 1))) done[v] = pattern(s, filled).done; }); const sx = mask[x] || 0, c = pattern(sx, filled).done;
      const pat = (t, v, s, h, sign) => { if (v < 1 || !(s & (s - 1))) return; pattern(s, filled); if (!P.done) return; const b = OWN + (v - 1) * 4, n = bits(P.done & h); if (P.t) add(t, b, sign * P.t); if (P.s) add(t, b + 1, sign * P.s); if (n) add(t, b + 2, sign * n); add(t, b + 3, sign); };
      for (let j = 0; j < N; j++) {
        const o = q[j]; if (o === EMPTY || o === x) continue; const was = o === HIDDEN, nh = hidden - was, np = points + x - (was ? 0 : o), v = set !== ANY ? set : was ? ANY : o; let e;
        if (c >> j & 1) { const n = [...q]; n[j] = x; e = this.judge(n, v); } else if (!nh) e = this.end(np);
        else {
          const t = copy(tmp, a), h2 = H & ~(1 << j); add(t, j * 16 + (was ? 15 : o + 2), -1); add(t, j * 16 + x + 2); add(t, OWNS + 10, (np - points) / 25); pat(t, x, sx, H, -1); pat(t, x, sx | 1 << j, h2, 1);
          if (was) { if (bucket(nh) !== bucket(hidden)) { add(t, OWNS + bucket(hidden), -1); add(t, OWNS + bucket(nh)); } add(t, OWNS + 9, -1 / 12); for (let w = 1; w <= 12; w++) if (w !== x && done[w] >> j & 1) add(t, OWN + (w - 1) * 4 + 2, -1); }
          else { pat(t, o, mask[o], H, -1); pat(t, o, mask[o] & ~(1 << j), H, 1); }
          e = this.top(t, v);
        }
        if (e > best) { best = e; slot = j; }
      }
      if (tell) this.slot = slot; return best;
    }
    first(i, v) {
      const q = [...this.see], o = q[i]; q[i] = v; const sets = Rules.findSet(q), was = o === HIDDEN, then = x => sets ? this.leaves(q, ANY, (y, t) => this.after(y, hid(y), pts(y), x, t)) : this.after(q, this.hidden - was, this.points + v - (was ? 0 : o), x, ANY);
      if (!was) return then(o); let e = 0; for (let x = 0; x < 15; x++) if (this.u[x] > 0) e += this.u[x] * then(x - 2); return e;
    }
    plan(v) { // { slot, value } of the best first swap
      const s = this.guide.plan(v, true).all.filter(o => !o.risky).sort((a, b) => a.value - b.value).slice(0, this.most).map(o => o.slot), h = this.see.indexOf(HIDDEN); if (this.hidden === 1 && !s.includes(h)) s.push(h); let best = { slot: -1, value: -1e9 }; for (const i of s) { const e = this.first(i, v); if (e > best.value) best = { slot: i, value: e }; } return best;
    }
    take() { if (this.last) return this.guide.take(); const v = this.g.pile[this.g.pile.length - 1], p = this.plan(v), t = own(copy(acc(), this.rest), this.see, this.hidden, this.points); add(t, DRAWING); return { take: p.slot >= 0 && p.value > this.top(t, v, 1), slot: p.slot }; }
    place(v) { if (this.last) return this.guide.place(v); const p = this.plan(v); return p.slot >= 0 && p.value > this.board(this.see, this.hidden, this.points, v) ? p.slot : -1; }
    second(v, from) { if (this.last) return this.guide.second(v, from); this.after(this.see, this.hidden, this.points, v, from < 0 ? this.g.pile[this.g.pile.length - 1] : ANY, true); return this.slot; }
    downFirst(leftDown, downLeft) { return this.last ? this.guide.downFirst(leftDown, downLeft) : this.judge(downLeft, ANY) > this.judge(leftDown, ANY); }
  }
  const free = ['flips', 'target', 'charges', 'puffs'], fits = s => Object.keys(HOUSE).every(k => free.includes(k) || s[k] === HOUSE[k]); // the board it was trained on, without fun twists
  return { load, Deep, fits, get ready() { return !!A; } };
})();
if (typeof module !== 'undefined') { module.exports = { Brain }; globalThis.Brain = Brain; }
