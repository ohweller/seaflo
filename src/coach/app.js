// app.js - the page: playing a turn, judging it with the Coach, practice questions and drawing.
{
// keep saves made under the old name
try { for (const k of ['coach-1']) if (localStorage['lowbehold-' + k] === undefined && localStorage['sky' + 'jo-' + k] !== undefined) localStorage['lowbehold-' + k] = localStorage['sky' + 'jo-' + k]; } catch {}
const $ = id => document.getElementById(id), NAMES = ['You', 'Robin', 'Sam', 'Kit', 'Jo'], KEY = 'lowbehold-coach-1';
const num = v => String(v).replace('-', '\u2212'), an = v => (v === 8 || v === 11 ? 'an ' : 'a ') + num(v), round = x => Math.max(0, Math.round(x));
const place = i => (i % ROWS + 1) + 'ABCDEF'[Math.floor(i / ROWS)], points = n => n === 1 ? '1 point' : n + ' points';
const STOP = 2; // the coach speaks up from this many points

// ---- colours: low cards cool, high cards warm ----
const ANCHOR = [[-2, 24, 51, 127], [-1, 51, 80, 168], [0, 79, 124, 203], [2, 147, 184, 224], [4, 211, 226, 234], [5, 241, 234, 214], [7, 243, 207, 148], [9, 234, 154, 85], [11, 210, 87, 47], [12, 176, 58, 36]];
const COLOR = {}; for (let v = -2; v <= 12; v++) { const b = ANCHOR.findIndex(a => a[0] >= v), B = ANCHOR[b], A = B[0] === v ? B : ANCHOR[b - 1], t = A === B ? 0 : (v - A[0]) / (B[0] - A[0]), c = [1, 2, 3].map(k => Math.round(A[k] + (B[k] - A[k]) * t)); COLOR[v] = `background:rgb(${c});color:${v < 1 || v > 11 ? '#fff' : '#1b1d22'}`; }
const face = v => v === undefined || v === null ? '<span class="c none"></span>' : v === HIDDEN ? '<span class="c dots"></span>' : `<span class="c" style="${COLOR[v]}">${num(v)}</span>`;
const mini = see => `<div class="mini" aria-hidden="true">${see.map(v => v === EMPTY ? '<i class="e"></i>' : v === HIDDEN ? '<i></i>' : `<i style="${COLOR[v]}">${num(v)}</i>`).join('')}</div>`;

// ---- state ----
const fresh = () => ({ tab: 'play', set: { players: 3, level: 2.5, coach: 'stop', speed: 1300 }, play: null, quiz: null, kind: 'mixed', tally: {}, tip: { id: 'low', step: 0, pick: null }, learned: [], back: '' });
let S = fresh(), timer = 0, lowered = false, held = null, ask = null; // ask: a move waiting for "do it anyway"
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const load = d => { try { const x = d && d.set ? d : JSON.parse(localStorage.getItem(KEY)); if (x && x.set) S = { ...fresh(), ...x }; } catch {} };
const cur = () => S.tab === 'practice' ? S.quiz : S.play; // both have g, phase, hand, from, note

// ---- words ----
const spot = (see, i) => see[i] === HIDDEN ? `the hidden card at ${place(i)}` : `the ${num(see[i])} at ${place(i)}`;
function why(c, see, i, v) { // what putting v on slot i does
  if (Coach.completes(see, i, v)) return v < 0 ? `finishes three ${num(v)}s, which throws away good points` : v ? `finishes three ${num(v)}s` : 'finishes three 0s, which gains nothing by itself';
  const out = [], pal = Coach.partners(see, i, v), lost = Coach.partners(see, i, see[i]);
  if (pal.length && !c.last) out.push(pal.some(e => e.touching) ? `makes a pair of ${num(v)}s` : `sets up ${num(v)} _ ${num(v)}`);
  if (see[i] === HIDDEN) out.push('turns over a hidden card'); else if (see[i] > v) out.push(`gets rid of ${an(see[i])}`); else if (see[i] < v) out.push(`adds ${points(v - see[i])}`);
  if (lost.length && !c.last) out.push(`breaks up your ${num(see[i])}s`);
  return out.join(' and ');
}
function secondStep(c, i, v) { // the best follow-up after a first swap on a face-up card
  const g = cur().g, b = g.boards[g.turn], out = b.see[i], q = [...b.see]; q[i] = v; let from = i, line = Rules.findSet(q);
  if (line) { const o = [false, true].map(d => Rules.slide([...q], line, d)), k = c.downFirst(o[0], o[1]) ? 1 : 0; q.splice(0, CARDS, ...o[k]); from = -1; if (Rules.findSet(q)) return ''; }
  const h = { ...g, boards: g.boards.map((x, p) => p === g.turn ? { see: q } : x) }, d = new Coach(h), s = d.second(out, from);
  return s < 0 ? ` Then discard the ${num(out)}.` : ` Then move the ${num(out)} to ${spot(q, s)}: it ${why(d, q, s, out)}.`;
}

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
  for (const o of list) if (o.risky) o.saved = Math.min(o.saved, 0) - 8;
  list.sort((a, b) => b.saved - a.saved); for (const o of list) if (o.pass) o.text = c.leaves[x.hand] ? `The next player can finish a set with ${an(x.hand)}.` : o === list[0] ? 'It would not improve any other spot.' : `You lose the chance to use the ${num(x.hand)}.`;
  list.coach = c; return list;
}
function explain(o, c) {
  if (o.risky) return `It turns over your last hidden card and ends the round. You aren't safely ahead, so you'd probably score double.`;
  if (o.text !== undefined) return o.text; const x = cur(), see = c.see, w = why(c, see, o.slot, x.hand);
  return `It ${w || 'changes nothing'}.` + (x.phase === 'place' && see[o.slot] !== HIDDEN && see[o.slot] !== x.hand ? secondStep(c, o.slot, x.hand) : '');
}

