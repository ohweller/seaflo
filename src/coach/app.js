// app.js - the page: playing a turn, judging it with the Coach, practice questions and drawing.
{
// keep saves made under the old name
try { for (const k of ['coach-1']) if (localStorage['lowbehold-' + k] === undefined && localStorage['sky' + 'jo-' + k] !== undefined) localStorage['lowbehold-' + k] = localStorage['sky' + 'jo-' + k]; } catch {}
const HOME = './'; try { document.documentElement.dataset.scheme = JSON.parse(localStorage['lowbehold-table-1']).scheme || 'ocean'; } catch {}
const $ = id => document.getElementById(id), NAMES = ['You', 'Robin', 'Sam', 'Kit', 'Jo'], KEY = 'lowbehold-coach-1';
const num = v => String(v).replace('-', '\u2212'), an = v => (v === 8 || v === 11 ? 'an ' : 'a ') + num(v), round = x => Math.max(0, Math.round(x));
const place = i => (i % ROWS + 1) + 'ABCDEF'[Math.floor(i / ROWS)], points = n => n === 1 ? '1 point' : n + ' points';
const STOP = 2; // the coach speaks up from this many points

// ---- colours: low cards cool, high cards warm ----
let theme; try { theme = JSON.parse(localStorage['lowbehold-table-1']).cards; } catch {}
const COLOR = cardColors(theme);
const face = v => v === undefined || v === null ? '<span class="c none"></span>' : v === HIDDEN ? '<span class="c dots"></span>' : `<span class="c" style="${COLOR[v]}">${num(v)}</span>`;
const mini = see => `<div class="mini" aria-hidden="true">${see.map(v => v === EMPTY ? '<i class="e"></i>' : v === HIDDEN ? '<i></i>' : `<i style="${COLOR[v]}">${num(v)}</i>`).join('')}</div>`;

// ---- state ----
const fresh = () => ({ tab: 'play', set: { players: 3, level: 2.5, coach: 'stop', speed: 1300 }, play: null, quiz: null, kind: 'mixed', tally: {}, tip: { id: 'low', step: 0, pick: null }, learned: [], back: '' });
let S = fresh(), timer = 0, lowered = '', held = null, ask = null; // ask: a move waiting for "do it anyway"
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const load = d => { try { const x = d && d.set ? d : JSON.parse(localStorage.getItem(KEY)); if (x && x.set) S = { ...fresh(), ...x }; } catch {} };
const cur = () => S.tab === 'practice' ? S.quiz : S.play; // both have g, phase, hand, from, note

// ---- words ----
const spot = (see, i) => see[i] === HIDDEN ? `the hidden card at ${place(i)}` : `the ${num(see[i])} at ${place(i)}`;
function why(c, see, i, v) { // what putting v on slot i does
  if (Coach.completes(see, i, v)) return (v < 0 ? `finishes three ${num(v)}s, which throws away good points` : v ? `finishes three ${num(v)}s` : 'finishes three 0s, which gains nothing by itself') + (see[i] === HIDDEN && c.closing ? ' and ends the round' : '');
  const out = [], pal = Coach.partners(see, i, v), lost = Coach.partners(see, i, see[i]);
  if (pal.length && !c.last) out.push(pal.some(e => e.touching) ? `makes a pair of ${num(v)}s` : `sets up ${num(v)} _ ${num(v)}`);
  if (see[i] === HIDDEN) out.push(c.closing ? 'turns over your last hidden card and ends the round' : 'turns over a hidden card'); else if (see[i] > v) out.push(`gets rid of ${an(see[i])}`); else if (see[i] < v) out.push(`adds ${points(v - see[i])}`);
  if (lost.length && !c.last) out.push(`breaks up your ${num(see[i])}s`);
  return out.join(' and ');
}
// ---- the sum from the Tips page, written out for one move ----
function sumOne(c, see, i, v, second) { // { text, total }: spot - card + pair made - pair broken, or spot + twice the card for a set
  const n = see.filter(x => x === HIDDEN).length, m = x => num(Math.abs(x)), w = see[i] === HIDDEN ? c.last ? 5 : n > 5 ? second ? 13 : 20 : second ? 5 : 13 : see[i], label = see[i] === HIDDEN ? ' <i>hidden</i>' : '';
  if (Coach.completes(see, i, v)) return { total: w + 2 * v, text: `${num(w)}${label} ${v < 0 ? '\u2212' : '+'} ${m(2 * v)} <i>set</i>` };
  const share = (x, k) => c.last ? 0 : Coach.partners(see, k, x).reduce((t, e) => t + x * (e.touching ? 2 : 1) / 3, 0), make = Math.round(share(v, i)), lose = see[i] < HIDDEN ? Math.round(share(see[i], i)) : 0;
  return { total: w - v + make - lose, text: `${num(w)}${label} ${v < 0 ? '+' : '\u2212'} ${m(v)}${make ? ` + ${make} <i>pair</i>` : ''}${lose ? ` \u2212 ${lose} <i>broken pair</i>` : ''}` };
}
function sum(o, c) { // the whole turn's sum for a choice, or null when there is nothing to add up
  const x = cur(), see = c.see, take = x.phase === 'take'; if (o.key === 'discard') return { total: 0, text: '0' }; if (o.key === 'draw' || o.slot === undefined || o.slot < 0) return null;
  const v = take ? c.top : x.hand, a = sumOne(c, see, o.slot, v, x.phase === 'second'); if (x.phase === 'second' || see[o.slot] === HIDDEN || see[o.slot] === v) return a;
  const f = follow(c, o.slot, v); return !f || f.s < 0 ? a : (b => b.total > 0 ? { total: a.total + b.total, text: `${a.text}, then ${b.text}` } : a)(sumOne(f.d, f.q, f.s, f.out, true));
}
const sumLine = (o, c) => { const s = sum(o, c); return s ? `<small class="sum">Sum: ${s.text}${s.text === '0' ? '' : ` = <b>${num(s.total)}</b>`}</small>` : o.key === 'draw' ? `<small class="sum">Computer\u2019s average for a new card: saves about ${round(o.saved)}</small>` : ''; };
const full = (o, c) => o.odds ? `${outText(o)} ${outEdge(o)}` + outMath(o) : explain(o, c) + (o.wait ? ` Playing on scores about ${num(Math.round(o.wait.wait))} on average.${ruleNote(o.out)}` : '') + sumLine(o, c);
function follow(c, i, v) { // where the card that comes out goes next: { q: the board then, d: its coach, s: the slot, out }
  const g = cur().g, b = g.boards[g.turn], out = b.see[i], q = [...b.see]; q[i] = v; let from = i, line = Rules.findSet(q);
  if (line) { const o = [false, true].map(d => Rules.slide([...q], line, d)), k = c.downFirst(o[0], o[1]) ? 1 : 0; q.splice(0, CARDS, ...o[k]); from = -1; if (Rules.findSet(q)) return null; }
  const d = new Coach({ ...g, boards: g.boards.map((x, p) => p === g.turn ? { see: q } : x) }); return { q, d, out, s: d.second(out, from) };
}
function secondStep(c, i, v) { // the best follow-up after a first swap on a face-up card
  const f = follow(c, i, v); if (!f) return ''; const { q, d, out, s } = f;
  return s < 0 ? ` Then discard the ${num(out)}.` : ` Then move the ${num(out)} to ${spot(q, s)}: it ${why(d, q, s, out)}.`;
}

// ---- going out: play both choices to the end many times, with the unseen cards dealt again each time ----
// The play-outs run in short slices while the player is still thinking, so a tap never waits for the whole batch.
let quick = false, job = null, queued = null, since = 0, slicer = 0; const oddsFor = new Map(), PLENTY = 250; // job: the odds being worked out. queued: a tap waiting for them, since when
const enough = j => j.n >= 60 || j.n >= 20 && (j.late || Math.abs(j.diff / j.n) > 2.5 * Math.sqrt((j.sq / j.n - (j.diff / j.n) ** 2) / j.n)); // 60 play-outs, or 20 when the answer is already clear or the player has waited long enough
function odds(x, c, outSlot, stay) { // { low: chance of being lowest, out, wait: average scores, diff: points better than waiting }
  const g = x.g, noise = S.tab === 'practice' ? 1.5 : +S.set.level, key = [...g.boards.map(b => b.see), x.hand, x.phase, g.turns, stay, g.pile.length, noise].join('|'), told = r => { job = r; return { n: r.n, low: r.low / r.n, out: r.out / r.n, wait: r.wait / r.n, diff: r.diff / r.n }; }; if (oddsFor.has(key)) return told(oddsFor.get(key));
  const me = g.turn, r = { n: 0, low: 0, out: 0, wait: 0, diff: 0, sq: 0 };
  const deal = () => { const pool = [...g.deck]; g.boards.forEach(b => b.see.forEach((v, i) => { if (v === HIDDEN) pool.push(b.card[i]); })); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } const b = g.boards.map(b => b.see.map(v => v === HIDDEN ? pool.pop() : v === EMPTY ? 0 : v)); return () => ({ ...g, pile: [...g.pile], deck: [...pool], boards: g.boards.map((q, p) => ({ card: [...b[p]], see: [...q.see], id: [...q.id] })) }); };
  const play = (s, k) => { // finish this turn with choice k, then the round
    let card = x.hand, gone = !!x.removed; const put = i => { card = Rules.replace(s, i, card); for (let l; (l = Rules.findSet(s.boards[me].see));) { const o = [false, true].map(d => Rules.slide([...s.boards[me].see], l, d)); Rules.removeSet(s, me, l, new Coach(s).downFirst(o[0], o[1])); gone = true; } };
    if (k !== 'discard') { put(k); if (x.phase === 'place') { const n = new Coach(s).second(card, gone ? -1 : k); if (n >= 0) put(n); } } Rules.discard(s, card, gone); Rules.endTurn(s); while (!s.over) playTurn(s, s.turn === me ? 0 : noise);
    return [s.score[me], s.score.reduce((q, v, p) => p === me ? q : q + v, 0) / (s.score.length - 1), s.raw[me] <= Math.min(...s.raw.filter((_, p) => p !== me))]; };
  r.more = () => { const copy = deal(), a = play(copy(), outSlot), b = play(copy(), stay), d = (b[0] - b[1]) - (a[0] - a[1]); r.n++; r.low += a[2]; r.out += a[0]; r.wait += b[0]; r.diff += d; r.sq += d * d; };
  r.more(); oddsFor.set(key, r); if (oddsFor.size > 40) oddsFor.delete(oddsFor.keys().next().value); return told(r);
}
const burst = (ms, done) => { const t0 = performance.now(); while (!done(job) && performance.now() - t0 < ms) job.more(); };
function warm() { // on every draw: is this a moment when going out is a choice? then start on its odds
  clearTimeout(slicer); const x = cur(), was = job; job = null;
  if ((S.tab === 'play' || S.tab === 'practice') && x && !ask && !x.done && !x.g.turn && (x.phase === 'place' || x.phase === 'second') && x.g.ender < 0 && Rules.hidden(x.g.boards[0]) === 1) choices();
  if (job !== was) queued = null; if (job && (queued || job.n < PLENTY)) slicer = setTimeout(slice);
}
function slice() {
  if (queued && performance.now() - since > 1500) job.late = true; burst(queued ? 40 : 12, j => queued ? enough(j) : j.n >= PLENTY); if (queued && enough(job)) { const f = queued; queued = null; return f(); }
  if (job.n < PLENTY) slicer = setTimeout(slice);
}
function ready(f) { // are there enough play-outs to answer now? if not, f runs as soon as there are
  if (!job || enough(job)) return true; burst(120, enough); if (enough(job)) return true; if (!queued) since = performance.now(); queued = f; draw(); return false;
}
function outRule(o) { // our go-out rule: { f: the closest opponent, lead, ok }
  const g = cur().g, f = g.boards.map((b, p) => p === g.turn ? null : { p, s: Rules.points(b), h: Rules.hidden(b), m: Math.max(0, ...b.see.filter(v => v < HIDDEN)) }).filter(Boolean).map(f => ({ ...f, t: f.s + 5 * f.h - f.m })).sort((a, b) => a.t - b.t)[0], lead = f.t - o.end;
  return { f, lead, ok: o.end <= 0 || o.end <= 20 && lead > 5 };
}
function outMath(o) { // the rule, written out
  const x = cur(), mine = o.end, { f, lead } = outRule(o), name = S.tab === 'play' ? x.names[f.p] : f.p === 1 ? 'the next player' : 'the other player';
  return `<small class="sum">You: about <b>${num(mine)}</b> <i>(${mine <= 20 ? '20 or less, good' : 'over 20, too many'})</i><br>${name[0].toUpperCase() + name.slice(1)}: ${num(f.s)} + ${5 * f.h} <i>hidden</i> \u2212 ${f.m} <i>highest</i> = <b>${num(f.t)}</b><br>You\u2019d be ${lead > 0 ? `<b>${num(lead)}</b> ahead` : lead ? `<b>${num(-lead)}</b> behind` : '<b>tied</b>'} <i>(${lead > 5 ? 'more than 5, good' : mine <= 0 ? 'but 0 or less never doubles' : 'not enough'})</i></small>`;
}
const ruleNote = o => { const d = o.odds.diff, { ok } = outRule(o); return ok !== d > 0 && Math.abs(d) >= 1.5 ? ` The rule of thumb says ${ok ? 'go' : 'wait'}, but it\u2019s only a quick guide.` : ''; };
const outEdge = o => { const d = o.odds.diff; return (Math.abs(d) < 1.5 ? 'Going out and waiting come out about the same.' : `${d > 0 ? 'Going out' : 'Waiting'} is better by about ${points(round(Math.abs(d)))}, counting what it does to the others\u2019 scores too, from ${o.odds.n} quick simulations.`) + ruleNote(o); };
const outText = o => `It ends the round for you. You\u2019d be lowest about <b>${Math.round(100 * o.odds.low)}%</b> of the time and score about ${num(Math.round(o.odds.out))} on average, counting doubles.`;

