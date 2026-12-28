// play.js - the table: turns, bots, card movement and scores. The rules live in engine.js.
{
// keep saves made under the old name
try { for (const k of ['table-1', 'me', 'name']) if (localStorage['lowbehold-' + k] === undefined && localStorage['sky' + 'jo-' + k] !== undefined) localStorage['lowbehold-' + k] = localStorage['sky' + 'jo-' + k]; } catch {}
const $ = id => document.getElementById(id), KEY = 'lowbehold-table-1', NAMES = ['You', 'Robin', 'Sam', 'Kit', 'Jo', 'Max', 'Ada', 'Leo'], WORD = { 3: 'Three', 4: 'Four' };
const loose = { ...BEST, outPoints: 25, outLead: 2 };
const LEVELS = { // noise = how far, in points, a bot misjudges each option
  beginner: { name: 'Beginner', noise: 7, w: loose, note: 'Beginners guess a lot. Good for learning the rules.' },
  easy: { name: 'Easy', noise: 4, w: loose, note: 'Easy bots misjudge a lot of moves. A good place to start.' },
  medium: { name: 'Medium', noise: 2.5, w: loose, note: 'Medium bots are solid but still slip up now and then.' },
  hard: { name: 'Hard', noise: 1.2, w: BEST, note: 'Hard bots only get close calls wrong.' },
  expert: { name: 'Expert', noise: 0, w: BEST, note: 'Experts play the best strategy I found, every move.' },
  max: { name: 'Max', noise: 0, w: { ...BEST, count: true }, note: 'Max plays like Expert and also counts every card. It never sees hidden cards.' },
};
const ANCHOR = [[-2, 24, 51, 127], [-1, 51, 80, 168], [0, 79, 124, 203], [2, 147, 184, 224], [4, 211, 226, 234], [5, 241, 234, 214], [7, 243, 207, 148], [9, 234, 154, 85], [11, 210, 87, 47], [12, 176, 58, 36]];
const COLOR = {}; for (let v = -2; v <= 12; v++) { const b = ANCHOR.findIndex(a => a[0] >= v), B = ANCHOR[b], A = B[0] === v ? B : ANCHOR[b - 1], t = A === B ? 0 : (v - A[0]) / (B[0] - A[0]); COLOR[v] = `background:rgb(${[1, 2, 3].map(k => Math.round(A[k] + (B[k] - A[k]) * t))});color:${v < 1 || v > 11 ? '#fff' : '#1b1d22'}`; }
const num = v => String(v).replace('-', '\u2212'), an = v => (v === 8 || v === 11 ? 'an ' : 'a ') + num(v), pts = n => num(n) + (n === 1 ? ' point' : ' points');
const face = (v, cls = '') => v === null || v === undefined ? '<span class="c none"></span>' : v === HIDDEN ? '<span class="c back"></span>' : `<span class="c up ${cls}" style="${COLOR[v]}">${num(v)}</span>`;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let S = { bots: ['easy', 'easy'], setup: { ...HOUSE }, fast: false, game: null, stats: {} }; // saved
let V = {}, run = 0, busy = false, ME = 0, queue = [], playing = false, counted = '';
const net = () => self.Net?.on ? self.Net : null, mine = p => p === ME, foe = p => $('foes').children[(p - ME + S.game.names.length) % S.game.names.length - 1], seatEl = p => mine(p) ? $('me') : foe(p);
// // V: what the table shows; run: cancels old animations
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const wait = ms => new Promise(r => setTimeout(r, S.fast ? ms * .35 : ms));

// ---- drawing ----
function board(el, see, ids, click, set) {
  const have = new Map([...el.children].map(e => [e.dataset.id, e]));
  see.forEach((v, i) => {
    if (v === EMPTY) return; const id = String(ids[i]); let e = have.get(id), slot = el.querySelector(`[data-i="${i}"]`);
    if (!e && slot && have.has(slot.dataset.id) && !ids.includes(+slot.dataset.id)) { e = slot; have.delete(slot.dataset.id); e.dataset.id = id; } // new card in the same place
    have.delete(id); if (!e) { e = document.createElement(click === null ? 'div' : 'button'); e.dataset.id = id; el.append(e); }
    if (e.dataset.v !== String(v)) { e.innerHTML = face(v, e.dataset.v === undefined ? '' : 'flip'); e.dataset.v = v; }
    e.dataset.i = i; e.style.transform = `translate(${Math.floor(i / ROWS) * 100}%,${i % ROWS * 100}%)`; e.className = set?.includes(i) ? 'set' : '';
    if (click !== null) { e.disabled = !click; e.setAttribute('aria-label', `Row ${i % ROWS + 1}, column ${Math.floor(i / ROWS) + 1}: ${v === HIDDEN ? 'hidden' : v}`); }
  });
  for (const e of have.values()) e.remove();
}
function show() { // V: { see[], id[], top, hand, turn, phase, msg, sub, set, who }
  const x = S.game, my = V.turn === ME && !busy, ph = V.phase; $('where').textContent = `Round ${x.round}`; for (const [k, v] of [['--r', ROWS], ['--c', COLS]]) document.documentElement.style.setProperty(k, v);
  if ($('foes').children.length !== x.names.length - 1) { $('foes').innerHTML = x.names.slice(1).map((_, k) => (ME + k + 1) % x.names.length).map(p => `<div class="seat"><p><b>${x.names[p]}</b><small>${x.levels[p] ? LEVELS[x.levels[p]].name : ''}</small></p><em></em><div class="board" role="img"></div></div>`).join(''); $('foes').dataset.n = x.names.length - 1; $('foes').style.setProperty('--n', x.names.length - 1); }
  V.see.forEach((see, p) => { const you = mine(p), el = seatEl(p), sum = see.reduce((s, v) => v < HIDDEN ? s + v : s, 0); el.classList.toggle('on', V.turn === p); board(el.querySelector('.board'), see, V.id[p], !you ? null : my && (ph === 'place' || ph === 'second'), V.who === p ? V.set : null);
    if (!you) { if (!x.levels[p]) el.querySelector('small').textContent = net()?.away?.includes(p) ? 'Away' : 'Friend'; el.querySelector('em').innerHTML = `<span>${num(sum)} showing</span> <span>${see.filter(v => v === HIDDEN).length} hidden</span> <span>total ${num(x.totals[p])}</span>`; el.querySelector('.board').setAttribute('aria-label', `${x.names[p]}: ${pts(sum)} showing, ${see.filter(v => v === HIDDEN).length} hidden`); } else $('mine').textContent = `${num(sum)} showing, ${see.filter(v => v === HIDDEN).length} hidden, total ${num(x.totals[ME])}`; });
  $('me').classList.toggle('go', my && ph !== 'take');
  const take = my && ph === 'take', drop = my && (ph === 'place' || ph === 'second'), html = [['deck', take, face(HIDDEN), 'Deck', 'Draw from the deck'], ['disc', take || drop, face(V.top), drop && V.taken && ph === 'place' ? 'Put back' : 'Discard', take ? `Take the ${V.top}` : 'Discard your card'], ['hand', false, face(V.hand), V.turn >= 0 && !mine(V.turn) ? x.names[V.turn] : 'Your card', 'Card in hand']];
  $('mid').innerHTML = html.map(([id, can, f, t, a]) => id === 'hand' ? `<div class="pile" id="hand">${f}<span>${t}</span></div>` : `<button class="pile${can ? ' can' : ''}" id="${id}" ${can ? '' : 'disabled'} aria-label="${a}">${f}<span>${t}</span></button>`).join('');
  $('msg').innerHTML = `<b>${V.msg || ''}</b><span>${V.sub || ''}</span>${V.button || ''}`; $('slides').hidden = ph !== 'slide';
}
const cell = (p, i) => seatEl(p)?.querySelector(`[data-i="${i}"] .c`), at2 = id => document.querySelector(`#${id} .c`);
async function fly(v, from, to, ms = 330) { // moves a copy of a card across the table
  if (calm || !from || !to || document.hidden) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), e = document.createElement('div'); e.id = 'fly'; e.className = 'c' + (v === HIDDEN ? ' back' : ''); if (v !== HIDDEN) { e.style.cssText = COLOR[v]; e.textContent = num(v); }
  e.style.width = a.width + 'px'; e.style.height = a.height + 'px'; e.style.fontSize = getComputedStyle(from).fontSize; e.style.transformOrigin = '0 0'; document.body.append(e);
  const m = e.animate([{ transform: `translate(${a.left}px,${a.top}px)` }, { transform: `translate(${b.left}px,${b.top}px) scale(${b.width / a.width},${b.height / a.height})` }], { duration: S.fast ? ms * .5 : ms, easing: 'cubic-bezier(.35,.05,.2,1)', fill: 'forwards' });
  await Promise.race([m.finished.catch(() => {}), wait(ms + 300)]); e.remove();
}
const sync = (more = {}) => { const g = S.game.g; Object.assign(V, { see: g.boards.map(b => [...b.see]), id: g.boards.map(b => [...b.id]), top: g.pile[g.pile.length - 1], turn: g.over ? -1 : g.turn, set: null, who: -1, button: '' }, more); show(); };