// ---- judging ----
function judge(key, go) {
  const list = choices(), mine = list.find(o => o.key === key); if (!mine) return; const best = list[0], loss = Math.max(0, best.saved - mine.saved), x = cur();
  x.tip = null; const kind = x.phase, t = S.tally[kind] || (S.tally[kind] = { n: 0, good: 0, lost: 0 }), result = { mine, best, loss, c: list.coach, kind };
  if (S.tab === 'practice') return answered(result);
  const count = () => { t.n++; t.lost += loss; if (loss < 1) t.good++; x.lost += loss; x.moves++; if (loss > (x.worst?.loss || 1)) x.worst = { loss, text: `You chose: ${mine.title}. Better: ${best.title}.` }; };
  if (S.set.coach === 'stop' && loss >= STOP) { ask = { ...result, go: () => { count(); go(); } }; ask.html = verdict(result, `That gives up about ${points(round(loss))}`); return draw(); }
  count(); x.note = S.set.coach === 'off' ? '' : loss >= STOP ? verdict(result, `That gave up about ${points(round(loss))}`) : loss >= 1 ? `<h2>Close call</h2><p>${best.title} was slightly better, by about a point.</p>` : list.length > 1 && list[1].saved < best.saved - STOP ? `<h2>Good move</h2><p>${explain(best, list.coach)}</p>` : '';
  x.tone = loss >= STOP ? 'bad' : loss < 1 ? 'good' : ''; go();
}
const verdict = (r, head) => `<h2>${head}</h2><ul><li><b>You</b><span>${r.mine.title}. ${explain(r.mine, r.c)}</span></li><li><b>Better</b><span>${r.best.title}. ${explain(r.best, r.c)}</span></li></ul>`;

// ---- playing a turn ----
function newGame() { S.play = { totals: Array(S.set.players).fill(0), names: NAMES.slice(0, S.set.players), round: 0, starter: Math.floor(Math.random() * S.set.players), history: [] }; newRound(); }
function newRound() { const x = S.play; Object.assign(x, { g: Rules.deal(x.totals.length, x.starter), round: x.round + 1, lost: 0, moves: 0, worst: null, note: '', tone: '', say: '', shown: -1, tip: null }); begin(); }
function begin() { // whose turn is it?
  const x = S.play; clearTimeout(timer); Object.assign(x, { hand: null, from: -1, taken: false });
  if (x.g.over) return endRound(); x.phase = x.g.turn ? 'wait' : 'take'; draw(); if (x.g.turn) timer = setTimeout(foeTurn, x.g.turns ? +S.set.speed : 700);
}
function foeTurn() {
  const x = S.play, g = x.g, p = g.turn, steps = []; if (S.tab !== 'play') return; playTurn(g, +S.set.level, s => steps.push(s));
  const says = [], first = steps[0]; says.push(first.do === 'take' ? `took the ${num(first.card)}` : `drew ${an(first.card)}`);
  for (const s of steps.slice(1)) if (s.do === 'put' || s.do === 'then') says.push(s.was === HIDDEN ? `covered a hidden card${s.do === 'then' ? ' with the ' + num(s.card) : ''}` : `put the ${num(s.card)} on ${an(s.was)}`); else if (s.do === 'back') says.push(`put the ${num(s.card)} back`); else if (s.do === 'set') says.push(`removed three ${num(s.card)}s`); else if (s.do === 'pass') says.push('passed');
  x.say = `${x.names[p]} ${says.join(', ')}.`; if (g.ender === p && !g.over) x.say += ` ${x.names[p]} has no hidden cards left, so this is your last turn.`; x.shown = p; begin();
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
  judge(i, () => { const second = x.phase === 'second'; x.hand = Rules.replace(x.g, i, x.hand); x.from = i; x.removed = false; x.after = second ? 'finish' : 'second'; sets(); });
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
  const x = S.play, g = x.g; x.phase = 'over'; x.totals = x.totals.map((t, p) => t + g.score[p]); if (g.ender >= 0) x.starter = g.ender; x.finished = Math.max(...x.totals) >= 100; draw();
}