// ---- every choice at this moment, with its value in points saved ----
function choices() {
  const x = cur(), g = x.g, c = new Coach(g), see = c.see, list = [];
  if (x.phase === 'take') {
    const t = c.take(), v = c.top, best = t.slot >= 0 ? `Put it on ${spot(see, t.slot)}: it ${why(c, see, t.slot, v)}.` + (see[t.slot] === HIDDEN ? '' : secondStep(c, t.slot, v)) : '';
    const draw = -c.drawValue(), take = isFinite(t.value) ? -t.value : draw - 3;
    list.push({ key: 'take', saved: take, title: `Take the ${num(v)}`, text: best || 'No spot gains from it.', slot: t.slot }, { key: 'draw', saved: draw, title: 'Draw from the deck' });
    if (t.take !== (take >= draw)) list[t.take ? 0 : 1].saved = Math.max(take, draw) + .3; // the two methods disagree: a toss-up
    list[1].text = t.take ? `An unknown card is worth less than this ${num(v)} on average.` : t.dull ? `The ${num(v)} isn't low and matches nothing you show.` : 'An unknown card is worth more on average here.';
  } else if (x.phase === 'place') {
    for (const o of c.plan(x.hand, true).all) list.push({ key: o.slot, saved: -o.value, risky: o.risky, slot: o.slot, title: `Put the ${num(x.hand)} on ${spot(see, o.slot)}` });
    see.forEach((v, i) => { if (v === x.hand) list.push({ key: i, saved: -c.leave(v), slot: i, title: `Swap it for the same number at ${place(i)}` }); });
    if (!x.taken) list.push({ key: 'discard', saved: -c.leave(x.hand), title: `Pass and discard the ${num(x.hand)}`, pass: true });
  } else if (x.phase === 'second') {
    const s = c.second(x.hand, x.from, true);
    for (const o of s.all) list.push({ key: o.slot, saved: -o.value, risky: o.risky, slot: o.slot, title: `Put the ${num(x.hand)} on ${spot(see, o.slot)}` });
    if (x.from >= 0) list.push({ key: x.from, saved: -s.back, slot: x.from, title: `Put the ${num(x.hand)} back at ${place(x.from)}` });
    list.push({ key: 'discard', saved: -s.discard, title: `Discard the ${num(x.hand)}`, pass: true });
  }
  const last = c.closing && !quick && x.phase !== 'take' ? list.find(o => typeof o.key === 'number' && see[o.key] === HIDDEN) : null, stay = last && list.filter(o => o !== last).sort((a, b) => b.saved - a.saved)[0];
  if (last && stay) { const q = [...see]; q[last.key] = x.hand; last.end = Rules.settled(q); last.odds = odds(x, c, last.key, stay.key); last.saved = stay.saved + last.odds.diff; last.risky = false; last.title = 'Go out: ' + last.title[0].toLowerCase() + last.title.slice(1); stay.wait = last.odds; stay.out = last; }
  for (const o of list) if (o.risky) o.saved = Math.min(o.saved, 0) - 8;
  list.sort((a, b) => b.saved - a.saved); for (const o of list) if (o.pass) o.text = c.leaves[x.hand] ? `The next player can finish a set with ${an(x.hand)}.` : o === list[0] ? 'It would not improve any other spot.' : `You lose the chance to use the ${num(x.hand)}.`;
  list.coach = c; return list;
}
function explain(o, c) {
  if (o.odds) return outText(o);
  if (o.risky) return `It turns over your last hidden card and ends the round. You aren't safely ahead, so you'd probably score double.`;
  if (o.text !== undefined) return o.text; const x = cur(), see = c.see, w = why(c, see, o.slot, x.hand);
  return `It ${w || 'changes nothing'}.` + (x.phase === 'place' && see[o.slot] !== HIDDEN && see[o.slot] !== x.hand ? secondStep(c, o.slot, x.hand) : '');
}