// ---- the game ----
function newGame() { net()?.leave(); ME = 0; const n = S.bots.length + 1; deal0({ names: NAMES.slice(0, n), levels: [null, ...S.bots] }); }
function deal0(who) { const n = who.names.length; S.game = { key: Math.random().toString(36).slice(2), v: 0, setup: { ...S.setup }, ...who, totals: Array(n).fill(0), round: 0, starter: Math.floor(Math.random() * n), done: false }; newRound(); }
function newRound() { const x = S.game; if (x.online && !net()?.host) return; useSetup(x.setup); x.g = Rules.deal(x.names.length, x.starter); x.round++; x.turn = null; x.scored = false; x.v++; net()?.start(x); open(); }
function open() { useSetup(S.game.setup); $('home').hidden = true; $('game').hidden = false; $('dlg').close(); $('me').querySelector('.board').innerHTML = ''; $('foes').innerHTML = ''; V = {}; queue = []; playing = busy = false; scrollTo(0, 0); begin(); }
function settle(x) { // add the round to the totals, once
  const g = x.g; if (!g.over || x.scored) return; x.scored = true; x.totals = x.totals.map((t, p) => t + g.score[p]); if (g.ender >= 0) x.starter = g.ender; x.done = !x.setup.target || Math.max(...x.totals) >= x.setup.target;
}
const snap = (step, p = ME) => { const g = S.game.g; return { ...step, see: [...g.boards[p].see], id: [...g.boards[p].id], top: g.pile[g.pile.length - 1] }; };
function tell(p, film) { const x = S.game; settle(x); x.v = (x.v || 0) + 1; save(); net()?.send({ t: 'play', p, film, x }); }
async function begin() {
  const my = ++run, x = S.game, g = x.g; save(); if (g.over) return endRound(my); const last = g.ender >= 0, p = g.turn;
  if (mine(p)) { const t = x.turn; busy = false; x.turn = t || { phase: 'take' }; if (x.turn.phase === 'sets') return sets(my); return prompt(); }
  const bot = x.levels[p]; busy = true; sync({ hand: x.turn?.hand ?? null, phase: 'wait', msg: `${x.names[p]} is playing`, sub: last ? 'Last turn' : V.sub || '' });
  if (!bot && net()?.host && net().away.includes(p)) { V.msg = `${x.names[p]} is away`; V.sub = ''; V.button = '<button data-do="cover">Play this turn for them</button>'; show(); }
  if (!bot || (x.online && !net()?.host)) return; await wait(450); if (my === run) botTurn(my);
}
const truth = () => queue.length ? queue[queue.length - 1].x : S.game; // the newest state, even if still being shown
function heard(m) { // a friend's (or the host's bot's) moves arrive here
  const x = truth(); if (!x || m.x.key !== x.key || m.x.v <= x.v) return false; queue.push(m); if (!playing) next(); return true;
}
async function next() {
  playing = true; const my = ++run; busy = true;
  while (queue.length) { const m = queue[0]; if (queue.length < 5 && m.film.length && V.see) { V.turn = m.p; V.phase = 'wait'; V.button = ''; if (!await movie(my, m.p, m.film)) return; } if (my !== run) return; queue.shift(); S.game = m.x; save(); }
  playing = false; begin();
}
function prompt() { // my move
  const t = S.game.turn, g = S.game.g, last = g.ender >= 0; save();
  const text = t.phase === 'take' ? [`Take the ${num(g.pile[g.pile.length - 1])}, or draw?`, last ? `${S.game.names[g.ender]} went out. ${g.left > g.boards.length ? 'You have two turns left.' : 'This is your last turn.'}` : V.sub || 'Tap the discard or the deck'] : t.phase === 'place' ? [`Where does the ${num(t.hand)} go?`, t.taken ? 'Tap a card to replace it' : 'Tap a card, or discard to pass'] : [`The ${num(t.hand)} came out`, 'Tap a card to place it, or discard it'];
  sync({ phase: t.phase, hand: t.hand ?? null, taken: t.taken, msg: text[0], sub: text[1] });
}
async function act(f) { if (busy) return; busy = true; show(); const my = run; await f(my); }
const deck = () => act(async my => { const g = S.game.g, v = Rules.draw(g); S.game.turn = { phase: 'place', hand: v }; tell(ME, [snap({ do: 'draw', card: v })]); await fly(HIDDEN, at2('deck'), at2('hand')); if (my === run) { busy = false; prompt(); } });
const discard = () => act(async my => {
  const x = S.game, g = x.g, t = x.turn;
  if (t.phase === 'take') { const v = g.pile.pop(), src = at2('disc'); x.turn = { phase: 'place', hand: v, taken: true }; tell(ME, [snap({ do: 'take', card: v })]); await fly(v, src, at2('hand')); if (my === run) { busy = false; prompt(); } return; }
  if (t.taken && t.phase === 'place') { g.pile.push(t.hand); x.turn = null; const v = t.hand; tell(ME, [snap({ do: 'untake', card: v })]); V.hand = null; await fly(v, at2('hand'), at2('disc')); if (my === run) begin(); return; }
  const from = at2('hand'), v = t.hand; Rules.discard(g, v, !!t.removed); const step = snap({ do: 'discard', card: v }); Rules.endTurn(g); x.turn = null; tell(ME, [step]); await fly(v, from, at2('disc')); if (my === run) { V.sub = ''; sync({ hand: null, phase: 'wait' }); begin(); }
});
const tap = i => act(async my => {
  const x = S.game, t = x.turn, v = t.hand, second = t.phase === 'second', from = at2('hand'), to = cell(ME, i), out = Rules.replace(x.g, i, v);
  x.turn = { phase: 'sets', hand: out, after: second || SETUP.swaps === 1 }; tell(ME, [snap({ do: second ? 'then' : 'put', card: v, slot: i, out })]); await fly(v, from, to, 260); if (my === run) sets(my);
});
async function sets(my) {
  const x = S.game, g = x.g, t = x.turn, b = g.boards[ME], line = Rules.findSet(b.see); busy = true; sync({ hand: t.hand, phase: 'wait', set: line, who: ME, msg: line ? `${WORD[SETUP.set]} ${num(b.see[line[0]])}s!` : V.msg, sub: '' });
  if (!line) { if (!t.after) { x.turn = { ...t, phase: 'second' }; busy = false; return prompt(); }
    await wait(150); if (my !== run) return; const v = t.hand; Rules.discard(g, v, !!t.removed); const step = snap({ do: 'discard', card: v }); Rules.endTurn(g); x.turn = null; tell(ME, [step]); await fly(v, at2('hand'), at2('disc')); if (my !== run) return; V.sub = ''; sync({ hand: null, phase: 'wait' }); return begin(); }
  const o = [false, true].map(d => Rules.slide([...b.see], line, d));
  if (o[0].join() !== o[1].join()) { V.phase = 'slide'; V.sub = 'Which way should the rest slide?'; $('slides').innerHTML = o.map((s, k) => `<button data-k="${k}"><span class="board"></span>${k ? 'Down, then left' : 'Left, then down'}</button>`).join(''); [...$('slides').children].forEach((e, k) => board(e.firstChild, o[k], o[k].map((_, i) => i), null)); show(); if (innerWidth < 900) $('slides').scrollIntoView({ block: 'nearest' }); return; }
  await wait(750); if (my === run) remove(my, false);
}
async function remove(my, down) { const x = S.game, line = Rules.findSet(x.g.boards[ME].see); if (!line) return; const v = x.g.boards[ME].see[line[0]], from = cell(ME, line[1]); Rules.removeSet(x.g, ME, line, down); x.turn.removed = true; tell(ME, [snap({ do: 'set', card: v })]); $('slides').hidden = true; await fly(v, from, at2('disc'), 280); if (my !== run) return; sync({ phase: 'wait', hand: x.turn.hand }); await wait(450); if (my === run) sets(my); }

