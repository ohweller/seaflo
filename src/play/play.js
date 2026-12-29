// play.js - the table: turns, bots, card movement and scores. The rules live in engine.js.
{
// keep saves made under the old name
try { for (const k of ['table-1', 'me', 'name']) if (localStorage['lowbehold-' + k] === undefined && localStorage['sky' + 'jo-' + k] !== undefined) localStorage['lowbehold-' + k] = localStorage['sky' + 'jo-' + k]; } catch {}
// ---- small ocean touches: icons, bubbles and a cheer ----
const ICON = { // drawn for SeaFlo, 24 x 24
  depth: '<circle cx="11" cy="14" r="7"/><path d="M14.5 7.8l2-2.3c1-1.1 2.4-.9 3.3.2"/><path d="M20.8 2.6v.1M22.6 6.4h.1M17.4 2.8h.1"/><path d="M7.6 13.4a3.6 3.6 0 0 1 2.6-2.9"/>',
  puffer: '<circle cx="11" cy="12.5" r="6"/><path d="M17 12.5l4-3v6z"/><path d="M11 3.4v1.8M11 19.8v1.8M4.6 6.1l1.3 1.3M4.6 18.9l1.3-1.3M2 12.5h1.8M17.2 6.3l-1 1"/><path d="M8.4 11v.1M7.4 14.6c.7.5 1.6.5 2.2 0"/>',
  crab: '<path d="M5.5 15.5c0-3 2.8-5 6.5-5s6.5 2 6.5 5-2.8 4.5-6.5 4.5-6.5-1.500-6.500-4.500z"/><path d="M10 10.600V8.500M14 10.600V8.500M6.500 11.800L4.300 9.600M17.500 11.800l2.200-2.200"/><path d="M4.300 9.600C2 8.800 2 5.400 4.400 4.400c-.2 1.300.4 2 1.700 2 .2 1.500-.5 2.700-1.800 3.200zM19.700 9.600c2.300-.8 2.300-4.200-.1-5.200.2 1.300-.4 2-1.700 2-.2 1.500.5 2.700 1.800 3.200z"/>',
  whirl: '<path d="M12.500 12.300c.8-.9 2.300-.2 2.100 1.200-.3 2-3 2.600-4.600 1.200-2-1.900-1.200-5.300 1.600-6.300 3.600-1.200 7.200 1.500 7.100 5.300-.2 4.700-5.400 7.400-9.900 5.700C3.700 17.500 2.300 11.300 5.300 7.100c1.900-2.700 5-4 8.200-3.800"/>',
  catch: '<path d="M3.500 12c3-5 9.500-6 14-1.200l3.500-3v8.400l-3.500-3C13 18 6.500 17 3.500 12z"/><path d="M8 11v.1M12 9c1 2 1 4 0 6"/>',
  dive: '<path d="M12 3v10.500M8 10l4 4 4-4"/><path d="M3 19c1.500-1.400 3-1.400 4.500 0s3 1.400 4.500 0 3-1.400 4.500 0 3 1.400 4.500 0"/>',
  ring: '<circle cx="12" cy="12" r="8.800"/><circle cx="12" cy="12" r="3.700"/><path d="M5.900 5.700l3.500 3.600M18.100 5.700l-3.500 3.600M5.900 18.300l3.500-3.600M18.100 18.300l-3.500-3.600"/>' };
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const CROWN = '<svg class="crown" viewBox="0 0 24 20" aria-label="First place" role="img"><path d="M2 5l5.500 4.500L12 2l4.500 7.500L22 5l-2.200 12H4.200z"/></svg>';
function pop(el, n = 7) { // a set disappears: a few bubbles where it was
  if (still || !el || S.fast || document.hidden) return; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, box = document.createElement('div'); box.className = 'pop'; box.style.transform = `translate(${x}px,${y}px)`; document.body.append(box);
  for (let i = 0; i < n; i++) { const b = document.createElement('i'), q = 6.283 * i / n + Math.random(), d = r.width * (.6 + Math.random() * .7); box.append(b); b.animate([{ transform: 'scale(.3)', opacity: .9 }, { transform: `translate(${Math.cos(q) * d}px,${Math.sin(q) * d - r.height * .5}px) scale(${.6 + Math.random() * .7})`, opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }); }
  setTimeout(() => box.remove(), 700);
}
function cheer(n) { // you won: bubbles rise past the result
  if (still) return; const d = $('dlg'), box = document.createElement('div'); box.className = 'cheer'; d.prepend(box); const H = d.clientHeight;
  for (let i = 0; i < n; i++) { const b = document.createElement('i'), s = .5 + Math.random() * 1.1; b.style.left = 3 + 92 * (i + Math.random()) / n + '%'; if (i % 3 === 0) b.className = 'gold'; box.append(b); b.animate([{ transform: `translateY(${H + 20}px) scale(${s})`, opacity: .85 }, { transform: `translateY(${H * .25}px) scale(${s})`, opacity: .7, offset: .75 }, { transform: `translateY(-20px) scale(${s})`, opacity: 0 }], { duration: 1500 + Math.random() * 1300, delay: Math.random() * 600, easing: 'ease-out', fill: 'both' }); }
  setTimeout(() => box.remove(), 3600);
}
const boomed = () => { if (!still) $('game').animate([0, -7, 6, -4, 3, -1, 0].map(x => ({ transform: `translate(${x}px,${x / 2}px)` })), { duration: 420, easing: 'ease-out' }); };
const COACH = 'coach.html';
const $ = id => document.getElementById(id), KEY = 'lowbehold-table-1', NAMES = ['You', 'Robin', 'Sam', 'Kit', 'Jo', 'Max', 'Ada', 'Leo'], WORD = { 3: 'Three', 4: 'Four' };
const loose = { ...BEST, outPoints: 25, outLead: 2 };
const LEVELS = { // noise = how far, in points, a bot misjudges each option
  beginner: { name: 'Beginner', noise: 7, w: loose, note: 'Beginners guess a lot. Good for learning the rules.' },
  easy: { name: 'Easy', noise: 4, w: loose, note: 'Easy bots misjudge a lot of moves. A good place to start.' },
  medium: { name: 'Medium', noise: 2.5, w: loose, note: 'Medium bots are solid but still slip up now and then.' },
  hard: { name: 'Hard', noise: 1.2, w: BEST, note: 'Hard bots only get close calls wrong.' },
  expert: { name: 'Expert', noise: 0, w: BEST, note: 'Experts play the best strategy I found, every move.' },
  max: { name: 'Max', noise: 0, w: { ...BEST, count: true }, note: 'Max plays like Expert and also counts every card. It never sees hidden cards.' },
  master: { name: 'Master', noise: 0, w: { ...BEST, count: true, deep: true }, note: 'Very tough. It learned by playing itself millions of times, and it never sees hidden cards. With fun twists or another board size it plays like Max.' },
  grand: { name: 'Grandmaster', noise: 0, w: { ...BEST, count: true, deep: true, ahead: true }, note: 'The toughest, most of all one-on-one. It plays like Master, then tries out hundreds of possible endings late in the round. It never sees hidden cards. With fun twists or another board size it plays like Max.' },
};
let COLOR = cardColors();
const num = v => String(v).replace('-', '\u2212'), an = v => (v === 8 || v === 11 ? 'an ' : 'a ') + num(v), pts = n => num(n) + (n === 1 ? ' point' : ' points');
const face = (v, cls = '') => FREE.includes(v) ? `<span class="c up free ${cls}" style="${COLOR[v]}">${num(v)}</span>` : v === null || v === undefined ? '<span class="c none"></span>' : v === HIDDEN ? '<span class="c back"></span>' : `<span class="c up ${cls}" style="${COLOR[v]}">${num(v)}</span>`;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let S = { bots: ['easy', 'easy'], setup: { ...HOUSE }, fast: false, game: null, stats: {} }; // saved
let picks = []; // starting cards I have just turned over
let V = {}, run = 0, busy = false, ME = 0, queue = [], playing = false, counted = '';
const net = () => self.Net?.on ? self.Net : null, mine = p => p === ME, foe = p => $('foes').children[(p - ME + S.game.names.length) % S.game.names.length - 1], seatEl = p => mine(p) ? $('me') : foe(p);
// // V: what the table shows; run: cancels old animations
const roomCode = () => S.game?.online && S.room?.code ? `<p class="code">Room code <b>${S.room.code}</b></p>` : '';
const save = () => { if (S.live && S.game?.online && S.room?.code && !S.room.lobby) keep(); if (S.game && !S.game.online && !S.game.pass && !S.game.daily) { S.solo = S.game; if (S.live) S.soloAt = Date.now(); } try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const DAY = 3 * 864e5; // how long a room stays on the home screen: three days
const ago = t => { const m = Math.round((Date.now() - t) / 6e4), h = Math.round(m / 60), d = Math.round(h / 24); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : h < 24 ? h === 1 ? 'an hour ago' : `${h} hours ago` : d === 1 ? 'yesterday' : `${d} days ago`; };
function keep() { // every player's device remembers its rooms
  const all = S.rooms ||= {}; all[S.room.code] = { x: S.game, at: Date.now() }; for (const [c] of Object.entries(all).sort((p, q) => q[1].at - p[1].at).filter(([, r], i) => i > 5 || Date.now() - r.at > DAY)) delete all[c];
}
const hurry = () => S.fast || queue.length > 1; // several moves waiting: catch up
let pace = 1; // how long shown moves take: shorter with many players, shorter still when I am next
const setPace = (x, p) => { pace = mine(p) ? 1 : x.g.turn === ME && !x.g.over ? .55 : x.names.length > 6 ? .62 : x.names.length > 4 ? .75 : 1; };
const wait = ms => new Promise(r => setTimeout(r, hurry() ? ms * .3 : ms * pace));

// ---- drawing ----
const fill = (el, html) => { if (el.drawn !== html || (html && !el.firstChild)) { el.drawn = html; el.innerHTML = html; } }; // redraw only what changed
function board(el, see, ids, click, set) {
  const have = new Map([...el.children].map(e => [e.dataset.id, e]));
  see.forEach((v, i) => {
    if (v === EMPTY) return; const id = String(ids[i]); let e = have.get(id), slot = el.querySelector(`[data-i="${i}"]`);
    if (!e && slot && have.has(slot.dataset.id) && !ids.includes(+slot.dataset.id)) { e = slot; have.delete(slot.dataset.id); e.dataset.id = id; } // new card in the same place
    have.delete(id); if (!e) { e = document.createElement(click === null ? 'div' : 'button'); e.dataset.id = id; el.append(e); }
    if (e.dataset.v !== String(v)) { e.innerHTML = face(v, e.dataset.v === undefined ? '' : 'flip'); e.dataset.v = v; }
    if (e.dataset.i !== String(i)) { e.dataset.i = i; e.style.transform = `translate(${Math.floor(i / ROWS) * 100}%,${i % ROWS * 100}%)`; } const cls = set?.includes(i) ? 'set' : ''; if (e.className !== cls) e.className = cls;
    if (click !== null) { const off = !(typeof click === 'function' ? click(i) : click); if (e.disabled !== off) e.disabled = off; const said = i + ',' + v; if (e.said !== said) { e.said = said; e.setAttribute('aria-label', `Row ${i % ROWS + 1}, column ${Math.floor(i / ROWS) + 1}: ${v === HIDDEN ? 'hidden' : v}`); } }
  });
  for (const e of have.values()) e.remove();
}
function ranks() { // the slide-out leaderboard
  const x = S.game, order = x.names.map((_, p) => p).sort((p, q) => x.totals[p] - x.totals[q]), top = x.setup.target || Math.max(1, ...x.totals), past = x.past || [];
  $('lb').innerHTML = `<div class="top"><h2 id="lbT">Leaderboard</h2><button data-lb="close" aria-label="Close">\u00d7</button></div><p>Lowest wins. ${x.setup.target ? `Ends when someone reaches ${x.setup.target}.` : 'One round.'}</p>${roomCode()}${order.map(p => `<div class="res${x.totals[p] === x.totals[order[0]] ? ' top1' : ''}"><b>${1 + x.totals.filter(t => t < x.totals[p]).length}. ${mine(p) ? 'You' : x.names[p]}${x.totals[p] === x.totals[order[0]] && x.totals[order[order.length - 1]] > x.totals[order[0]] ? CROWN : ''}</b><small>${past.length ? 'last round ' + num(past[past.length - 1][p]) : ''}</small><b>${num(x.totals[p])}</b><i style="--w:${Math.max(0, Math.min(100, 100 * x.totals[p] / top))}%"></i></div>`).join('')}`;
}
function show() { // V: { see[], id[], top, hand, turn, phase, msg, sub, set, who }
  const x = S.game, my = V.turn === ME && !busy, ph = V.phase; fill($('where'), `${x.daily ? 'Daily deal' : 'Round ' + x.round}${FREE.length ? ` <small>${FREE.map(v => v + 's').join(', ').replace(/, ([^,]*)$/, ' and $1')} are worth 0</small>` : ''}`); for (const [k, v] of [['--r', ROWS], ['--c', COLS]]) { const r = document.documentElement.style; if (r.getPropertyValue(k) !== String(v)) r.setProperty(k, v); }
  if ($('foes').children.length !== x.names.length - 1) { $('foes').innerHTML = x.names.slice(1).map((_, k) => (ME + k + 1) % x.names.length).map(p => `<div class="seat"><p><b>${x.names[p]}</b><small>${x.levels[p] ? LEVELS[x.levels[p]].name : ''}</small></p><em></em><div class="board" role="img"></div></div>`).join(''); $('foes').dataset.n = x.names.length - 1; $('foes').style.setProperty('--n', x.names.length - 1); }
  V.see.forEach((see, p) => { const you = mine(p), el = seatEl(p), sum = Rules.points({ see }); el.classList.toggle('on', V.turn === p); if (V.turn === p && !you) { const f = $('foes'); if (f.scrollHeight > f.clientHeight + 4) f.scrollTop = el.offsetTop - f.offsetTop - 3; } board(el.querySelector('.board'), see, V.id[p], !you ? null : ph === 'pick' ? i => Rules.mayFlip({ see }, i, x.g.extra?.[ME]) : my && ['place', 'second', 'dive', 'crab'].includes(ph) && spotOk, V.who === p ? V.set : null);
    if (!you) { const nm = el.querySelector('b'); if (nm.textContent !== x.names[p]) nm.textContent = x.names[p]; fill(el.querySelector('small'), x.levels[p] ? LEVELS[x.levels[p]].name : net()?.away?.includes(p) ? 'Away' : net()?.slow?.includes(p) ? 'Slow connection' : 'Friend'); el.classList.toggle('away', !x.levels[p] && /^(Away|Slow)/.test(el.querySelector('small').textContent)); fill(el.querySelector('em'), `<span><b>${num(sum)}</b> showing</span> <span><b>${see.filter(v => v === HIDDEN).length}</b> hidden</span>`); el.querySelector('.board').setAttribute('aria-label', `${x.names[p]}: ${pts(sum)} showing, ${see.filter(v => v === HIDDEN).length} hidden`); } else fill($('mine'), `<b>${num(sum)}</b> showing, <b>${see.filter(v => v === HIDDEN).length}</b> hidden`); });
  $('me').classList.toggle('go', my && ph !== 'take');
  const take = my && ph === 'take', drop = my && (ph === 'second' || ph === 'place' && !x.turn?.forced), undo = drop && V.taken && ph === 'place', html = [['deck', take, face(HIDDEN), 'Deck', 'Draw from the deck'], ['disc', take || drop, undo ? UNDO : face(V.top, V.turn === ME && V.hand != null ? 'used' : ''), undo ? 'Put back' : 'Discard', take ? `Take the ${V.top}` : undo ? 'Put the card back' : 'Discard your card'], ['hand', false, face(V.hand), V.turn >= 0 && !mine(V.turn) ? x.names[V.turn] : 'Your card', 'Card in hand']];
  fill($('piles'), html.slice(0, 2).map(([id, can, f, t, a]) => `<button class="pile${can ? ' can' : ''}" id="${id}" ${can ? '' : 'disabled'} aria-label="${a}">${f}<span>${t}</span></button>`).join(''));
  fill($('hand'), html[2][2] + `<span>${html[2][3]}</span>`);
  const spot = 1 + x.totals.filter(t => t < x.totals[ME]).length, nth = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
  fill($('totals'), `<button id="lbOpen" aria-label="Open the leaderboard"><small>Scores</small><b>${num(x.totals[ME])}</b><span>${x.round > 1 || x.scored ? nth(spot) + ' of ' + x.names.length : 'Leaderboard'}</span></button><div id="lbSide"><b>Game score</b><div>${x.names.map((_, k) => (ME + k) % x.names.length).map(p => `<p${V.turn === p ? ' class="on"' : ''}><span>${mine(p) ? 'You' : x.names[p]}</span><b>${num(x.totals[p])}</b></p>`).join('')}</div>${roomCode()}</div>`); if ($('lb').open) ranks();
  const g = x.g, boom = g.count > 0 && g.ender < 0 && !g.over, laps = Math.ceil(g.count / x.names.length), last = !g.over && (g.ender >= 0 || boom), two = Math.min(g.left, g.count || Infinity) > g.boards.length; $('last').hidden = !last; $('game').classList.toggle('ending', last);
  if (boom) $('last').innerHTML = `<b>${laps < 2 ? mine(V.turn) ? 'Your last turn!' : 'Last turns!' : `${Math.min(laps, SETUP.depth)} turns left`}</b><span>${mine(g.by) ? 'You' : x.names[g.by]} set off the Depth Charge</span>`;
  else if (last) $('last').innerHTML = `<b>${two ? 'Two turns left' : mine(V.turn) ? 'Your last turn!' : 'Last turn!'}</b><span>${mine(g.ender) ? 'You' : x.names[g.ender]} went out</span>`;
  fill($('msg'), `<b>${V.msg || ''}</b><span>${V.sub || ''}</span>${V.button || ''}`); $('slides').hidden = ph !== 'slide';
}
const UNDO = `<span class="c back2"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`; // stands in for the pile while a card taken from it can still go back: the card underneath only confuses
const cell = (p, i) => seatEl(p)?.querySelector(`[data-i="${i}"] .c`), at2 = id => document.querySelector(`#${id} .c`);
async function fly(v, from, to, ms = 330) { // moves a copy of a card across the table
  if (calm || !from || !to || document.hidden) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), e = document.createElement('div'); e.id = 'fly'; e.className = 'c' + (v === HIDDEN ? ' back' : ''); if (v !== HIDDEN) { e.style.cssText = COLOR[v]; e.textContent = num(v); }
  e.style.width = a.width + 'px'; e.style.height = a.height + 'px'; e.style.fontSize = getComputedStyle(from).fontSize; e.style.transformOrigin = '0 0'; document.body.append(e);
  const m = e.animate([{ transform: `translate(${a.left}px,${a.top}px)` }, { transform: `translate(${b.left}px,${b.top}px) scale(${b.width / a.width},${b.height / a.height})` }], { duration: hurry() ? ms * .45 : ms * Math.max(.7, pace), easing: 'cubic-bezier(.35,.05,.2,1)', fill: 'forwards' });
  await Promise.race([m.finished.catch(() => {}), wait(ms + 300)]); e.remove();
}
const sync = (more = {}) => { const g = S.game.g; Rules.tune(g); Object.assign(V, { see: g.boards.map(b => [...b.see]), id: g.boards.map(b => [...b.id]), top: g.pile[g.pile.length - 1], turn: g.over ? -1 : g.turn, set: null, who: -1, button: '' }, more); show(); };

// ---- the game ----
const tidy = s => String(s || '').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').replace(/'/g, '\u2019').trim().slice(0, 12), botName = i => S.botNames?.[i] || NAMES[i + 1];
function newGame() { net()?.leave(); ME = 0; deal0({ names: ['You', ...S.bots.map((_, i) => botName(i))], levels: [null, ...S.bots] }); }
function deal0(who) { const n = who.names.length; S.game = { key: Math.random().toString(36).slice(2), v: 0, setup: { ...S.setup }, ...who, totals: Array(n).fill(0), round: 0, starter: who.starter ?? Math.floor(Math.random() * n), done: false }; newRound(); }
function newRound() { const x = S.game; if (x.online && !net()?.host) return; useSetup(x.setup); const used = x.round ? x.g.charged || [] : []; let first = x.starter; const low = Math.max(...x.totals), behind = SETUP.ring && x.round ? x.totals.map((t, p) => t === low ? SETUP.ring : 0) : []; if (behind.length) while (!behind[first]) first = (first + 1) % x.names.length; // Life Ring: goes first, without changing the order around the table
  x.g = Rules.deal(x.names.length, first, x.daily ? self.Daily.rand(x.daily) : Math.random, Rules.starts() || behind.length ? x.levels.map((l, p) => l ? -1 : p).filter(p => p >= 0) : [], behind); x.g.charged = used; x.round++; x.turn = null; x.scored = false; x.v++; net()?.start(x); open(); }
function fit() { // phones: my board gets whatever height the rest of the table leaves, so nothing falls off the screen
  const G = $('game'); if (G.hidden) return; if (innerWidth >= 900) return G.style.removeProperty('--rest'); const b = $('me').querySelector('.board'), l = $('last'); G.style.setProperty('--rest', Math.ceil($('me').getBoundingClientRect().bottom - G.getBoundingClientRect().top - b.offsetHeight + 16 - (l.hidden ? 0 : l.offsetHeight + 6)) + 'px');
}
addEventListener('resize', fit);
function open(keep = []) { picks = keep; S.live = true; useSetup(S.game.setup); Rules.tune(S.game.g); $('home').hidden = true; $('game').hidden = false; $('dlg').close(); $('lb').close(); $('me').querySelector('.board').innerHTML = ''; $('foes').innerHTML = ''; V = {}; queue = []; playing = busy = false; scrollTo(0, 0); begin(); fit(); const x = S.game; if (active(SETUP).length && x.round === 1 && !x.g.over && S.told !== x.key) { S.told = x.key; dialog(`<h2 id="dlgT">Fun twists in this game</h2>${twistList(SETUP)}<button class="main" data-do="close">Let\u2019s play</button>`); } }
function settle(x) { // add the round to the totals, once
  const g = x.g; if (!g.over || x.scored) return; x.scored = true; x.totals = x.totals.map((t, p) => t + g.score[p]); (x.past ||= []).push([...g.score]); x.starter = (x.starter + 1) % x.names.length; x.done = !x.setup.target || Math.max(...x.totals) >= x.setup.target;
}
const snap = (step, p = ME) => { const g = S.game.g; return { ...step, see: [...g.boards[p].see], id: [...g.boards[p].id], top: g.pile[g.pile.length - 1], ...(step.who === undefined ? {} : { see2: [...g.boards[step.who].see], id2: [...g.boards[step.who].id] }), ...(step.do === 'whirl' ? { all: g.boards.map(b => [[...b.see], [...b.id]]) } : {}) }; };
function tell(p, film) { const x = S.game; settle(x); x.v = (x.v || 0) + 1; save(); net()?.send({ t: 'play', p, film, x }); }
const choosing = () => { const g = S.game.g; return S.game.levels.map((l, p) => !l && !g.turns && g.boards[p].see.filter(v => v !== HIDDEN).length < Rules.starts(g.extra?.[p]) ? p : -1).filter(p => p >= 0); }; // who still has starting cards to flip
function choose() {
  const x = S.game, b = x.g.boards[ME], more = x.g.extra?.[ME] || 0; for (const i of picks) if (Rules.mayFlip(b, i, more)) b.see[i] = b.card[i]; const left = Rules.starts(more) - b.see.filter(v => v !== HIDDEN).length, who = choosing().filter(p => p !== ME); busy = left <= 0; if (left <= 0 && !who.length && !net()) return begin();
  const n = Rules.starts(more), most = Math.ceil(n / ROWS), each = n === ROWS ? 'one card in each row' : n === 1 ? 'one card' : `${n} cards`, gone = net()?.host && left <= 0 ? who.find(p => net().away.includes(p)) : undefined;
  sync({ phase: left > 0 ? 'pick' : 'wait', hand: null, msg: left > 0 ? `Flip ${each}` : 'Waiting for the others', sub: left > 0 ? `${left} to go${n > 1 && n !== ROWS ? `, ${most === 1 ? 'one per row' : `up to ${most} in a row`}` : ''}` : `${who.map(p => x.names[p]).join(', ') || 'Everyone'} ${who.length > 1 ? 'are' : 'is'} flipping cards` }); V.turn = -1;
  if (gone !== undefined) V.button = `<button data-do="cover">Flip for ${x.names[gone]}</button>`; show();
}
function pick(i) { const b = S.game.g.boards[ME]; if (!Rules.mayFlip(b, i, S.game.g.extra?.[ME])) return; if (net() && !net().host) { picks.push(i); net().picks(picks); return choose(); } flip(ME, [i]); }
function flip(p, list) { // turns over someone's starting cards (on the host, or alone)
  const b = S.game.g.boards[p]; if (!choosing().includes(p)) return; let any = false; for (const i of list) if (Rules.mayFlip(b, i, S.game.g.extra?.[p])) { b.see[i] = b.card[i]; any = true; } if (any) { tell(p, []); begin(); }
}
async function begin() {
  const my = ++run, x = S.game, g = x.g; save(); if (g.over) return endRound(my); if (choosing().length) return choose(); picks = []; Rules.begin(g); const last = g.ender >= 0, p = g.turn; if (!g.turns && !x.turn) V.sub = '';
  if (mine(p)) { const t = x.turn; busy = false; x.turn = t || { phase: 'take' }; if (!t && g.puff) { const v = Rules.sting(g); x.turn = { phase: 'place', hand: v, taken: true, forced: true }; tell(ME, [snap({ do: 'take', card: v, forced: true })]); } nudge(); if (x.turn.phase === 'sets') return sets(my); return prompt(); }
  const bot = x.levels[p]; busy = true; sync({ hand: x.turn?.hand ?? null, phase: 'wait', msg: `${x.names[p]} is playing`, sub: V.sub || '' });
  if (!bot && net()?.host && net().away.includes(p)) { V.msg = `${x.names[p]} is away`; V.sub = ''; V.button = `<div class="two"><button data-do="cover">Play this turn</button><button data-do="stand">Bot takes over</button></div>`; show(); }
  if (!bot || (x.online && !net()?.host)) return; await wait(x.names.length > 4 ? 200 : 350); if (my === run) botTurn(my);
}
let nudged = '', unseen = false, nudgeEnd = 0; const TITLE = document.title;
function nudge() { // rooms of three or more: a banner when it comes round to me, once per turn
  const x = S.game, g = x.g, k = [x.key, x.round, g.turns].join(); if (!x.online || x.names.length < 3 || k === nudged || $('game').hidden) return; nudged = k;
  chime(); buzz(); if (document.hidden) { unseen = true; document.title = 'Your turn! ' + TITLE; } else banner();
}
const BUZZ = [120, 70, 180], touchy = matchMedia('(pointer:coarse)').matches, buzz = () => { if (!S.still) try { navigator.vibrate?.(BUZZ); } catch { } }; // iPhones don't let web pages vibrate
let sound = null;
function wake() { // phones only allow sound after a tap, so get it ready on taps at an online table
  if (S.mute || !S.game?.online || $('game').hidden) return; try { if (!sound) { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; sound = new (window.AudioContext || window.webkitAudioContext)(); } if (sound.state !== 'running') sound.resume()?.catch?.(() => { }); } catch { } // ambient: follows the silent switch and leaves music playing
}
for (const k of ['touchend', 'pointerup', 'click', 'keyup']) addEventListener(k, wake, { capture: true, passive: true }); // iPhones count only some of these as a tap
function chime() { // two notes
  if (S.mute || !sound) return; if (sound.state !== 'running') { const t0 = Date.now(); return void sound.resume()?.then?.(() => { if (sound.state === 'running' && Date.now() - t0 < 1500) ring(); }).catch?.(() => { }); } ring();
}
function ring() {
  const t = sound.currentTime + .03, all = sound.createGain(); all.gain.value = .8; all.connect(sound.destination);
  for (const [f, at] of [[659.25, 0], [987.77, .17]]) for (const [m, v] of [[1, .5], [2, .22], [3, .08]]) { const o = sound.createOscillator(), a = sound.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, t + at); a.gain.linearRampToValueAtTime(v, t + at + .01); a.gain.exponentialRampToValueAtTime(.0005, t + at + 1); o.connect(a).connect(all); o.start(t + at); o.stop(t + at + 1.05); }
}
function banner() {
  const e = $('turn'); clearTimeout(nudgeEnd); try { e.hidePopover?.(); } catch { } e.textContent = S.game.g.ender >= 0 && SETUP.last === 1 ? 'Your last turn!' : 'Your turn!'; e.hidden = false; try { e.showPopover?.(); } catch { } // as a popover it also sits above an open window
  nudgeEnd = setTimeout(() => { try { e.hidePopover?.(); } catch { } e.hidden = true; }, 1700);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) return; document.title = TITLE; if (unseen && S.game && !$('game').hidden && V.turn === ME && S.game.turn) banner(); unseen = false; });