// ---- judging ----
function judge(key, go) {
  if (!ready(() => judge(key, go))) return;
  const list = choices(), mine = list.find(o => o.key === key); if (!mine) return; const best = list[0], loss = Math.max(0, best.saved - mine.saved), x = cur();
  x.tip = null; const kind = x.phase, t = S.tally[kind] || (S.tally[kind] = { n: 0, good: 0, lost: 0 }), result = { mine, best, loss, c: list.coach, kind };
  if (S.tab === 'practice') return answered(result);
  const count = () => { t.n++; t.lost += loss; if (loss < 1) t.good++; x.lost += loss; x.moves++; if (loss > (x.worst?.loss || 1)) x.worst = { loss, text: `You chose: ${mine.title}. Better: ${best.title}.` }; };
  if (mine.odds && S.set.coach !== 'off') { // going out always gets a second look
    const d = mine.odds.diff, stay = list.find(o => o.wait), head = d > 1.5 ? 'Good time to go out' : d < -1.5 ? 'Too early to go out' : 'Going out is a toss-up';
    ask = { ...result, best: d >= 0 ? mine : stay, yes: 'Go out', no: 'Not yet', good: d > 1.5, go: () => { count(); go(); } }; ask.html = `<h2>${head}</h2><ul><li><b>Go out</b><span>${outText(mine)}${outMath(mine)}</span></li><li><b>Wait</b><span>${stay.title}. You\u2019d score about ${num(Math.round(mine.odds.wait))} on average.</span></li></ul><p class="soft">${outEdge(mine)}</p>`; return draw();
  }
  if (S.set.coach === 'stop' && loss >= STOP) { ask = { ...result, go: () => { count(); go(); } }; ask.html = verdict(result, `That gives up about ${points(round(loss))}`); return draw(); }
  count(); x.note = S.set.coach === 'off' ? '' : loss >= STOP ? verdict(result, `That gave up about ${points(round(loss))}`) : loss >= 1 ? `<h2>Close call</h2><p>${best.title} was slightly better, by about a point.</p>` : list.length > 1 && list[1].saved < best.saved - STOP ? `<h2>Good move</h2><p>${explain(best, list.coach)}</p>` : '';
  x.tone = loss >= STOP ? 'bad' : loss < 1 ? 'good' : ''; go(); if (x.note && loss >= STOP && S.set.coach === 'after') show();
}
const verdict = (r, head) => { // when the simple sum would not have found it, say so
  const a = sum(r.mine, r.c), b = sum(r.best, r.c), blind = a && b && a.total >= b.total && !r.mine.risky && !r.mine.odds && !r.best.odds;
  return `<h2>${head}</h2><ul><li><b>You</b><span>${r.mine.title}. ${full(r.mine, r.c)}</span></li><li><b>Better</b><span>${r.best.title}. ${full(r.best, r.c)}</span></li></ul>${blind ? '<p class="soft">The sum alone misses this one. The computer also checks every card that could come out.</p>' : ''}`;
};