async function botTurn(my, level) { // play it at once, then show it step by step
  const x = S.game, g = x.g, p = g.turn, L = LEVELS[level || x.levels[p]], film = []; playTurn(g, L.noise, s => film.push(snap(s, p)), L.w); x.turn = null; tell(p, film);
  if (await movie(my, p, film)) begin();
}
let said = [], sayer = -1;
async function movie(my, p, film) {
  const x = S.game; if (sayer !== p || ['take', 'draw'].includes(film[0].do)) { said = []; sayer = p; }
  for (const f of film) {
    if (f.do === 'take' || f.do === 'draw') { said.push(f.do === 'take' ? `took the ${num(f.card)}` : `drew ${an(f.card)}`); const from = at2(f.do === 'take' ? 'disc' : 'deck'); if (f.do === 'take') V.top = f.top; await fly(f.do === 'take' ? f.card : HIDDEN, from, at2('hand')); if (my !== run) return; V.hand = f.card; }
    else if (f.do === 'set') { said.push(`removed ${WORD[SETUP.set].toLowerCase()} ${num(f.card)}s`); const l = Rules.findSet(V.see[p]); V.set = null; const from = l && cell(p, l[1]); V.see[p] = f.see; V.id[p] = f.id; await fly(f.card, from, at2('disc'), 280); if (my !== run) return; V.top = f.top; }
    else if (f.do === 'pass') said.push('passed');
    else if (f.do === 'discard' || f.do === 'untake') { if (f.do === 'untake') said.push('put it back'); V.hand = null; const from = at2('hand'); await fly(f.card, from, at2('disc')); if (my !== run) return; V.top = f.top; }
    else { await fly(f.card, at2('hand'), cell(p, f.slot), 300); if (my !== run) return; V.see[p] = f.see; V.id[p] = f.id; V.hand = f.out; }
    const line = Rules.findSet(V.see[p]); V.set = line; V.who = p; V.sub = ''; V.msg = `${x.names[p]} ${said[said.length - 1] || 'is playing'}`; show(); await wait(f.do === 'discard' ? 200 : line ? 650 : 480); if (my !== run) return;
  }
  V.sub = said.length ? `${x.names[p]} ${said.join(', ')}` : ''; return true;
}
function cover() { // the host plays one turn for a friend who left
  const x = S.game, g = x.g, p = g.turn, t = x.turn; if (mine(p) || x.levels[p] || !V.button || playing) return; V.button = ''; busy = true; show();
  if (t?.hand !== undefined && t.hand !== null) { // they left mid-turn: finish it by discarding
    for (let l; (l = Rules.findSet(g.boards[p].see));) { Rules.removeSet(g, p, l, false); t.removed = true; } Rules.discard(g, t.hand, !!t.removed); const step = snap({ do: 'discard', card: t.hand }, p); Rules.endTurn(g); x.turn = null; tell(p, [step]); return begin();
  }
  botTurn(++run, 'medium');
}