const age = x => (x.e || 0) * 1e6 + (x.v || 0);
const truth = () => queue.length ? queue[queue.length - 1].x : S.game; // the newest state, even if still being shown
function heard(m) { // a friend's (or the host's bot's) moves arrive here
  const x = truth(); if (!x || m.x.key !== x.key || age(m.x) <= age(x)) return false; queue.push(m); if (!playing) next(); return true;
}
async function next() {
  playing = true; const my = ++run; busy = true;
  while (queue.length) { const m = queue[0]; if (queue.length < 4 && m.film.length && V.see) { V.turn = m.p; V.phase = 'wait'; V.button = ''; setPace(m.x, m.p); let ok = true; try { ok = await movie(my, m.p, m.film); } catch (err) { console.log('film', err.message); } pace = 1; if (!ok) return; } if (my !== run) return; queue.shift(); if (!m.film.length) V.sub = ''; S.game = m.x; Rules.tune(m.x.g); save(); }
  playing = false; begin();
}
function prompt() { // my move
  const t = S.game.turn, g = S.game.g, last = g.ender >= 0; save();
  const text = t.phase === 'take' ? [`Take the ${num(g.pile[g.pile.length - 1])}, or draw?`, V.sub || 'Tap the discard or the deck'] : t.phase === 'place' ? [`Where does the ${num(t.hand)} go?`, t.taken ? 'Tap a card to replace it' : 'Tap a card, or discard to pass'] : [`The ${num(t.hand)} came out`, 'Tap a card to place it, or discard it'];
  if (t.forced && t.phase === 'place') text.splice(0, 2, `Pufferfish! Where does the ${num(t.hand)} go?`, 'It has to go on your board');
  if (t.phase === 'dive') text.splice(0, 2, `Turn over ${NUM[t.left]} ${t.flipped ? 'more' : t.left > 1 ? 'hidden cards' : 'hidden card'}`, 'Then your turn ends');
  const b = [['charge', 'Depth Charge', t.phase === 'take' && Rules.mayCharge(g)], ['crab', 'Crab Grab', t.phase === 'take' && Rules.mayCrab(g)], ['dive', 'Deep Dive', t.phase === 'take' && Rules.mayDive(g)], ['undive', 'Never mind', t.phase === 'dive' && !t.flipped]].filter(q => q[2]);
  sync({ phase: t.phase, hand: t.hand ?? null, taken: t.taken, msg: text[0], sub: text[1], button: b.length ? `<div class="two${b.length > 2 ? ' many' : ''}">${b.map(([k, nm]) => `<button data-do="${k}" class="${k}">${k === 'undive' ? '' : icon(k === 'charge' ? 'depth' : k)}${nm}</button>`).join('')}</div>` : '' });
}
const spotOk = i => { // may I tap this card now?
  const t = S.game.turn, see = S.game.g.boards[ME].see, bad = k => t.forced && (t.phase === 'place' ? see[k] === t.hand : k === t.from); // a pufferfish can't be handed straight on
  if (V.phase === 'dive') return see[i] === HIDDEN; if (V.phase === 'crab') return see[i] < HIDDEN; return !bad(i) || see.every((v, k) => v === EMPTY || bad(k));
};
function closeTurn(p, v, removed) { // discard, let a 7 stir the whirlpool, pass the turn on, tell everyone
  const x = S.game, g = x.g; Rules.discard(g, v, removed); const film = [snap({ do: 'discard', card: v }, p)]; if (Rules.whirl(g, v)) film.push(snap({ do: 'whirl' }, p)); Rules.endTurn(g); x.turn = null; tell(p, film); return film.length > 1;
}
const showWhirl = async () => { sync({ hand: null, phase: 'wait', msg: 'Whirlpool!', sub: 'Bottom-left cards moved one player along' }); await wait(1400); };
function crabPick(i) { // my card is chosen: now whose do I want?
  const g = S.game.g, x = S.game; dialog(`<h2 id="dlgT">Swap your ${num(g.boards[ME].see[i])} for\u2026</h2>${g.boards.map((b, p) => mine(p) ? '' : `<div class="grab"><b>${x.names[p]}${g.grabbed[p] ? ' <small>was just grabbed</small>' : ''}</b><div>${b.see.map((v, j) => v === EMPTY ? '<i></i>' : v === HIDDEN || g.grabbed[p] ? `<i>${face(v)}</i>` : `<button data-grab="${i},${p},${j}" aria-label="${x.names[p]}: ${v}">${face(v)}</button>`).join('')}</div></div>`).join('')}<button data-do="uncrab">Never mind</button>`);
}
const grab = (i, p, j) => act(async my => {
  const x = S.game, g = x.g; if (!Rules.mayCrab(g) || g.grabbed[p] || g.boards[p].see[j] >= HIDDEN) { busy = false; return prompt(); } const from = cell(ME, i), to = cell(p, j), [u, v] = Rules.crabSwap(g, i, p, j), step = snap({ do: 'crab', card: u, out: v, who: p, slot: i, to: j }); Rules.endTurn(g); x.turn = null; tell(ME, [step]);
  await fly(u, from, to, 450); await fly(v, to, from, 450); if (my !== run) return; sync({ hand: null, phase: 'wait', msg: 'Crab Grab!', sub: `Your ${num(u)} for ${x.names[p]}\u2019s ${num(v)}` }); await wait(1000); if (my === run) { V.sub = ''; begin(); }
});
const diveFlip = i => act(async my => {
  const x = S.game, g = x.g, t = x.turn, b = g.boards[ME]; if (b.see[i] !== HIDDEN) { busy = false; return; } b.see[i] = b.card[i]; t.left--; t.flipped = true; const film = [snap({ do: 'dive', card: b.card[i], slot: i })];
  if (t.left > 0 && Rules.hidden(b)) { tell(ME, film); busy = false; return prompt(); } if (Rules.auto(g, ME)) film.push(snap({ do: 'tidy' })); Rules.endTurn(g); x.turn = null; tell(ME, film); sync({ hand: null, phase: 'wait', msg: 'Deep Dive!', sub: '' }); await wait(900); if (my === run) begin();
});
async function act(f) { if (busy) return; busy = true; show(); const my = run; await f(my); }
const deck = () => act(async my => { const g = S.game.g, v = Rules.draw(g); S.game.turn = { phase: 'place', hand: v }; tell(ME, [snap({ do: 'draw', card: v })]); await fly(HIDDEN, at2('deck'), at2('hand')); if (my === run) { busy = false; prompt(); } });
const discard = () => act(async my => {
  const x = S.game, g = x.g, t = x.turn;
  if (t.phase === 'take') { const v = g.pile.pop(), src = at2('disc'); x.turn = { phase: 'place', hand: v, taken: true }; tell(ME, [snap({ do: 'take', card: v })]); await fly(v, src, at2('hand')); if (my === run) { busy = false; prompt(); } return; }
  if (t.forced && t.phase === 'place') { busy = false; return prompt(); }
  if (t.taken && t.phase === 'place') { g.pile.push(t.hand); x.turn = null; const v = t.hand; tell(ME, [snap({ do: 'untake', card: v })]); V.hand = null; V.sub = ''; await fly(v, at2('hand'), at2('disc')); if (my === run) begin(); return; }
  const from = at2('hand'), v = t.hand, whirl = closeTurn(ME, v, !!t.removed); await fly(v, from, at2('disc')); if (my === run && whirl) await showWhirl(); if (my === run) { V.sub = ''; sync({ hand: null, phase: 'wait' }); begin(); }
});
const tap = i => {
  if (V.phase === 'pick') return pick(i); const x = S.game, g = x.g, b = g.boards[ME], dive = V.phase === 'dive', v = dive ? b.card[i] : x.turn?.hand; if (busy || V.turn !== ME || !spotOk(i)) return; if (V.phase === 'crab') return crabPick(i); if (v == null) return;
  if (b.see[i] !== HIDDEN || Rules.hidden(b) > 1 || g.ender >= 0) return put(i);
  const see = [...b.see]; see[i] = v; const sum = Rules.settled(see), rival = Math.min(...g.boards.map((o, p) => p === ME ? Infinity : Rules.points(o) + Math.round(MEAN * Rules.hidden(o))));
  dialog(`<h2 id="dlgT">Go out?</h2><p>This is your last hidden card, ${g.count > 0 ? 'so you\u2019ll be the one who went out.' : `so the round ends after everyone else gets ${SETUP.last === 1 ? 'one more turn' : 'two more turns'}.`}</p><p style="margin-top:8px">${dive ? `You show <b>${pts(Rules.points(b))}</b>, plus whatever this card is.` : `You'd have <b>about ${pts(sum)}</b>.`} The closest player is heading for about ${num(rival)}.${SETUP.double && sum > 0 ? ' If anyone finishes lower, your score doubles.' : ''}</p><button class="main" data-do="close">Not yet</button><button data-out="${i}">Yes, go out</button>`);
};
const put = i => V.phase === 'dive' ? diveFlip(i) : V.turn === ME && S.game.turn?.hand != null && act(async my => {
  const x = S.game, t = x.turn, v = t.hand, second = t.phase === 'second', from = at2('hand'), to = cell(ME, i), out = Rules.replace(x.g, i, v);
  x.turn = { phase: 'sets', hand: out, after: second || SETUP.swaps === 1, from: i, forced: t.forced, removed: t.removed }; tell(ME, [snap({ do: second ? 'then' : 'put', card: v, slot: i, out })]); await fly(v, from, to, 260); if (my === run) sets(my);
});
async function sets(my) {
  const x = S.game, g = x.g, t = x.turn, b = g.boards[ME], line = Rules.findSet(b.see); busy = true; sync({ hand: t.hand, phase: 'wait', set: line, who: ME, msg: line ? `${WORD[SETUP.set]} ${num(b.see[line[0]])}s!` : V.msg, sub: '' });
  if (!line) { if (!t.after) { x.turn = { ...t, phase: 'second' }; busy = false; return prompt(); }
    await wait(150); if (my !== run) return; const v = t.hand, whirl = closeTurn(ME, v, !!t.removed); await fly(v, at2('hand'), at2('disc')); if (my !== run) return; if (whirl) await showWhirl(); if (my !== run) return; V.sub = ''; sync({ hand: null, phase: 'wait' }); return begin(); }
  const o = [false, true].map(d => Rules.slide([...b.see], line, d));
  if (o[0].join() !== o[1].join()) { V.phase = 'slide'; V.sub = 'Which way should the rest slide?'; $('slides').innerHTML = o.map((s, k) => `<button data-k="${k}"><span class="board"></span>${k ? 'Down, then left' : 'Left, then down'}</button>`).join(''); [...$('slides').children].forEach((e, k) => board(e.firstChild, o[k], o[k].map((_, i) => i), null)); show(); if (innerWidth < 900) $('slides').scrollIntoView({ block: 'nearest' }); return; }
  await wait(750); if (my === run) remove(my, false);
}
async function remove(my, down) { const x = S.game, line = Rules.findSet(x.g.boards[ME].see); if (!line) return; const v = x.g.boards[ME].see[line[0]], from = cell(ME, line[1]); Rules.removeSet(x.g, ME, line, down); x.turn.removed = true; x.turn.from = -1; tell(ME, [snap({ do: 'set', card: v })]); $('slides').hidden = true; pop(from, 9); await fly(v, from, at2('disc'), 280); if (my !== run) return; sync({ phase: 'wait', hand: x.turn.hand }); await wait(450); if (my === run) sets(my); }

async function botTurn(my, level) { // play it at once, then show it step by step
  const x = S.game, g = x.g, p = g.turn, L = LEVELS[level || x.levels[p]], film = []; playTurn(g, L.noise, s => film.push(snap(s, p)), L.w); x.turn = null; tell(p, film);
  setPace(x, p); const ok = await movie(my, p, film); pace = 1; if (ok) begin();
}
let said = [], brief = [], sayer = -1;
async function movie(my, p, film) {
  const x = S.game; if (sayer !== p || ['take', 'draw', 'crab', 'charge'].includes(film[0].do)) { said = []; brief = []; sayer = p; }
  for (const f of film) {
    if (f.do === 'take' || f.do === 'draw') { said.push(f.do === 'take' ? `took the ${num(f.card)}` : `drew ${an(f.card)}`); brief = [said[0]]; const from = at2(f.do === 'take' ? 'disc' : 'deck'); if (f.do === 'take') V.top = f.top; await fly(f.do === 'take' ? f.card : HIDDEN, from, at2('hand')); if (my !== run) return; V.hand = f.card; }
    else if (f.do === 'set') { brief.push(`${WORD[SETUP.set].toLowerCase()} ${num(f.card)}s out`); said.push(`removed ${WORD[SETUP.set].toLowerCase()} ${num(f.card)}s`); const l = Rules.findSet(V.see[p]); V.set = null; const from = l && cell(p, l[1]); pop(from); V.see[p] = f.see; V.id[p] = f.id; await fly(f.card, from, at2('disc'), 280); if (my !== run) return; V.top = f.top; }
    else if (f.do === 'charge') { said.push('set off the Depth Charge!'); brief = ['Depth Charge!']; boomed(); }
    else if (f.do === 'crab') { said.push(`grabbed ${mine(f.who) ? 'your' : x.names[f.who] + '\u2019s'} ${num(f.out)}!`); brief = [`swapped ${an(f.card)} for ${mine(f.who) ? 'your' : x.names[f.who] + '\u2019s'} ${num(f.out)}`]; const c1 = cell(p, f.slot), c2 = cell(f.who, f.to); await fly(f.card, c1, c2, 450); await fly(f.out, c2, c1, 450); if (my !== run) return; V.see[p] = f.see; V.id[p] = f.id; V.see[f.who] = f.see2; V.id[f.who] = f.id2; V.top = f.top; }
    else if (f.do === 'dive') { said.push(`turned over ${an(f.card)}`); brief.push(`turned over ${an(f.card)}`); V.see[p] = f.see; V.id[p] = f.id; }
    else if (f.do === 'tidy') { V.see[p] = f.see; V.id[p] = f.id; V.top = f.top; }
    else if (f.do === 'whirl') { said.push('stirred up a Whirlpool!'); brief.push('Whirlpool!'); f.all.forEach(([s, d], q) => { V.see[q] = s; V.id[q] = d; }); V.top = f.top; }
    else if (f.do === 'pass') { said.push('passed'); brief.push('passed'); }
    else if (f.do === 'discard' || f.do === 'untake') { if (f.do === 'untake') said.push('put it back'); V.hand = null; const from = at2('hand'); await fly(f.card, from, at2('disc')); if (my !== run) return; V.top = f.top; }
    else { const was = V.see[p][f.slot]; brief = brief.filter(t => !/^(took|drew)/.test(t)); brief.push(f.do === 'back' ? `${num(f.card)} back` : `${num(f.card)} on ${was === HIDDEN ? 'hidden' : num(was)}`); said.push(f.do === 'back' ? 'put it back' : `put the ${num(f.card)} on ${was === HIDDEN ? 'a hidden card' : an(was)}`); await fly(f.card, at2('hand'), cell(p, f.slot), 300); if (my !== run) return; V.see[p] = f.see; V.id[p] = f.id; V.hand = f.out; }
    const line = Rules.findSet(V.see[p]); V.set = line; V.who = p; V.sub = ''; V.msg = `${x.names[p]} ${said[said.length - 1] || 'is playing'}`; show(); await wait(['charge', 'crab', 'whirl'].includes(f.do) ? 1100 : line ? 650 : film.length < 2 ? 60 : f.do === 'discard' ? 120 : f.do === 'take' || f.do === 'draw' ? 260 : 330); /* one move from a friend: nothing follows yet, so no pause */ if (my !== run) return;
  }
  V.sub = brief.length ? `${x.names[p]}: ${brief.join(', ')}` : ''; return true;
}
const stand = () => cover(true); // a bot plays for a friend who left, until they come back
function cover(keep) { // the host plays one turn for a friend who left
  const away = choosing().find(p => net()?.away.includes(p)); if (away !== undefined) return flip(away, Array.from({ length: CARDS }, (_, i) => i).sort((p, q) => (p * 7) % CARDS - (q * 7) % CARDS));
  const x = S.game, g = x.g, p = g.turn, t = x.turn; if (mine(p) || x.levels[p] || !V.button || playing) return; if (keep === true) x.levels[p] = 'medium'; V.button = ''; busy = true; show();
  if (t?.hand !== undefined && t.hand !== null) { // they left mid-turn: finish it by discarding
    if (t.forced && t.phase === 'place') { const see = g.boards[p].see, i = see.map((v, k) => [v === HIDDEN ? 5 : v === EMPTY || v === t.hand ? -9 : v, k]).sort((a, b) => b[0] - a[0])[0][1]; t.hand = Rules.replace(g, i, t.hand); } // a pufferfish has to go on the board first
    for (let l; (l = Rules.findSet(g.boards[p].see));) { Rules.removeSet(g, p, l, false); t.removed = true; } closeTurn(p, t.hand, !!t.removed); return begin();
  }
  botTurn(++run, 'medium');
}

const LINE = ['#1c63a8', '#d9581f', '#17875a', '#8145b8', '#c22f72', '#a87400', '#0b8a9e', '#5b6470'];
let tab = 0;
function chart() { // everyone's points, turn by turn. tab 0: showing, 1: with hidden cards
  const x = S.game, t = x.g.track || [], W = 380, T = 170, L = 36, all = t.flatMap(r => r.map(c => c[tab])), hi = Math.max(10, ...all), lo = Math.min(0, ...all), step = [5, 10, 20, 25, 50, 100, 200].find(s => (hi - lo) / s <= 5) || 400, top = Math.ceil(hi / step) * step, bot = Math.floor(lo / step) * step;
  if (t.length < 2) return ''; const X = i => L + i * (W - L - 8) / (t.length - 1), Y = v => 8 + (top - v) * (T - 30) / (top - bot), order = x.names.map((_, p) => p).sort((p, q) => mine(p) - mine(q)), nm = p => mine(p) ? 'You' : x.names[p]; let grid = ''; for (let v = bot; v <= top; v += step) grid += `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5dfe8" stroke-width="${v ? 1 : 2}"/><text x="${L - 6}" y="${Y(v) + 5}" text-anchor="end">${num(v)}</text>`;
  const every = Math.max(1, Math.ceil((t.length - 1) / 6)); for (let i = 0; i < t.length; i += every) grid += `<text x="${X(i)}" y="${T}" text-anchor="middle">${i || 'Start'}</text>`;
  return `<h3>How the round went</h3><div class="tabs" role="tablist">${['Showing', 'All cards'].map((s, k) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${s}</button>`).join('')}</div><svg viewBox="0 0 ${W} ${T}" role="img" aria-label="Points after each turn, ${tab ? 'with hidden cards' : 'showing'}">${grid}${order.map(p => `<polyline points="${t.map((r, i) => `${X(i).toFixed(1)},${Y(r[p][tab]).toFixed(1)}`).join(' ')}" fill="none" stroke="${LINE[p]}" stroke-width="${mine(p) ? 4 : 2.2}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(t.length - 1)}" cy="${Y(t[t.length - 1][p][tab])}" r="${mine(p) ? 5 : 3.5}" fill="${LINE[p]}"/>`).join('')}</svg><div class="key">${x.names.map((_, p) => p).sort((p, q) => t[t.length - 1][p][tab] - t[t.length - 1][q][tab]).map(p => `<span><i style="background:${LINE[p]}"></i>${nm(p)}</span>`).join('')}</div>`;
}
function moments() { // a few fun facts about the round
  const x = S.game, g = x.g, t = g.track || [], nm = p => mine(p) ? 'You' : x.names[p], out = []; if (t.length < 3) return '';
  let best = { d: 0 }, worst = { d: 0 }, leads = 0, lead = -1; t.forEach((r, i) => { const low = Math.min(...r.map(c => c[1])), who = r.findIndex(c => c[1] === low); if (lead >= 0 && who !== lead) leads++; lead = who; if (i && i < t.length - 1) r.forEach((c, p) => { const d = t[i - 1][p][1] - c[1]; if (d > best.d) best = { d, p, i }; if (d < worst.d) worst = { d, p, i }; }); });
  if (best.d) out.push(['Best turn', `${nm(best.p)}, down ${best.d} on turn ${best.i}`]); if (worst.d) out.push(['Ouch', `${nm(worst.p)}, up ${-worst.d} on turn ${worst.i}`]); const top = Math.max(0, ...x.names.map((_, p) => g.sets?.[p] || 0)); if (top) out.push(['Most sets', `${x.names.map((_, p) => p).filter(p => (g.sets[p] || 0) === top).map(nm).join(' and ')} with ${top}`]);
  const start = t[0].map(c => c[1]), luck = start.indexOf(Math.min(...start)); out.push(['Best deal', `${nm(luck)}, started with ${num(start[luck])}`], ['Lead changes', String(leads)]); return `<dl>${out.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}