// ---- playing a turn ----
function newGame() { S.play = { totals: Array(S.set.players).fill(0), names: NAMES.slice(0, S.set.players), round: 0, starter: Math.floor(Math.random() * S.set.players), history: [] }; newRound(); }
function newRound() { const x = S.play; Object.assign(x, { g: Rules.deal(x.totals.length, x.starter), round: x.round + 1, lost: 0, moves: 0, worst: null, note: '', tone: '', say: '', shown: -1, tip: null }); begin(); }
function begin() { // whose turn is it?
  const x = S.play; clearTimeout(timer); Object.assign(x, { hand: null, from: -1, taken: false });
  if (x.g.over) return endRound(); x.phase = x.g.turn ? 'wait' : 'take'; draw(); if (x.g.turn) timer = setTimeout(foeTurn, x.g.turns ? +S.set.speed : 700);
}
function foeTurn() {
  const x = S.play, g = x.g, p = g.turn, steps = []; if (S.tab !== 'play') return; playTurn(g, +S.set.level, s => steps.push(s));
  const says = []; for (const s of steps) if (s.do === 'put' || s.do === 'then') says.push(`${num(s.card)} on ${s.was === HIDDEN ? 'hidden' : num(s.was)}`); else if (s.do === 'back') says.push(`${num(s.card)} back`); else if (s.do === 'set') says.push(`three ${num(s.card)}s out`); else if (s.do === 'pass') says.push(`drew ${an(s.card)}, passed`);
  x.say = `${x.names[p]}: ${says.join(', ')}`; if (g.ender === p && !g.over) x.say = `${x.names[p]} went out. This is your last turn.`; x.shown = p; begin();
}
function tapDiscard() {
  const x = cur(); if (!x || ask || x.done) return;
  if (x.phase === 'take') return judge('take', () => { x.hand = x.g.pile.pop(); x.taken = true; x.phase = 'place'; draw(); });
  if (x.phase === 'place' && x.taken) { x.g.pile.push(x.hand); Object.assign(x, { hand: null, taken: false, phase: 'take', note: '', tip: null }); return draw(); } // changed your mind
  if (x.phase === 'place' || x.phase === 'second') judge('discard', () => finishTurn());
}
function tapDeck() { const x = cur(); if (x && !ask && !x.done && x.phase === 'take') judge('draw', () => { x.hand = Rules.draw(x.g); x.phase = 'place'; draw(); }); }
function tapSlot(i) {
  const x = cur(); if (!x || ask || x.done || (x.phase !== 'place' && x.phase !== 'second')) return;
  judge(i, () => { const second = x.phase === 'second'; x.hand = Rules.replace(x.g, i, x.hand); x.from = i; x.after = second ? 'finish' : 'second'; sets(); });
}
function sets() { // remove sets, asking for the slide when it matters
  const x = S.play, b = x.g.boards[0], line = Rules.findSet(b.see); if (!line) { if (x.after === 'finish') return finishTurn(); x.phase = 'second'; return draw(); }
  const o = [false, true].map(d => Rules.slide([...b.see], line, d)); x.removed = true; x.from = -1;
  if (o[0].join() === o[1].join()) { x.phase = 'wait'; draw(); return void (timer = setTimeout(() => { Rules.removeSet(x.g, 0, line, false); sets(); }, 650)); }
  x.phase = 'slide'; x.slides = o; draw();
}
function slide(k) {
  const x = S.play, c = new Coach(x.g), v = x.slides.map(s => c.settle(s)), loss = Math.max(0, v[k] - Math.min(...v)), line = Rules.findSet(x.g.boards[0].see);
  x.lost += loss; if (loss >= 1) { x.note = `<h2>The other slide was better</h2><p>By about ${points(round(loss))}. It keeps more of your pairs lined up.</p>`; x.tone = 'bad'; } else { x.note = ''; }
  Rules.removeSet(x.g, 0, line, !!k); sets();
}
function finishTurn() { const x = S.play; Rules.discard(x.g, x.hand, x.phase !== 'place' && x.removed); x.removed = false; Rules.endTurn(x.g); x.say = ''; begin(); }
function endRound() {
  const x = S.play, g = x.g; x.phase = 'over'; x.totals = x.totals.map((t, p) => t + g.score[p]); x.starter = (x.starter + 1) % x.totals.length; x.finished = Math.max(...x.totals) >= 100; draw();
}

// ---- practice ----
const KINDS = { mixed: 'Mixed', close: 'Close calls', take: 'Take or draw', place: 'First swap', second: 'Second swap', end: 'Near the end' };
function nextQuestion() { quick = true; try { findQuestion(); } finally { quick = false; } draw(); }
function findQuestion() {
  const kind = S.kind; let q = null;
  for (let tries = 0; tries < 600 && !q; tries++) {
    const g = Rules.deal(3, 0), stop = 3 + Math.floor(Math.random() * 55); while (!g.over && g.turns < stop) playTurn(g, 1.5); if (g.over) continue;
    const hid = Rules.hidden(g.boards[g.turn]); if (!hid || (kind === 'end') !== (hid <= 2 || g.ender >= 0) && (kind === 'end' || Math.random() < .7)) continue;
    const k = g.turn, r = a => [...a.slice(k), ...a.slice(0, k)]; g.boards = r(g.boards); g.turn = 0; if (g.ender >= 0) g.ender = (g.ender - k + 3) % 3; // you sit first
    const phase = KINDS[kind] && ['take', 'place', 'second'].includes(kind) ? kind : ['take', 'place', 'second', 'second'][Math.floor(Math.random() * 4)], x = { g, phase, hand: null, from: -1, taken: false, done: false, note: '' };
    if (phase !== 'take') { x.hand = Rules.draw(g); if (phase === 'second') { const s = new Coach(g).place(x.hand); if (s < 0) continue; x.first = x.hand; x.hand = Rules.replace(g, s, x.hand); x.from = s; if (Rules.findSet(g.boards[0].see)) continue; } }
    if (kind === 'close' && new Coach(g).closing) continue; const was = S.quiz; S.quiz = x; const l = choices(); S.quiz = was; const best = l[0], sort = o => typeof o.key === 'string' ? o.key : o.key === x.from ? 'back' : g.boards[0].see[o.key] === HIDDEN ? 'hidden' + Coach.partners(g.boards[0].see, o.key, x.hand).length : 's' + o.key;
    const other = l.find(o => !o.risky && sort(o) !== sort(best)); if (!other) continue; const gap = best.saved - other.saved;
    if (kind === 'close') { if (gap < .8 || gap > 3) continue; x.pair = Math.random() < .5 ? [best.key, other.key] : [other.key, best.key]; }
    else if (gap < 1.2 || (phase === 'place' && best.saved > 13 && sort(best) === 'hidden0' && Math.random() < .85)) continue;
    q = x;
  }
  S.quiz = q; ask = null;
}
function answered(r) {
  const x = S.quiz, t = S.tally.quiz || (S.tally.quiz = { n: 0, good: 0, lost: 0, streak: 0, top: 0 }), ok = r.loss < 1; if (x.pair && !x.pair.includes(r.mine.key)) return;
  t.n++; t.lost += r.loss; t.good += ok; t.streak = ok ? t.streak + 1 : 0; t.top = Math.max(t.top, t.streak); x.done = true; x.judged = { tip: tipFor(r.best, r.mine, r.c, r.kind, x) }; x.pick = r.mine.key; x.best = r.best.key; x.tone = ok ? 'good' : 'bad';
  const other = x.pair && r.mine.key === r.best.key ? choices().find(o => o.key === x.pair.find(k => k !== r.best.key)) : null, pts = o => o.saved > .5 ? `saves ${round(o.saved)}` : 'saves 0';
  x.note = ok ? `<h2>${other ? 'Right' : 'Good move'}</h2><ul><li><b>${other ? pts(r.mine) : 'Yours'}</b><span>${r.mine.title}. ${full(r.mine, r.c)}</span></li>${other ? `<li><b>${pts(other)}</b><span>${other.title}. ${full(other, r.c)}</span></li>` : ''}</ul>` : verdict(r, `That gives up about ${points(Math.max(1, round(r.loss)))}`);
  draw();
}