// ---- practice ----
const KINDS = { mixed: 'Mixed', close: 'Close calls', take: 'Take or draw', place: 'First swap', second: 'Second swap', end: 'Near the end' };
function nextQuestion() {
  const kind = S.kind; let q = null;
  for (let tries = 0; tries < 600 && !q; tries++) {
    const g = Rules.deal(3, 0), stop = 3 + Math.floor(Math.random() * 55); while (!g.over && g.turns < stop) playTurn(g, 1.5); if (g.over) continue;
    const hid = Rules.hidden(g.boards[g.turn]); if (!hid || (kind === 'end') !== (hid <= 2 || g.ender >= 0) && (kind === 'end' || Math.random() < .7)) continue;
    const k = g.turn, r = a => [...a.slice(k), ...a.slice(0, k)]; g.boards = r(g.boards); g.turn = 0; if (g.ender >= 0) g.ender = (g.ender - k + 3) % 3; // you sit first
    const phase = KINDS[kind] && ['take', 'place', 'second'].includes(kind) ? kind : ['take', 'place', 'second', 'second'][Math.floor(Math.random() * 4)], x = { g, phase, hand: null, from: -1, taken: false, done: false, note: '' };
    if (phase !== 'take') { x.hand = Rules.draw(g); if (phase === 'second') { const s = new Coach(g).place(x.hand); if (s < 0) continue; x.first = x.hand; x.hand = Rules.replace(g, s, x.hand); x.from = s; if (Rules.findSet(g.boards[0].see)) continue; } }
    const was = S.quiz; S.quiz = x; const l = choices(); S.quiz = was; const best = l[0], sort = o => typeof o.key === 'string' ? o.key : o.key === x.from ? 'back' : g.boards[0].see[o.key] === HIDDEN ? 'hidden' + Coach.partners(g.boards[0].see, o.key, x.hand).length : 's' + o.key;
    const other = l.find(o => !o.risky && sort(o) !== sort(best)); if (!other) continue; const gap = best.saved - other.saved;
    if (kind === 'close') { if (gap < .8 || gap > 3) continue; x.pair = Math.random() < .5 ? [best.key, other.key] : [other.key, best.key]; }
    else if (gap < 1.2 || (phase === 'place' && best.saved > 13 && sort(best) === 'hidden0' && Math.random() < .85)) continue;
    q = x;
  }
  S.quiz = q; ask = null; draw();
}
function answered(r) {
  const x = S.quiz, t = S.tally.quiz || (S.tally.quiz = { n: 0, good: 0, lost: 0, streak: 0, top: 0 }), ok = r.loss < 1; if (x.pair && !x.pair.includes(r.mine.key)) return;
  t.n++; t.lost += r.loss; t.good += ok; t.streak = ok ? t.streak + 1 : 0; t.top = Math.max(t.top, t.streak); x.done = true; x.judged = { tip: tipFor(r.best, r.mine, r.c, r.kind, x) }; x.pick = r.mine.key; x.best = r.best.key; x.tone = ok ? 'good' : 'bad';
  const other = x.pair && r.mine.key === r.best.key ? choices().find(o => o.key === x.pair.find(k => k !== r.best.key)) : null, pts = o => o.saved > .5 ? `saves ${round(o.saved)}` : 'saves 0';
  x.note = ok ? `<h2>${other ? 'Right' : 'Good move'}</h2><ul><li><b>${other ? pts(r.mine) : 'Yours'}</b><span>${r.mine.title}. ${explain(r.mine, r.c)}</span></li>${other ? `<li><b>${pts(other)}</b><span>${other.title}. ${explain(other, r.c)}</span></li>` : ''}</ul>` : verdict(r, `That gives up about ${points(Math.max(1, round(r.loss)))}`);
  draw();
}