async function endRound(my) {
  const x = S.game, g = x.g; $('lb').close(); busy = true; sync({ hand: null, phase: 'over', msg: 'Round over', sub: g.ender >= 0 ? `${mine(g.ender) ? 'You' : x.names[g.ender]} went out` : '' });
  let fresh = false; if (x.done) self.Hist?.add(x, ME); const tag = x.key + x.round; if (counted !== tag) { counted = tag; if (x.done && S.last !== tag) { S.last = tag; const k = kindOf(x), s = S.stats[k] || (S.stats[k] = { n: 0, w: 0 }); s.n++; if (x.totals[ME] === Math.min(...x.totals)) s.w++; } save(); await new Promise(r => setTimeout(r, 1500)); if (my !== run) return; fresh = true; }
  const guest = x.online && !net()?.host;
  const low = Math.min(...x.totals), best = Math.min(...g.score), st = S.stats[kindOf(x)] || { w: 0, n: 0 }, order = x.names.map((_, p) => p).sort((a, b) => x.totals[a] - x.totals[b]), won = (v, l) => { const w = x.names.map((n, p) => mine(p) ? 'You' : n).filter((_, p) => l[p] === v); return w.length > 1 ? w.join(' and ') + ' tied' : w[0] + ' won'; };
  dialog(`<h2 id="dlgT">${x.done ? won(low, x.totals) + ' the game' : won(best, g.score) + ' the round'}</h2>${order.map(p => `<div class="res${x.totals[p] === low ? ' top' : ''}"><b>${mine(p) ? 'You' : x.names[p]}</b><small>${g.score[p] !== g.raw[p] ? `${num(g.raw[p])} doubled: ` : ''}${g.score[p] < 0 ? '' : '+'}${num(g.score[p])}</small><b>${num(x.totals[p])}</b><i style="--w:${Math.max(0, Math.min(100, 100 * x.totals[p] / (x.setup.target || Math.max(1, ...x.totals))))}%"></i></div>`).join('')}${x.done ? `<p>You've won ${st.w} of ${st.n} ${st.n === 1 ? 'game' : 'games'} ${LEVELS[kindOf(x)] ? `against ${LEVELS[kindOf(x)].name} bots` : kindOf(x) === 'friends' ? 'with friends' : 'at mixed or custom tables'}.</p>` : ''}${x.done || SETUP.ring ? '' : `<p style="padding-top:10px">Goes first next round: <b>${mine(x.starter) ? 'You' : x.names[x.starter]}</b></p>`}${guest ? `<p style="padding-top:10px"><b>Waiting for ${x.names[x.host || 0]} to start the next ${x.done ? 'game' : 'round'}.</b></p>` : `<button class="main" data-do="${x.done ? 'again' : 'round'}">${x.done ? 'Play again' : 'Next round'}</button>`}<div id="chart">${chart()}</div>${moments()}<button data-do="${x.done ? 'home' : 'look'}">${x.done ? 'Change the setup' : 'Look at the boards'}</button>`);
  if (fresh && (x.done ? x.totals[ME] === low : g.score[ME] === best)) cheer(x.done ? 22 : 12);
}

// ---- menus ----
const RULES = () => `<h2 id="dlgT">How to play</h2><ol><li>Take the top discard, or draw from the deck.</li><li>Put it on any of your cards. That card comes out.</li><li>${SETUP.swaps === 1 ? 'Discard the card that came out. That ends your turn.' : 'Put the card that came out somewhere else, put it straight back, or discard it. Discarding ends your turn.'}</li></ol><ul><li>Drew something useless? Discard it to pass.</li><li>${WORD[SETUP.set]} equal cards touching in a ${{ both: 'row or column', rows: 'row', cols: 'column' }[SETUP.match]} are removed, even negatives. They go on top of the discard pile, above your last card, and the rest slide left and down.</li><li>The first player is picked at random, then the start moves around the table each round.</li><li>When someone has no hidden cards, everyone else gets ${SETUP.last === 1 ? 'one more turn' : 'two more turns'}.</li>${SETUP.double ? '<li>The player who went out scores double if anyone finishes lower. A tie for lowest doesn’t double.</li>' : ''}<li>${SETUP.target ? `When someone reaches ${SETUP.target}, the lowest total wins.` : 'The game is one round. Lowest score wins.'}</li></ul>${active(SETUP).length ? `<h2>Fun twists</h2>${twistList(SETUP)}` : ''}<p>The deck has five \u22122s, ten \u22121s, fifteen 0s and ten each of 1 to 12.</p><button class="main" data-do="close">Got it</button>`;
const dialog = h => { const d = $('dlg'); d.innerHTML = h; if (!d.open) d.showModal(); d.scrollTop = 0; };
const same = (p, q) => Object.keys(HOUSE).every(k => p[k] === q[k]), kindOf = x => x.online ? 'friends' : same(x.setup, HOUSE) && x.levels.filter(Boolean).every((l, _, q) => l === q[0]) ? x.levels.find(Boolean) : 'custom';
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'], times = k => k === 1 ? 'Once' : k === 2 ? 'Twice' : `${NUM[k][0].toUpperCase()}${NUM[k].slice(1)} times`;
const TWISTS = [ // the Fun twists menu: key, name, explanation, usual setting, [option label, choices, key]
  ['depth', 'Depth Charge', s => `${times(s.charges)} per game, hit the big red button on your turn. Everyone gets ${s.depth || 3} more turns, then the round ends, hidden cards and all. The button shows up once everyone has had 5 turns. If you pressed it and aren\u2019t lowest, your score doubles.`, 3, ['Turns left', [2, 3, 4, 5, 7]], ['Per player, per game', [1, 2, 3], 'charges']],
  ['puffer', 'Pufferfish Pass', s => `Discard ${{ 12: 'a 12', 11: 'an 11 or 12', 10: 'a 10, 11 or 12' }[s.puffer || 12]} and the next player has to take it and put it on their board. Each player can be stung ${times(s.puffs).toLowerCase()} a round.`, 12, ['Which cards', [[12, '12'], [11, '11, 12'], [10, '10, 11, 12']]], ['Stings per player, per round', [1, 2, 3], 'puffs']],
  ['crab', 'Crab Grab', s => `${times(s.crab || 1)} a round, instead of taking a card, swap one of your face-up cards with someone else\u2019s. Nobody can be grabbed twice before their next turn.`, 1, ['Grabs per round', [1, 2, 3, 5]]],
  ['whirl', 'Whirlpool', s => `When someone discards ${an(s.whirl || 7)}, everyone\u2019s bottom-left card moves to the next player. Park a high card there first.`, 7, ['Set off by', [1, 3, 5, 7, 9]]],
  ['catch', 'Catch of the Day', s => `Each round, ${NUM[s.catch || 1]} ${(s.catch || 1) > 1 ? 'high numbers are' : 'high number is'} worth 0. ${(s.catch || 1) > 1 ? 'They\u2019re' : 'It\u2019s'} announced at the start.`, 1, ['How many numbers', [1, 2, 3]]],
  ['dive', 'Deep Dive', s => `Instead of a normal turn, turn over ${NUM[s.dive || 2]} of your hidden cards.`, 2, ['Cards to turn over', [1, 2, 3, 4]]],
  ['ring', 'Life Ring', s => `From round 2, whoever is in last place turns over ${NUM[s.ring || 2]} extra ${s.ring === 1 ? 'card' : 'cards'} and goes first.`, 2, ['Extra cards', [1, 2, 3, 4, 6]]]];
const active = s => TWISTS.filter(([k]) => s[k]), twistList = s => `<div class="tw">${active(s).map(([k, nm, t]) => `<p>${icon(k)}<span><b>${nm}</b>${t(s)}</span></p>`).join('')}</div>`;
const KNOBS = [ // the setup screen: key, label, choices
  ['rows', 'Rows', [2, 3, 4, 5, 6]], ['cols', 'Columns', [4, 5, 6, 7, 8]], ['flips', 'Cards face up at the start', [0, 1, 2, 3, 4, 5, 6]],
  ['swaps', 'Swaps per turn', [1, 2]], ['set', 'Cards in a set', [3, 4]], ['match', 'Sets count in', [['both', 'Both'], ['rows', 'Rows'], ['cols', 'Columns']]],
  ['last', 'Turns left after someone goes out', [1, 2]], ['double', 'Double score for going out and not being lowest', [[true, 'Yes'], [false, 'No']]]];
const SCHEMES = { ocean: ['Blue', '#1c63a8'], green: ['Green', '#17795a'], grape: ['Purple', '#5b3a9e'], berry: ['Pink', '#a8325e'], night: ['Dark', '#17191d'] };
const paint = () => { document.documentElement.dataset.scheme = S.scheme || 'ocean'; COLOR = cardColors(S.cards); [...$('fan').children].forEach((e, i) => { const v = +e.dataset.v; e.style.cssText = `${COLOR[v]};--a:${e.dataset.a}deg`; }); };
const seg = (attr, list, on) => `<div class="seg">${list.map(c => { const [k, n] = Array.isArray(c) ? c : [c, c]; return `<button ${attr} data-k="${k}" aria-pressed="${k === on}">${n}</button>`; }).join('')}</div>`;
const sum = s => `${s.rows} \u00d7 ${s.cols} cards, ${s.target ? 'to ' + s.target : 'one round'}`;
function home() {
  run++; queue = []; playing = false; S.live = false; net()?.leave(); $('dlg').close(); $('game').hidden = true; $('home').hidden = false; const s = S.setup; if (s.match === 'cols' && s.rows < s.set) s.rows = s.set; if (s.match === 'rows' && s.cols < s.set) s.cols = s.set; useSetup(s);
  $('bots').innerHTML = S.bots.map((l, i) => `<div class="bot"><input data-name="${i}" value="${botName(i)}" maxlength="12" autocomplete="off" spellcheck="false" aria-label="Name of bot ${i + 1}"><select data-bot="${i}" aria-label="${botName(i)}: level">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}"${k === l ? ' selected' : ''}>${v.name}</option>`).join('')}</select><button data-drop="${i}" aria-label="Remove ${botName(i)}" ${S.bots.length < 2 ? 'disabled' : ''}>\u00d7</button></div>`).join('') + (S.bots.length < 7 ? '<button data-add="1">Add a bot</button>' : '');
  $('knobs').innerHTML = KNOBS.map(([k, n, list]) => `<div class="knob"><span>${n}</span>${seg(`data-knob="${k}"`, list, s[k])}</div>`).join('') + `<div class="knob"><label for="target">Score that ends the game (0 for one round)</label><input id="target" type="number" inputmode="numeric" min="0" max="9999" step="10" value="${s.target}"></div><button data-reset="1">Back to our rules</button>`;
  $('twists').innerHTML = TWISTS.map(([k, nm, t, , ...more]) => `<div class="twist"><div><b>${icon(k)}${nm}</b><p>${t(s)}</p></div><button role="switch" aria-checked="${!!s[k]}" aria-label="${nm}" data-twist="${k}"><i></i></button>${s[k] ? more.map(([label, list, key]) => `<div class="opt"><span>${label}</span>${seg(`data-knob="${key || k}"`, list, s[key || k])}</div>`).join('') : ''}</div>`).join('') + (active(s).length ? '<button data-calm="1">Turn all twists off</button>' : ''); $('twSum').textContent = active(s).length ? `${active(s).length} on` : 'All off';
  paint(); $('schemes').innerHTML = Object.entries(SCHEMES).map(([k, [n, c]]) => `<button data-scheme="${k}" aria-label="${n}" aria-pressed="${k === (S.scheme || 'ocean')}" style="background:${c}"></button>`).join('');
  $('colSum').textContent = `${SCHEMES[S.scheme || 'ocean'][0]} table, ${CARD_THEMES[S.cards || 'sunset'][0].toLowerCase()}`;
  $('cards').innerHTML = Object.entries(CARD_THEMES).map(([k, [nm]]) => { const c = cardColors(k); return `<button data-cards="${k}" aria-label="${nm} cards" aria-pressed="${k === (S.cards || 'sunset')}"><span>${[-2, 1, 4, 8, 12].map(v => `<i style="${c[v]}">${num(v)}</i>`).join('')}</span>${nm}</button>`; }).join('');
  $('sum').textContent = sum(s); const st = S.stats[kindOf({ setup: s, levels: S.bots })];
  $('levelNote').textContent = (S.bots.every(l => l === S.bots[0]) ? LEVELS[S.bots[0]].note : '') + (st ? ` You've won ${st.w} of ${st.n} at a table like this.` : ''); if (S.game && !S.game.online && !S.game.pass && !S.game.daily) S.solo = S.game; $('resume').hidden = !S.solo || S.solo.done; $('rooms').innerHTML = self.Net ? Object.entries(S.rooms || {}).filter(([, r]) => Date.now() - r.at < DAY && !r.x.done).sort((p, q) => q[1].at - p[1].at).map(([c, r]) => `<button data-room="${c}"><b>Back to room ${c}</b><small>Round ${r.x.round} with ${r.x.names.filter((_, p) => r.x.ids?.[p] !== self.Net.me()).join(', ')}, ${ago(r.at)}</small></button>`).join('') : ''; save();
}
const DO = { close: () => { $('dlg').close(); }, round: newRound, again: () => S.game.online ? net()?.host && deal0({ setup: S.game.setup, names: S.game.names, levels: S.game.levels, ids: S.game.ids, host: S.game.host, e: S.game.e, n: (S.game.n || 0) + 1, online: true }) : newGame(), cover: () => cover(), stand, home,
  charge: () => dialog(`<h2 id="dlgT">Set off the Depth Charge?</h2><p>${(S.game.g.charged[ME] || 0) + 1 < SETUP.charges ? `You\u2019ll have ${SETUP.charges - 1 - (S.game.g.charged[ME] || 0)} left this game.` : 'It\u2019s the only one you have left this game.'} Everyone gets ${SETUP.depth} more turns, then the round ends, hidden cards and all.${SETUP.double ? ' If anyone finishes lower than you, your score doubles.' : ''}</p><button class="main" data-do="close">Not yet</button><button data-do="boom">Yes, set it off</button>`),
  boom: () => { $('dlg').close(); const x = S.game; if (busy || V.turn !== ME || x.turn?.phase !== 'take' || !Rules.mayCharge(x.g)) return; Rules.charge(x.g); tell(ME, [snap({ do: 'charge' })]); V.sub = ''; prompt(); boomed(); },
  crab: () => { if (busy || V.turn !== ME) return; V.phase = 'crab'; V.msg = 'Give away which card?'; V.sub = 'Tap one of your face-up cards'; V.button = '<div class="two"><button data-do="uncrab">Never mind</button></div>'; show(); }, uncrab: () => { $('dlg').close(); if (!busy && V.turn === ME) { V.sub = ''; prompt(); } },
  dive: () => { const x = S.game; if (busy || V.turn !== ME || !Rules.mayDive(x.g)) return; x.turn = { phase: 'dive', left: Math.min(SETUP.dive, Rules.hidden(x.g.boards[ME])) }; prompt(); }, undive: () => { S.game.turn = null; V.sub = ''; begin(); },
  look: () => { $('dlg').close(); V.phase = 'wait'; const guest = S.game.online && !net()?.host; V.msg = guest ? 'Waiting for the next round' : S.game.done ? '<button class="main" data-do="again">Play again</button>' : '<button class="main" data-do="round">Next round</button>'; V.sub = ''; show(); }, rules: () => dialog(RULES()), speed: () => { S.fast = !S.fast; save(); $('dlg').close(); }, mute: () => { S.mute = !S.mute; save(); menu(); if (!S.mute) { wake(); setTimeout(chime, 150); } }, still: () => { S.still = !S.still; save(); menu(); buzz(); } };