// ---- drawing ----
const UNDO = `<span class="c back2"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`; // while a taken card can still go back, the card under it only confuses
const pile = (id, label, inner, can, best, aria) => `<button class="pile${can ? ' can' : ''}${best ? ' best' : ''}" id="${id}" ${can ? '' : 'disabled style="opacity:1"'} aria-label="${aria}">${inner}<span>${label}</span></button>`;
function drawBoard(x, active) {
  const b = x.g.boards[0], box = $('board'), have = new Map([...box.children].map(e => [e.dataset.id, e])), key = S.tab[0] + (x.g.boards[0].id[0] >= 0 ? '' : ''), hint = ask || x;
  const best = ask ? ask.best.key : x.done ? x.best : x.tip ?? null, pick = ask ? ask.mine.key : x.done ? x.pick : null;
  b.see.forEach((v, i) => {
    if (v === EMPTY) return; const id = key + b.id[i]; let e = have.get(id); have.delete(id);
    if (!e) { e = document.createElement('button'); e.dataset.id = id; e.style.transition = 'none'; box.append(e); requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transition = ''; })); }
    if (e.dataset.v !== String(v)) { e.innerHTML = face(v); e.dataset.v = v; }
    e.dataset.i = i; e.style.transform = `translate(${Math.floor(i / ROWS) * 100}%,${i % ROWS * 100}%)`; e.disabled = !active || !!(x.pair && !x.pair.includes(i));
    e.className = i === best ? 'best' : i === pick ? 'pick' : x.pair && !x.done && x.pair.includes(i) ? 'ab' : ''; e.setAttribute('aria-label', `Row ${i % ROWS + 1}, column ${'ABCDEF'[Math.floor(i / ROWS)]}: ${v === HIDDEN ? 'hidden' : v}`);
  });
  for (const e of have.values()) e.remove();
}
function draw() {
  save(); warm(); const tab = S.tab, x = cur(), help = tab === 'help' || tab === 'tips'; for (const [id, t] of [['tabPlay', 'play'], ['tabPractice', 'practice'], ['tabTips', 'tips'], ['tabHelp', 'help']]) $(id).setAttribute('aria-current', t === tab);
  for (const id of ['score', 'foes', 'prompt', 'table', 'mine', 'say']) $(id).hidden = help || (tab === 'practice' && !x && id !== 'say'); $('help').hidden = tab !== 'help'; $('tips').hidden = tab !== 'tips'; if (tab === 'tips') drawTips(); $('kinds').hidden = tab !== 'practice'; $('more').hidden = tab !== 'play'; if (help) return;
  $('kinds').innerHTML = Object.entries(KINDS).map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === S.kind}">${n}</button>`).join('');
  if (!x) { $('say').innerHTML = '<h2>No position found</h2><button class="main" data-do="next">Try again</button>'; return; }
  const g = x.g, me = g.boards[0], mine = g.turn === 0 && !g.over, play = tab === 'play', q = S.tally.quiz || { n: 0, good: 0, streak: 0, top: 0, lost: 0 };
  $('score').innerHTML = play ? `<span>Round ${x.round}</span><span>Your total <b>${num(x.totals[0])}</b></span>` : `<span><b>${q.good}</b> of ${q.n} right</span><span>Streak <b>${q.streak}</b>, best ${q.top}</span>`;
  $('foes').className = g.boards.length === 2 ? 'one' : '';
  $('foes').innerHTML = g.boards.slice(1).map((b, k) => { const p = k + 1; return `<div class="foe${play && !g.over && (g.turn === p || x.shown === p && x.phase === 'take') ? ' on' : ''}"><p><b>${play ? x.names[p] : p === 1 ? 'Next' : 'Other'}</b><span>${play ? 'total ' + num(x.totals[p]) : num(Rules.points(b)) + ' showing'}</span></p>${mini(b.see)}</div>`; }).join('');
  const ph = x.phase, idle = ask || x.done, can = k => !idle && mine && (!x.pair || x.pair.includes(k)), top = g.pile[g.pile.length - 1], best = ask ? ask.best.key : x.done ? x.best : x.tip ?? null, throwOk = ph === 'second' || ph === 'place';
  $('table').innerHTML = pile('deck', 'Deck', face(HIDDEN), ph === 'take' && can('draw'), best === 'draw', 'Draw from the deck') + pile('discard', x.taken && ph === 'place' ? 'Put it back' : 'Discard', x.taken && ph === 'place' ? UNDO : mine && x.hand !== null ? face(top).replace('class="c"', 'class="c used"') : face(top), (ph === 'take' && can('take')) || (throwOk && can('discard')), best === 'take' || best === 'discard', ph === 'take' ? `Take the ${top} from the discard pile` : x.taken && ph === 'place' ? 'Put the card back' : 'Discard your card') + `<div class="pile">${face(mine && x.hand !== null ? x.hand : undefined)}<span>In your hand</span></div>`;
  $('mySum').textContent = `${num(Rules.points(me))} showing, ${Rules.hidden(me)} hidden`; $('mine').className = mine && !idle ? 'on' : ''; drawBoard(x, !idle && mine && throwOk);

  const say = $('say'); say.className = ask ? ask.good ? 'good' : 'bad' : x.note ? x.tone || '' : ''; let h = '', top1 = '', top2 = '';
  if (ask) h = ask.html + `<div class="row"><button class="${ask.good ? '' : 'main'}" data-do="change">${ask.no || 'Change my move'}</button><button class="${ask.good ? 'main' : ''}" data-do="anyway">${ask.yes || 'Do it anyway'}</button></div><button data-do="tip">See an example of this</button>`;
  else if (play && ph === 'over') {
    const low = Math.min(...x.totals), won = x.totals[0] === low;
    h = `<h2>${x.finished ? won ? 'You won the game' : `${x.names[x.totals.indexOf(low)]} won the game` : g.score[0] === Math.min(...g.score) ? 'You won the round' : `${x.names[g.score.indexOf(Math.min(...g.score))]} won the round`}</h2><table><thead><tr><th>Player</th><th>Round</th><th>Total</th></tr></thead><tbody>${x.names.map((n, p) => `<tr><td>${n}${g.ender === p ? ' (went out)' : ''}</td><td>${num(g.score[p])}${g.score[p] !== g.raw[p] ? ' doubled' : ''}</td><td>${num(x.totals[p])}</td></tr>`).join('')}</tbody></table><p>Your choices gave up about ${points(round(x.lost))} this round, across ${x.moves} decisions.</p>${x.worst ? `<p class="soft"><b>Biggest one (${round(x.worst.loss)}):</b> ${x.worst.text}</p>` : ''}<button class="main" data-do="${x.finished ? 'new' : 'round'}">${x.finished ? 'Play again' : 'Next round'}</button>`;
  } else if (ph === 'slide') h = `<h2>Which way should they slide?</h2><div class="slides">${x.slides.map((s, k) => `<button data-slide="${k}">${mini(s)}<span>${k ? 'Down, then left' : 'Left, then down'}</span></button>`).join('')}</div>`;
  else {
    const last = g.ender >= 0 ? ' This is your last turn.' : '', want = ph === 'take' ? `Take the ${num(top)}, or draw?` : ph === 'place' ? `Where does the ${num(x.hand)} go?` : ph === 'second' ? `The ${num(x.hand)} came out. Where now?` : '';
    const how = x.pair ? 'Two good options are marked. Which is better?' : ph === 'take' ? 'Tap the discard or the deck.' : ph === 'place' ? x.taken ? 'Tap a spot, or put it back on the pile.' : 'Tap a spot, or tap the discard to pass.' : 'Tap another spot, the same spot to put it back, or the discard.';
    if (x.done) h = x.note + '<button class="main" data-do="next">Next question</button><button data-do="tip">See an example of this</button>';
    else { h = x.note || ''; if (want && play) h += '<div class="row"><button data-do="hint">Show the best move</button><button data-do="tip">See a tip</button></div>'; }
    top1 = x.done ? (x.tone === 'good' ? 'Right' : 'Not the best one') : want || (play && g.turn ? `${x.names[g.turn]} is playing` : 'Set of three');
    top2 = x.done ? 'The best choice is outlined in green.' : (want ? how + last : '') + (!play && ph === 'second' ? ` You drew ${an(x.first)} and put it at ${place(x.from)}.` : '');
    if (play && x.say && (ph === 'take' || ph === 'wait' && g.turn)) top2 = x.say + (ph === 'take' && !x.say.includes('last turn') ? last : '');
  }
  if (queued) top2 = 'Playing it out a few times\u2026';
  if (ask) { top1 = ask.yes ? 'Go out?' : 'Are you sure?'; top2 = ask.yes ? 'This is your last hidden card.' : 'The better move is outlined in green, yours in red.'; } else if (ph === 'over') { top1 = 'Round over'; top2 = 'The scores are below.'; } else if (ph === 'slide') { top1 = 'You made a set'; top2 = 'Pick how the rest slide, below.'; }
  $('prompt').innerHTML = `<h2>${top1}</h2><p class="soft">${top2}</p>`; say.hidden = !h; say.className = ph === 'slide' || ph === 'over' ? '' : say.className;
  say.innerHTML = h; const low = ask ? 'ask' : x.done ? 'done' : ph === 'slide' || ph === 'over' ? ph : ''; if (low !== lowered) { lowered = low; low ? show() : $('prompt').scrollIntoView({ block: 'nearest', behavior: calm() }); }
}
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
const show = () => { const e = $('say'); if (!e.hidden) e.scrollIntoView({ block: e.offsetHeight > innerHeight - 20 ? 'start' : innerWidth < 900 ? 'end' : 'nearest', behavior: calm() }); }; // a panel taller than the screen starts at its heading
function hint() { if (!ready(hint)) return; const x = S.play, l = choices(), b = l[0]; x.tip = b.key; x.note = `<h2>${b.title}</h2><p>${full(b, l.coach)}</p>`; x.tone = 'good'; draw(); show(); }