// ---- drawing ----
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
  save(); const tab = S.tab, x = cur(), help = tab === 'help' || tab === 'tips'; for (const [id, t] of [['tabPlay', 'play'], ['tabPractice', 'practice'], ['tabTips', 'tips'], ['tabHelp', 'help']]) $(id).setAttribute('aria-current', t === tab);
  for (const id of ['score', 'foes', 'prompt', 'table', 'mine', 'say']) $(id).hidden = help || (tab === 'practice' && !x && id !== 'say'); $('help').hidden = tab !== 'help'; $('tips').hidden = tab !== 'tips'; if (tab === 'tips') drawTips(); $('kinds').hidden = tab !== 'practice'; $('more').hidden = tab !== 'play'; if (help) return;
  $('kinds').innerHTML = Object.entries(KINDS).map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === S.kind}">${n}</button>`).join('');
  if (!x) { $('say').innerHTML = '<h2>No position found</h2><button class="main" data-do="next">Try again</button>'; return; }
  const g = x.g, me = g.boards[0], mine = g.turn === 0 && !g.over, play = tab === 'play', q = S.tally.quiz || { n: 0, good: 0, streak: 0, top: 0, lost: 0 };
  $('score').innerHTML = play ? `<span>Round ${x.round}</span><span>Your total <b>${num(x.totals[0])}</b></span>` : `<span><b>${q.good}</b> of ${q.n} right</span><span>Streak <b>${q.streak}</b>, best ${q.top}</span>`;
  $('foes').className = g.boards.length === 2 ? 'one' : '';
  $('foes').innerHTML = g.boards.slice(1).map((b, k) => { const p = k + 1; return `<div class="foe${play && !g.over && (g.turn === p || x.shown === p && x.phase === 'take') ? ' on' : ''}"><p><b>${play ? x.names[p] : p === 1 ? 'Plays next' : 'Other'}</b><span>${play ? 'total ' + num(x.totals[p]) : num(Rules.points(b)) + ' showing'}</span></p>${mini(b.see)}</div>`; }).join('');
  const ph = x.phase, idle = ask || x.done, can = k => !idle && mine && (!x.pair || x.pair.includes(k)), top = g.pile[g.pile.length - 1], best = ask ? ask.best.key : x.done ? x.best : x.tip ?? null, throwOk = ph === 'second' || ph === 'place';
  $('table').innerHTML = pile('deck', 'Deck', face(HIDDEN), ph === 'take' && can('draw'), best === 'draw', 'Draw from the deck') + pile('discard', x.taken && ph === 'place' ? 'Put it back' : 'Discard', face(top), (ph === 'take' && can('take')) || (throwOk && can('discard')), best === 'take' || best === 'discard', ph === 'take' ? `Take the ${top} from the discard pile` : 'Discard your card') + `<div class="pile">${face(mine && x.hand !== null ? x.hand : undefined)}<span>In your hand</span></div>`;
  $('mySum').textContent = `${num(Rules.points(me))} showing, ${Rules.hidden(me)} hidden`; $('mine').className = mine && !idle ? 'on' : ''; drawBoard(x, !idle && mine && throwOk);

  const say = $('say'); say.className = ask ? 'bad' : x.note ? x.tone || '' : ''; let h = '', top1 = '', top2 = '';
  if (ask) h = ask.html + `<div class="row"><button class="main" data-do="change">Change my move</button><button data-do="anyway">Do it anyway</button></div><button data-do="tip">See an example of this</button>`;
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
  if (ask) { top1 = 'Are you sure?'; top2 = 'The better move is outlined in green, yours in red.'; } else if (ph === 'over') { top1 = 'Round over'; top2 = 'The scores are below.'; } else if (ph === 'slide') { top1 = 'You made a set'; top2 = 'Pick how the rest slide, below.'; }
  $('prompt').innerHTML = `<h2>${top1}</h2><p class="soft">${top2}</p>`; say.hidden = !h; say.className = ph === 'slide' || ph === 'over' ? '' : say.className;
  say.innerHTML = h; const low = !!(ask || x.done || ph === 'slide' || ph === 'over'); if (low !== lowered) { lowered = low; (low ? say : $('prompt')).scrollIntoView({ block: low && innerWidth < 900 ? 'end' : 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
}
function hint() { const x = S.play, l = choices(), b = l[0]; x.tip = b.key; x.note = `<h2>${b.title}</h2><p>${explain(b, l.coach)}</p>`; x.tone = 'good'; draw(); }

// ---- tips ----
function tipFor(best, mine, c, kind, x) { // the lesson that fits this decision
  const see = c.see, i = best.slot, v = kind === 'take' ? c.top : x.hand, sets = o => o && typeof o.key === 'number' && Coach.completes(see, o.key, v);
  if (mine?.risky) return 'out'; if (sets(mine) && v < 0) return 'neg'; if (kind === 'take') return best.key === 'draw' ? 'low' : c.last ? 'final' : Coach.completes(see, i, v) ? 'set' : 'pair';
  if (kind === 'place') { if (best.key === 'discard') return 'pass'; if (sets(best)) return 'set'; if (c.last) return 'final'; if (see[i] !== HIDDEN) return 'free'; return Coach.partners(see, i, v).length ? 'pair' : c.hiddenN > 6 ? 'cover' : 'uncover'; }
  return best.key === x.from ? 'back' : sets(best) ? 'free' : c.last ? 'final' : best.key !== 'discard' && see[i] === HIDDEN ? 'cover' : 'uncover';
}
function openTip() { const x = cur(), r = ask || x.judged; let id; if (r) id = r.tip || tipFor(r.best, r.mine, r.c, r.kind, x); else { const l = choices(); id = tipFor(l[0], null, l.coach, x.phase, x); } S.back = S.tab; held = ask; S.tip = { id, step: 0, pick: null }; go('tips'); $('lesson').scrollIntoView({ block: 'start' }); }
const nice = s => ({ take: 'Take it', draw: 'Draw', discard: 'Discard it', go: 'Go out', wait: 'Wait' })[s] || s;
function drawTips() {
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
  if (b.dataset.pick) { t.pick = b.dataset.pick; if (t.step === l.steps.length - 1 && !S.learned.includes(l.id)) S.learned.push(l.id); draw(); return $('lesson').scrollIntoView({ block: innerWidth < 900 ? 'end' : 'nearest' }); }
  const k = b.dataset.tip; if (k === 'back') return go(S.back); if (k === 'next') return t.step + 1 < l.steps.length ? setTip(l.id, t.step + 1) : setTip(LESSONS[(n + 1) % LESSONS.length].id); if (k) setTip(k);
};

// ---- events ----
const go = t => { ask = null; if (t === S.back) { ask = held; } if (t !== 'tips' && t !== 'help') { S.back = ''; held = null; } S.tab = t; lowered = false; clearTimeout(timer); if (t === 'play') { if (!S.play) return newGame(); if (S.play.phase === 'wait') { if (S.play.g.turn) return begin(); return sets(); } } if (t === 'practice' && !S.quiz) return nextQuestion(); draw(); };
$('tabPlay').onclick = () => go('play'); $('tabPractice').onclick = () => go('practice'); $('tabHelp').onclick = () => go('help'); $('tabTips').onclick = () => go('tips');
$('kinds').onclick = e => { const k = e.target.dataset.kind; if (k) { S.kind = k; nextQuestion(); } };
$('table').onclick = e => { const b = e.target.closest('button'); if (b?.id === 'deck') tapDeck(); if (b?.id === 'discard') tapDiscard(); };
$('board').onclick = e => { const b = e.target.closest('button'); if (b) tapSlot(+b.dataset.i); };
$('say').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.slide) return slide(+b.dataset.slide);
  ({ change: () => { ask = null; draw(); }, anyway: () => { const a = ask; ask = null; S.play.note = ''; a.go(); }, next: nextQuestion, round: newRound, new: newGame, hint, tip: openTip })[b.dataset.do]?.();
};
for (const [id, k] of [['setPlayers', 'players'], ['setLevel', 'level'], ['setCoach', 'coach'], ['setSpeed', 'speed']]) $(id).onchange = e => { S.set[k] = k === 'coach' ? e.target.value : +e.target.value; save(); };
$('newGame').onclick = () => { ask = null; newGame(); $('more').open = false; scrollTo(0, 0); };
const start = d => { load(d); for (const [id, k] of [['setPlayers', 'players'], ['setLevel', 'level'], ['setCoach', 'coach'], ['setSpeed', 'speed']]) $(id).value = S.set[k]; go(S.tab); };
self.claude?.hot?.snapshot?.(() => S); if (self.claude?.hot?.ready) self.claude.hot.ready(start); else start(self.claude?.hot?.data);
}
