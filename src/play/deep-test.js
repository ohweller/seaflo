// node deep-test.js weights.txt positions.json - does the page make the same choices as the trainer?
const fs = require('fs'), E = require('./engine.js'), { Brain } = require('./deep.js'), { Rules, playTurn, BEST } = E; Brain.load(fs.readFileSync(process.argv[2], 'utf8').trim());
let n = 0, first = 0, second = 0, take = 0, gap = 0, t0 = performance.now();
for (const p of JSON.parse(fs.readFileSync(process.argv[3]))) { const g = { boards: p.boards.map(see => ({ see, card: see, id: [] })), turn: p.turn, turns: p.turns, pile: p.pile, deck: [], ender: -1, left: 0 }; Rules.tune(g); const d = new Brain.Deep(g), a = d.plan(p.card), e = d.after(d.see, d.hidden, d.points, p.card, -99, true), t = d.take();
  n++; first += a.slot === p.first[0]; second += d.slot === p.second[0]; take += (t.take ? t.slot : -1) === p.take; gap = Math.max(gap, Math.abs(e - p.second[1]), Math.abs(a.value - p.first[1])); }
console.log(`${n} positions: same first swap ${first}, second ${second}, take ${take}; largest gap in value ${gap.toFixed(4)}; ${((performance.now() - t0) / n).toFixed(1)} ms each`);