// ---- tips ----
function tipFor(best, mine, c, kind, x) { // the lesson that fits this decision
  const see = c.see, i = best.slot, v = kind === 'take' ? c.top : x.hand, sets = o => o && typeof o.key === 'number' && Coach.completes(see, o.key, v);
  if (mine?.risky || mine?.odds || best.odds) return 'out'; if (sets(mine) && v < 0) return 'neg'; if (kind === 'take') return best.key === 'draw' ? 'low' : c.last ? 'final' : Coach.completes(see, i, v) ? 'set' : 'pair';
  if (kind === 'place') { if (best.key === 'discard') return 'pass'; if (sets(best)) return 'set'; if (c.last) return 'final'; if (see[i] !== HIDDEN) return 'free'; return Coach.partners(see, i, v).length ? 'pair' : c.hiddenN > 5 ? 'cover' : 'uncover'; }
  return best.key === x.from ? 'back' : sets(best) ? 'free' : c.last ? 'final' : best.key !== 'discard' && see[i] === HIDDEN ? 'cover' : 'uncover';
}
function openTip() { const x = cur(), r = ask || x.judged; let id; if (!r && !ready(openTip)) return; if (r) id = r.tip || tipFor(r.best, r.mine, r.c, r.kind, x); else { const l = choices(); id = tipFor(l[0], null, l.coach, x.phase, x); } S.back = S.tab; held = ask; S.tip = { id, step: 0, pick: null }; go('tips'); $('lesson').scrollIntoView({ block: 'start' }); }
const nice = s => ({ take: 'Take it', draw: 'Draw', discard: 'Discard it', go: 'Go out', wait: 'Wait' })[s] || s;
// "Learn the game": hands-on steps. sim is a little practice table that the steps share.
const DEAL = readBoard('4 9 0 6 11 3 / 1 7 5 2 8 12 / 10 2 1 7 0 5 / 6 3 8 9 4 1'), allHidden = () => DEAL.map(() => HIDDEN);
let sim = null;
const RULES = [
  { title: 'Get the lowest score', board: () => DEAL.map((v, i) => i % 5 ? HIDDEN : v), say: '<p>Everyone has 24 cards, face down. Your score is what they add up to, so <b>low is good</b>. Cards run from \u22122 to 12.</p>' },
  { title: 'Flip one card in each row', start: () => ({ see: allHidden(), left: 4 }), say: s => s.left ? `<p>Every round starts like this. <b>Tap one card in each row.</b> ${s.left} to go.</p>` : '<p>That\u2019s all you get to see at first. The rest stay hidden until you replace them.</p>',
    can: (s, i) => s.left && s.see[i] === HIDDEN && !s.see.some((v, k) => v !== HIDDEN && k % ROWS === i % ROWS), tap: (s, i) => { s.see[i] = DEAL[i]; s.left--; }, done: s => !s.left },
  { title: 'Take the discard, or draw', keep: true, start: s => ({ ...s, top: 2, hand: null }), say: s => s.hand === null ? '<p>Each turn starts with a choice. The discard is a 2, which you can see. The deck is a surprise. <b>Tap one.</b></p>' : `<p>You ${s.took ? 'took the 2' : 'drew a 5'}. It\u2019s in your hand now.</p>`,
    piles: true, choose: (s, k) => { s.took = k === 'take'; s.hand = s.took ? 2 : 5; if (s.took) s.top = 9; }, done: s => s.hand !== null },
  { title: 'Swap it in', keep: true, start: s => ({ ...s, from: -1 }), say: s => s.from < 0 ? '<p><b>Tap any card to replace it.</b> A high one, or a hidden one if you\u2019re feeling lucky.</p>' : `<p>Your ${num(s.put)} went in and ${an(s.hand)} came out. Now you hold the ${num(s.hand)}.</p>`,
    can: s => s.from < 0, tap: (s, i) => { s.put = s.hand; s.hand = DEAL[i]; s.see[i] = s.put; s.from = i; }, done: s => s.from >= 0 },
  { title: 'Then swap again, or discard', keep: true, start: s => ({ ...s, over: '' }), say: s => s.over || `<p>This is the fun part. <b>Put the ${num(s.hand)} on another card, put it straight back, or discard it.</b></p>`, throwOut: true,
    can: s => !s.over, tap: (s, i) => { if (i === s.from) { const back = s.see[i]; s.see[i] = s.hand; s.over = `<p>You put the ${num(s.hand)} back, so the ${num(back)} is discarded. Your turn is over.</p>`; } else { const out = s.see[i] === HIDDEN ? DEAL[i] : s.see[i]; s.see[i] = s.hand; s.over = `<p>The ${num(s.hand)} went in and ${an(out)} came out. That one is discarded, and your turn is over.</p>`; } s.hand = null; },
    choose: s => { s.over = `<p>You discarded the ${num(s.hand)}. Discarding always ends your turn.</p>`; s.hand = null; }, done: s => !!s.over },
  { title: 'Three in a line disappear', start: () => ({ see: readBoard('8 2 8 5 ? ? / 2 0 9 4 ? ? / ? 1 ? 3 0 ? / 0 ? 4 1 ? ?'), hand: 8 }), say: s => s.gone ? '<p>Gone! Three equal cards touching in a row or column are removed, and the rest <b>slide left and down</b>. If the order matters, the game asks you.</p>' : '<p>You\u2019re holding an 8. <b>Tap the card that lines up three 8s.</b></p>',
    can: (s, i) => !s.gone && s.see[i] !== HIDDEN && s.see[i] !== 8, tap: (s, i) => { if (i !== 4) { s.nudge = true; return; } s.see[i] = 8; s.see = Rules.slide(s.see, [0, 4, 8], false); s.hand = null; s.gone = true; }, nudge: 'Not that one. Look at the top row.', done: s => s.gone },
  { title: 'Watch out for negatives', board: () => readBoard('-2 -2 1 5 ? ? / 2 0 9 4 ? ? / ? 1 ? 3 0 ? / 0 ? 4 1 ? ?'), mark: ['1A', '1B'], say: '<p>Three negatives in a line are removed too, and that <b>costs</b> you points. Keep them apart.</p><p>Drew something you can\u2019t use? Tap the discard pile to pass.</p>' },
  { title: 'Going out', board: () => readBoard('3 1 0 2 . . / 2 0 1 4 . . / 1 1 3 0 . . / 0 0 4 ? . .'), mark: ['4D'], say: '<p>When you replace your <b>last hidden card</b>, you go out. Everyone else gets one more turn, then all cards are turned over.</p><p>Be careful: if you went out and anyone finishes lower than you, <b>your score doubles</b>.</p>' },
  { title: 'Winning', say: '<p>Scores add up round by round. When someone reaches <b>100</b>, the game ends and the <b>lowest total wins</b>.</p><p>That\u2019s the whole game. You\u2019re ready to play.</p>' }];