$('dlg').onclick = $('msg').onclick = e => { const tb = e.target.closest('[data-tab]'), gr = e.target.closest('[data-grab]'); if (tb) { tab = +tb.dataset.tab; $('chart').innerHTML = chart(); return; } if (gr) { $('dlg').close(); return grab(...gr.dataset.grab.split(',').map(Number)); } const o = e.target.closest('[data-out]'); if (o) { $('dlg').close(); return put(+o.dataset.out); } const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](); };
$('dlg').addEventListener('close', () => { if (S.game?.g?.over && !$('game').hidden && counted === S.game.key + S.game.round) DO.look(); }); // results closed with Esc or Back: keep a way on
$('totals').onclick = e => { if (e.target.closest('#lbOpen')) { ranks(); $('lb').showModal(); } }; $('lb').onclick = e => { if (e.target === $('lb') || e.target.closest('[data-lb]')) $('lb').close(); };
const option = (k, label, on) => `<button class="opt" role="switch" aria-checked="${on}" data-do="${k}">${label}<b>${on ? 'On' : 'Off'}</b></button>`;
const menu = () => dialog(`<h2 id="dlgT">Menu</h2><button data-do="rules">How to play</button><button data-do="speed">${S.fast ? 'Normal' : 'Fast'} bot speed</button>${S.game?.online && S.game.names.length > 2 ? option('mute', 'Chime on your turn', !S.mute) + (!touchy ? '' : navigator.vibrate ? option('still', 'Buzz on your turn', !S.still) : '<p class="no">Buzz isn\u2019t available: iPhones don\u2019t let web pages vibrate.</p>') : ''}<button data-do="home">Leave, saved for later</button><button class="main" data-do="close">Back to the game</button>`);
$('menu').onclick = menu;
$('home').onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return; if (d.room) return self.Net.resume(d.room); if (d.scheme) S.scheme = d.scheme; else if (d.cards) S.cards = d.cards; else if (d.drop) { S.botNames = S.bots.map((_, i) => botName(i)); S.bots.splice(+d.drop, 1); S.botNames.splice(+d.drop, 1); } else if (d.add) { S.botNames = S.bots.map((_, i) => botName(i)); S.bots.push(S.bots[S.bots.length - 1]); S.botNames.push(NAMES.slice(1).find(n => !S.botNames.includes(n))); }
  else if (d.knob) S.setup[d.knob] = { true: true, false: false }[d.k] ?? (isNaN(d.k) ? d.k : +d.k); else if (d.twist) S.setup[d.twist] = S.setup[d.twist] ? 0 : TWISTS.find(t => t[0] === d.twist)[3]; else if (d.calm) for (const [k] of TWISTS) S.setup[k] = HOUSE[k]; else if (d.reset) S.setup = { ...S.setup, rows: 4, cols: 6, flips: 4, swaps: 2, set: 3, match: 'both', last: 1, double: true, target: 100 }; else return; home();
};
$('start').onclick = newGame; $('resume').onclick = () => { S.game = S.solo; ME = 0; open(); };
$('home').onchange = e => { const t = e.target; if (t.dataset.name) { const i = +t.dataset.name; (S.botNames ||= [])[i] = tidy(t.value); t.value = botName(i); return save(); } else if (t.dataset.bot) S.bots[+t.dataset.bot] = t.value; else if (t.id === 'target') { t.value = S.setup.target = Math.max(0, Math.min(9999, Math.round(+t.value) || 0)); useSetup(S.setup); $('sum').textContent = sum(S.setup); return save(); } else return; home(); }; $('rules1').onclick = DO.rules; $('tips').onclick = () => { save(); location.href = COACH + '#play'; }; $('learn').onclick = () => { save(); location.href = COACH + '#learn'; };
$('piles').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; b.id === 'deck' ? deck() : discard(); };
$('me').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) tap(+b.dataset.i); };
$('slides').onclick = e => { const b = e.target.closest('button'); if (b && !$('slides').hidden) { $('slides').hidden = true; remove(run, b.dataset.k === '1'); } };
$('fan').innerHTML = [-2, 3, 0, 7, 12].map((v, i) => `<span class="c" data-v="${v}" data-a="${(i - 2) * 17}" style="${COLOR[v]};--a:${(i - 2) * 17}deg">${num(v)}</span>`).join('');
const boot = d => { try { const x = d?.stats ? d : JSON.parse(localStorage.getItem(KEY)); if (x?.stats) { S = { ...S, ...x }; S.setup = { ...HOUSE, ...S.setup }; for (const [k, , , usual] of TWISTS) for (const q of [S.setup, S.game?.setup]) if (q && typeof q[k] === 'boolean') q[k] = q[k] ? usual : 0; if (S.game?.setup) S.game.setup = { ...HOUSE, ...S.game.setup }; if (!Array.isArray(S.bots)) S.bots = Array(S.bots).fill(S.level || 'easy'); if (S.game && !S.game.setup) Object.assign(S.game, { setup: { ...HOUSE }, levels: Array(S.game.names.length - 1).fill(S.game.level) }); if (S.game && S.game.levels.length < S.game.names.length) S.game.levels.unshift(null); } } catch {} const was = S.live; home(); if (was && S.game && !S.game.done && !S.game.online) { ME = 0; open(); } else S.live = was; };
self.claude?.hot?.snapshot?.(() => ({ ...S, live: !$('game').hidden })); self.claude?.hot?.ready ? self.claude.hot.ready(boot) : boot(self.claude?.hot?.data);
self.Table = { botName, twists: () => active(S.setup).map(t => t[1]).join(', '), get S() { return S; }, NAMES, LEVELS, save, heard, deal0, home, dialog, show, truth, tell, flip, get picks() { return picks; }, get playing() { return playing; }, begin: () => playing || begin(), why: () => ({ playing, busy, run, q: queue.map(m => m.x.v), v: S.game?.v, turn: S.game?.g?.turn, me: ME }), enter(x, seat) { const keep = S.game?.key === x.key && S.game.round === x.round ? picks : []; S.game = x; ME = seat; open(keep); }, sit(seat) { ME = seat; }, get me() { return ME; }, age, DAY }; // for net.js
}