async function endRound(my) {
  const x = S.game, g = x.g; busy = true; sync({ hand: null, phase: 'over', msg: 'Round over', sub: g.ender >= 0 ? `${x.names[g.ender]} went out` : '' });
  const tag = x.key + x.round; if (counted !== tag) { counted = tag; if (x.done && S.last !== tag) { S.last = tag; const k = kindOf(x), s = S.stats[k] || (S.stats[k] = { n: 0, w: 0 }); s.n++; if (x.totals[ME] === Math.min(...x.totals)) s.w++; } save(); await new Promise(r => setTimeout(r, 1500)); if (my !== run) return; }
  const guest = x.online && !net()?.host;
  const low = Math.min(...x.totals), best = Math.min(...g.score), st = S.stats[kindOf(x)] || { w: 0, n: 0 }, order = x.names.map((_, p) => p).sort((a, b) => x.totals[a] - x.totals[b]), won = (v, l) => { const w = x.names.map((n, p) => mine(p) ? 'You' : n).filter((_, p) => l[p] === v); return w.length > 1 ? w.join(' and ') + ' tied' : w[0] + ' won'; };
  dialog(`<h2 id="dlgT">${x.done ? won(low, x.totals) + ' the game' : won(best, g.score) + ' the round'}</h2>${order.map(p => `<div class="res${x.totals[p] === low ? ' top' : ''}"><b>${mine(p) ? 'You' : x.names[p]}</b><small>${g.score[p] !== g.raw[p] ? `${num(g.raw[p])} doubled: ` : ''}${g.score[p] < 0 ? '' : '+'}${num(g.score[p])}</small><b>${num(x.totals[p])}</b><i style="--w:${Math.max(0, Math.min(100, 100 * x.totals[p] / (x.setup.target || Math.max(1, ...x.totals))))}%"></i></div>`).join('')}${x.done ? `<p>You've won ${st.w} of ${st.n} ${st.n === 1 ? 'game' : 'games'} ${LEVELS[kindOf(x)] ? `against ${LEVELS[kindOf(x)].name} bots` : kindOf(x) === 'friends' ? 'with friends' : 'at mixed or custom tables'}.</p>` : ''}${guest ? `<p style="padding-top:10px"><b>Waiting for ${x.names[0]} to start the next ${x.done ? 'game' : 'round'}.</b></p>` : `<button class="main" data-do="${x.done ? 'again' : 'round'}">${x.done ? 'Play again' : 'Next round'}</button>`}<button data-do="${x.done ? 'home' : 'look'}">${x.done ? 'Change the setup' : 'Look at the boards'}</button>`);
}

// ---- menus ----
const RULES = () => `<h2 id="dlgT">How to play</h2><ol><li>Take the top discard, or draw from the deck.</li><li>Put it on any of your cards. That card comes out.</li><li>${SETUP.swaps === 1 ? 'Discard the card that came out. That ends your turn.' : 'Put the card that came out somewhere else, put it straight back, or discard it. Discarding ends your turn.'}</li></ol><ul><li>Drew something useless? Discard it to pass.</li><li>${WORD[SETUP.set]} equal cards touching in a ${{ both: 'row or column', rows: 'row', cols: 'column' }[SETUP.match]} are removed, even negatives. The rest slide left and down.</li><li>When someone has no hidden cards, everyone else gets ${SETUP.last === 1 ? 'one more turn' : 'two more turns'}.</li>${SETUP.double ? '<li>The player who went out scores double unless they are strictly lowest.</li>' : ''}<li>${SETUP.target ? `When someone reaches ${SETUP.target}, the lowest total wins.` : 'The game is one round. Lowest score wins.'}</li></ul><p>The deck has five \u22122s, ten \u22121s, fifteen 0s and ten each of 1 to 12.</p><button class="main" data-do="close">Got it</button>`;
const dialog = h => { const d = $('dlg'); d.innerHTML = h; if (!d.open) d.showModal(); d.scrollTop = 0; };
const same = (p, q) => Object.keys(HOUSE).every(k => p[k] === q[k]), kindOf = x => x.online ? 'friends' : same(x.setup, HOUSE) && x.levels.filter(Boolean).every((l, _, q) => l === q[0]) ? x.levels.find(Boolean) : 'custom';
const KNOBS = [ // the setup screen: key, label, choices
  ['rows', 'Rows', [2, 3, 4, 5, 6]], ['cols', 'Columns', [4, 5, 6, 7, 8]], ['flips', 'Cards face up at the start', [0, 1, 2, 3, 4, 5, 6]],
  ['swaps', 'Swaps per turn', [1, 2]], ['set', 'Cards in a set', [3, 4]], ['match', 'Sets count in', [['both', 'Both'], ['rows', 'Rows'], ['cols', 'Columns']]],
  ['last', 'Turns left after someone goes out', [1, 2]], ['double', 'Double score for going out and not being lowest', [[true, 'Yes'], [false, 'No']]]];
const SCHEMES = { ocean: ['Blue', '#1c63a8'], green: ['Green', '#17795a'], grape: ['Purple', '#5b3a9e'], berry: ['Pink', '#a8325e'], night: ['Dark', '#17191d'] };
const paint = () => { document.documentElement.dataset.scheme = S.scheme || 'ocean'; };
const seg = (attr, list, on) => `<div class="seg">${list.map(c => { const [k, n] = Array.isArray(c) ? c : [c, c]; return `<button ${attr} data-k="${k}" aria-pressed="${k === on}">${n}</button>`; }).join('')}</div>`;
function home() {
  run++; queue = []; playing = false; net()?.leave(); $('dlg').close(); $('game').hidden = true; $('home').hidden = false; const s = S.setup; if (s.match === 'cols' && s.rows < s.set) s.rows = s.set; if (s.match === 'rows' && s.cols < s.set) s.cols = s.set; useSetup(s);
  $('bots').innerHTML = S.bots.map((l, i) => `<div class="bot"><b>${NAMES[i + 1]}</b><select data-bot="${i}" aria-label="${NAMES[i + 1]}: level">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}"${k === l ? ' selected' : ''}>${v.name}</option>`).join('')}</select><button data-drop="${i}" aria-label="Remove ${NAMES[i + 1]}" ${S.bots.length < 2 ? 'disabled' : ''}>\u00d7</button></div>`).join('') + (S.bots.length < 7 ? '<button data-add="1">Add a bot</button>' : '');
  $('knobs').innerHTML = KNOBS.map(([k, n, list]) => `<div class="knob"><span>${n}</span>${seg(`data-knob="${k}"`, list, s[k])}</div>`).join('') + `<div class="knob"><label for="target">Score that ends the game (0 for one round)</label><input id="target" type="number" inputmode="numeric" min="0" max="9999" step="10" value="${s.target}"></div><button data-reset="1">Back to our rules</button>`;
  paint(); $('schemes').innerHTML = Object.entries(SCHEMES).map(([k, [n, c]]) => `<button data-scheme="${k}" aria-label="${n}" aria-pressed="${k === (S.scheme || 'ocean')}" style="background:${c}"></button>`).join('');
  $('sum').textContent = `${s.rows} rows, ${s.cols} columns, ${s.target ? 'to ' + s.target : 'one round'}`; const st = S.stats[kindOf({ setup: s, levels: S.bots })];
  $('levelNote').textContent = (S.bots.every(l => l === S.bots[0]) ? LEVELS[S.bots[0]].note : '') + (st ? ` You've won ${st.w} of ${st.n} at a table like this.` : ''); $('resume').hidden = !S.game || S.game.done || (S.game.online && !self.Net); $('resume').textContent = S.game?.online ? 'Rejoin your room' : 'Continue your game'; save();
}
const DO = { close: () => { $('dlg').close(); }, round: newRound, again: () => S.game.online ? deal0({ names: S.game.names, levels: S.game.levels, ids: S.game.ids, online: true }) : newGame(), cover, home, look: () => { $('dlg').close(); V.phase = 'wait'; const guest = S.game.online && !net()?.host; V.msg = guest ? 'Waiting for the next round' : '<button class="main" data-do="round">Next round</button>'; V.sub = ''; show(); }, rules: () => dialog(RULES()), speed: () => { S.fast = !S.fast; save(); $('dlg').close(); } };
$('dlg').onclick = $('msg').onclick = e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](); };
$('dlg').oncancel = e => { if (S.game?.g?.over && !$('game').hidden) e.preventDefault(); };
$('menu').onclick = () => dialog(`<h2 id="dlgT">Menu</h2><button data-do="rules">How to play</button><button data-do="speed">${S.fast ? 'Normal' : 'Fast'} bot speed</button><button data-do="home">Leave the table${S.game.online ? '' : ' (your game is kept)'}</button><button class="main" data-do="close">Back to the game</button>`);
$('home').onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return; if (d.scheme) S.scheme = d.scheme; else if (d.drop) S.bots.splice(+d.drop, 1); else if (d.add) S.bots.push(S.bots[S.bots.length - 1]);
  else if (d.knob) S.setup[d.knob] = { true: true, false: false }[d.k] ?? (isNaN(d.k) ? d.k : +d.k); else if (d.reset) S.setup = { ...HOUSE }; else return; home();
};
$('start').onclick = newGame; $('resume').onclick = () => S.game.online ? self.Net?.resume() : (ME = 0, open());
$('home').onchange = e => { const t = e.target; if (t.dataset.bot) S.bots[+t.dataset.bot] = t.value; else if (t.id === 'target') S.setup.target = Math.max(0, Math.min(9999, Math.round(+t.value) || 0)); else return; home(); }; $('rules1').onclick = DO.rules;
$('mid').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; b.id === 'deck' ? deck() : discard(); };
$('me').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) tap(+b.dataset.i); };
$('slides').onclick = e => { const b = e.target.closest('button'); if (b && !$('slides').hidden) { $('slides').hidden = true; remove(run, b.dataset.k === '1'); } };
$('fan').innerHTML = [-2, 3, 0, 7, 12].map((v, i) => `<span class="c" style="${COLOR[v]};--a:${(i - 2) * 17}deg">${num(v)}</span>`).join('');
const boot = d => { try { const x = d?.stats ? d : JSON.parse(localStorage.getItem(KEY)); if (x?.stats) { S = { ...S, ...x }; if (!Array.isArray(S.bots)) S.bots = Array(S.bots).fill(S.level || 'easy'); if (S.game && !S.game.setup) Object.assign(S.game, { setup: { ...HOUSE }, levels: Array(S.game.names.length - 1).fill(S.game.level) }); if (S.game && S.game.levels.length < S.game.names.length) S.game.levels.unshift(null); } } catch {} home(); if (d?.live && S.game && !S.game.online) open(); };
self.claude?.hot?.snapshot?.(() => ({ ...S, live: !$('game').hidden })); self.claude?.hot?.ready ? self.claude.hot.ready(boot) : boot(self.claude?.hot?.data);
self.Table = { get S() { return S; }, NAMES, LEVELS, save, heard, deal0, home, dialog, show, truth, begin: () => playing || begin(), why: () => ({ playing, busy, run, q: queue.map(m => m.x.v), v: S.game?.v, turn: S.game?.g?.turn, me: ME }), enter(x, seat) { S.game = x; ME = seat; open(); }, sit(seat) { ME = seat; } }; // for net.js
}