const cells = (see, mark, can) => `<div class="tb">${see.map((v, i) => v === EMPTY ? '<span></span>' : `<button data-sim="${i}" ${can?.(i) ? '' : 'disabled'} class="${mark?.includes(place(i)) ? 'best' : can?.(i) ? 'ask' : ''}" aria-label="${place(i)}: ${v === HIDDEN ? 'hidden' : v}">${face(v)}</button>`).join('')}</div>`;
const page = h => { $('lesson').innerHTML = h; return true; };
function drawWalk() { // true when this drew the page, false for a winning example
  const t = S.tip, on = !!S.walk; document.body.classList.toggle('walking', on); document.querySelector('header h1').textContent = on ? 'Learn' : 'SeaFlo with tips'; $('walk').hidden = !on || S.walk === 'menu' || !!t.end; if (!on) return false; $('backBar').hidden = true;
  const at = LESSONS.findIndex(l => l.id === t.id), n = Math.min(t.rule || 0, RULES.length - 1); $('walk').querySelector('i').style.width = 100 * (S.walk === 'win' ? at / LESSONS.length : n / RULES.length) + '%';
  if (S.walk === 'menu') return page(`<h3>What do you want to learn?</h3><div class="pickWalk"><button data-tip="rules"><b>Learn the game</b><span>New here? Play through one turn. About 2 minutes.</span></button><button data-tip="win"><b>Learn to win</b><span>${LESSONS.length} short puzzles on the best moves.${S.learned.length ? ` You\u2019ve done ${S.learned.length}.` : ''}</span></button></div>`);
  if (t.end) return page(S.walk === 'win' ? '<h3>You know the winning moves</h3><p>Try them with tips on. The coach stops you before a costly move and shows a better one.</p><div class="row"><button class="main" data-tip="play">Play with tips</button><button data-tip="home">Back to SeaFlo</button></div>' : '<h3>You know how to play</h3><p>Jump into a game, or learn how to win first.</p><div class="row"><button class="main" data-tip="home">Play</button><button data-tip="win">Learn to win</button></div>');
  if (S.walk === 'win') return false;
  const p = RULES[n]; if (!sim || sim.n !== n) { const old = sim?.see ? sim : { see: DEAL.map((v, i) => i % 5 ? HIDDEN : v), hand: 5, from: 0, put: 2 }; sim = p.start ? { ...p.start({ ...old, see: [...old.see] }), n } : { n }; }
  const s = sim, ok = !p.done || p.done(s), see = p.board ? p.board() : s.see, pile = (k, v, l) => `<button data-choose="${k}" ${ok ? 'disabled' : ''}>${face(v)}<span>${l}</span></button>`;
  return page(`<h3>${p.title}</h3>${p.piles ? `<div class="simPiles">${pile('draw', HIDDEN, 'Deck')}${pile('take', s.top, 'Discard')}<div>${face(s.hand)}<span>Your card</span></div></div>` : s.hand != null && p.start ? `<div class="held">${face(s.hand)}<span>In your hand</span></div>` : ''}${see ? cells(see, p.mark, p.can && !ok ? i => p.can(s, i) : null) : ''}<div aria-live="polite" class="text">${typeof p.say === 'function' ? p.say(s) : p.say}${s.nudge && !ok ? `<p class="wrong">${p.nudge}</p>` : ''}</div><div class="row">${n ? '<button data-tip="prev">Back</button>' : ''}${p.throwOut && !ok ? '<button data-choose="discard">Discard it</button>' : `<button class="main" data-tip="fwd" ${ok ? '' : 'disabled'}>${n + 1 < RULES.length ? 'Next' : 'Finish'}</button>`}</div>`);
}
function drawTips() {
  if (drawWalk()) return;
  const t = S.tip, n = Math.max(0, LESSONS.findIndex(l => l.id === t.id)), l = LESSONS[n], s = l.steps[t.step] || l.steps[0], done = t.pick !== null, ok = s.ok.includes(t.pick), fine = s.fine?.includes(t.pick);
  const cls = k => done && s.ok.includes(k) ? 'best' : done && k === t.pick ? 'pick' : '', opts = s.kind === 'take' ? ['take', 'draw'] : s.kind === 'out' ? ['go', 'wait'] : ['discard'];
  $('backBar').hidden = !S.back; $('backBar').firstElementChild.textContent = S.back === 'practice' ? 'Back to practice' : 'Back to your game';
  $('lesson').innerHTML = `<p class="soft">Example ${n + 1} of ${LESSONS.length}${l.steps.length > 1 ? `, step ${t.step + 1} of ${l.steps.length}` : ''}</p><h3>${l.title}</h3><p>${s.say}</p>`
    + (s.board ? `<div class="held">${face(s.card)}<span>${s.kind === 'take' ? 'On the discard' : 'In your hand'}</span></div><div class="axes"><div class="cols" aria-hidden="true">${[...'ABCDEF'].map(x => `<i>${x}</i>`).join('')}</div><div class="rows" aria-hidden="true"><i>1</i><i>2</i><i>3</i><i>4</i></div><div class="tb">${readBoard(s.board).map((v, i) => v === EMPTY ? '<span></span>' : `<button class="${cls(place(i))}" data-pick="${place(i)}" ${done || s.kind === 'take' ? 'disabled' : ''} aria-label="${place(i)}: ${v === HIDDEN ? 'hidden' : v}">${face(v)}</button>`).join('')}</div></div>` : '')
    + `<div class="row">${opts.map(o => `<button class="${cls(o)}" data-pick="${o}" ${done ? 'disabled' : ''}>${nice(o)}</button>`).join('')}</div>`
    + (done ? `<div aria-live="polite"><h3 class="${ok || fine ? 'right' : 'wrong'}">${ok ? 'Right' : fine ? 'Also fine' : 'Not the best one'}</h3><p>${fine ? 'The coach rates that about the same. The usual answer: ' + s.why[0].toLowerCase() + s.why.slice(1) : s.why}</p></div>` : s.kind === 'place' || s.kind === 'second' ? '<p class="soft">Tap a card on the board, or discard.</p>' : '')
    + `<div class="row">${done ? `<button class="main" data-tip="next">${t.step + 1 < l.steps.length ? 'What happens next' : n + 1 < LESSONS.length ? 'Next example' : 'Start again'}</button>` : ''}</div><label class="soft" for="pickTip">Jump to an example</label><select id="pickTip">${LESSONS.map(o => `<option value="${o.id}" ${o === l ? 'selected' : ''}>${S.learned.includes(o.id) ? '\u2713 ' : ''}${o.title}</option>`).join('')}</select>`;
}
const setTip = (id, step = 0) => { S.tip = { id, step, pick: null }; draw(); $('lesson').scrollIntoView({ block: 'start' }); };
$('tips').onchange = e => { if (e.target.id === 'pickTip') setTip(e.target.value); };
$('tips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const t = S.tip, n = LESSONS.findIndex(l => l.id === t.id), l = LESSONS[n];
  if (b.dataset.pick) { t.pick = b.dataset.pick; if (t.step === l.steps.length - 1 && !S.learned.includes(l.id)) S.learned.push(l.id); draw(); return $('lesson').scrollIntoView({ block: innerWidth < 900 || innerHeight < 600 ? 'end' : 'nearest' }); }
  const k = b.dataset.tip; if (k === 'home') return goHome(); if (k === 'exit') { S.walk = 'menu'; S.tip = { rule: 0, id: LESSONS[0].id, step: 0, pick: null }; return draw(); } if (k === 'play') { S.walk = false; S.tip = { id: LESSONS[0].id, step: 0, pick: null }; return go('play'); }
  if (b.dataset.sim) { RULES[sim.n].tap(sim, +b.dataset.sim); return draw(); } if (b.dataset.choose) { RULES[sim.n].choose(sim, b.dataset.choose); return draw(); }
  if (k === 'rules' || k === 'win') { S.walk = k; sim = null; S.tip = { rule: 0, id: k === 'win' ? (LESSONS.find(l => !S.learned.includes(l.id)) || LESSONS[0]).id : LESSONS[0].id, step: 0, pick: null }; draw(); return scrollTo(0, 0); }
  if (k === 'fwd' || k === 'prev') { const i = (t.rule || 0) + (k === 'fwd' ? 1 : -1); S.tip = { ...t, rule: i, end: i >= RULES.length }; draw(); return scrollTo(0, 0); }
  if (k === 'next' && S.walk === 'win' && t.step + 1 === l.steps.length && n + 1 === LESSONS.length) { S.tip = { end: true, id: l.id, step: 0, pick: null }; draw(); return scrollTo(0, 0); }
  if (k === 'back') return go(S.back); if (k === 'next') return t.step + 1 < l.steps.length ? setTip(l.id, t.step + 1) : setTip(LESSONS[(n + 1) % LESSONS.length].id); if (k) setTip(k);
};

