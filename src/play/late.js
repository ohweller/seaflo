// late.js - the Grandmaster bot. Early in a round it plays like Master. Once anyone is down to 4 hidden cards it plays each choice out
// hundreds of times on imagined cards (late.wasm, built from src/master/app.cpp) and takes the best. It is only given what everyone can see.
const Late = (() => {
  let w = null, mem = null, rate = 1200, budget = 400; const NEAR = 4, MOST = 5, SLOW = 120; // SLOW: about how many ms one choice may take
  const load = async text => { const raw = typeof text === 'string' ? Uint8Array.from(atob(text), c => c.charCodeAt(0)) : text, none = () => 0, { instance } = await WebAssembly.instantiate(raw, { wasi_snapshot_preview1: { fd_close: none, fd_seek: none, fd_write: none } }); instance.exports._initialize?.(); w = instance.exports; mem = w.buffer(); };
  const ask = (g, kind, card = 0, from = 0) => {
    const n = g.boards.length, m = new Int8Array(w.memory.buffer, mem, 512); g.boards.forEach((b, p) => m.set(b.see, p * 24)); m.set(g.pile, n * 24); const was = w.sims(), t = performance.now(), most = Math.max(60, Math.min(budget, Math.round(rate * SLOW / 1000)));
    const slot = w.decide(kind, n, g.turn, g.pile.length, g.deck.length, g.ender, g.left, g.turns, card, from, most, Math.random() * 2 ** 32 >>> 0), ms = performance.now() - t, done = w.sims() - was; if (done > 30) rate += .3 * (done / Math.max(ms, .5) * 1000 - rate); return slot;
  };
  const near = g => w && g.boards.length <= MOST && g.deck.length && (g.ender >= 0 || g.boards.some(b => b.see.filter(v => v === HIDDEN).length <= NEAR));
  class Grand extends Brain.Deep {
    constructor(g) { const late = near(g); super(g, undefined, undefined, late); this.near = late; }
    take() { if (!this.near) return super.take(); const slot = ask(this.g, 0); return { take: slot >= 0, slot }; }
    place(v) { return this.near ? ask(this.g, 1, v) : super.place(v); }
    second(v, from) { return this.near ? ask(this.g, 2, v, from) : super.second(v, from); }
    downFirst(a, b) { return this.near ? this.guide.downFirst(a, b) : super.downFirst(a, b); }
  }
  return { load, Grand, get ready() { return !!w; }, get rate() { return rate; }, set budget(b) { budget = b; } };
})();
if (typeof module !== 'undefined') { module.exports = { Late }; globalThis.Late = Late; }