// ---- events ----
const goHome = () => { save(); location.href = HOME; }; $('toHome').onclick = () => { S.walk = false; goHome(); };
const go = t => { ask = null; if (t === S.back) { ask = held; } if (t !== 'tips' && t !== 'help') { S.back = ''; held = null; } if (t !== 'tips') { S.walk = false; document.body.classList.remove('walking'); document.querySelector('header h1').textContent = 'SeaFlo with tips'; } S.tab = t; lowered = ''; clearTimeout(timer); if (t === 'play') { if (!S.play) return newGame(); if (S.play.phase === 'wait') { if (S.play.g.turn) return begin(); return sets(); } } if (t === 'practice' && !S.quiz) return nextQuestion(); draw(); };
$('tabPlay').onclick = () => go('play'); $('tabPractice').onclick = () => go('practice'); $('tabHelp').onclick = () => go('help'); $('tabTips').onclick = () => go('tips');
$('kinds').onclick = e => { const k = e.target.dataset.kind; if (k) { S.kind = k; nextQuestion(); } };
$('table').onclick = e => { const b = e.target.closest('button'); if (b?.id === 'deck') tapDeck(); if (b?.id === 'discard') tapDiscard(); };
$('board').onclick = e => { const b = e.target.closest('button'); if (b) tapSlot(+b.dataset.i); };
$('say').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.slide) return slide(+b.dataset.slide);
  ({ change: () => { ask = null; draw(); }, anyway: () => { const a = ask; ask = null; S.play.note = ''; a.go(); }, next: nextQuestion, round: newRound, new: newGame, hint, tip: openTip })[b.dataset.do]?.();
};
for (const [id, k] of [['setPlayers', 'players'], ['setLevel', 'level'], ['setCoach', 'coach'], ['setSpeed', 'speed']]) $(id).onchange = e => { S.set[k] = k === 'coach' ? e.target.value : +e.target.value; save(); newLabel(); };
const newLabel = () => { const n = S.set.players, other = S.play && S.play.totals.length !== n; $('newGame').textContent = other ? `Start a new game with ${n} players` : 'Start a new game'; $('newGame').className = other ? 'main' : ''; };
$('newGame').onclick = () => { ask = null; newGame(); newLabel(); $('more').open = false; scrollTo(0, 0); };
const start = d => { load(d); for (const [id, k] of [['setPlayers', 'players'], ['setLevel', 'level'], ['setCoach', 'coach'], ['setSpeed', 'speed']]) $(id).value = S.set[k]; newLabel(); const to = location.hash.slice(1); if (to) history.replaceState(null, '', location.pathname); if (to === 'learn') { S.walk = 'menu'; S.tip = { rule: 0, id: LESSONS[0].id, step: 0, pick: null }; go('tips'); } else { if (S.walk === true) S.walk = 'menu'; go(['play', 'practice', 'tips'].includes(to) ? to : S.tab); } };
self.claude?.hot?.snapshot?.(() => S); if (self.claude?.hot?.ready) self.claude.hot.ready(start); else start(self.claude?.hot?.data);
}
