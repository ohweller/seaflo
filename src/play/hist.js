// hist.js - All games: what you can carry on with, what has finished, and how everyone is doing. Finished games are kept on this device,
// apart from the game being played, so they cost nothing during a turn. play.js reports a finished game with one line.
{
const T = self.Table, $ = id => document.getElementById(id), KEY = 'lowbehold-history', MAX = 1000, esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), num = v => String(v).replace('-', '\u2212');
const LINE = ['#1c63a8', '#d9581f', '#17875a', '#8145b8', '#c22f72', '#a87400', '#0b8a9e', '#5b6470'], ints = a => Array.isArray(a) && a.every(Number.isInteger);
// one game: k id, t when, m 0 bots / 1 room / 2 one phone, c room code, n names, l bot levels, y my seat (-1: none), s points for each round, g played to, x house rules changed
const good = r => r && typeof r.k === 'string' && Number.isFinite(r.t) && Array.isArray(r.n) && r.n.length > 1 && r.n.length < 9 && r.n.every(n => typeof n === 'string') && Array.isArray(r.l) && r.l.length === r.n.length && Array.isArray(r.s) && r.s.length && r.s.every(q => ints(q) && q.length === r.n.length);
const read = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a.filter(good) : []; } catch { return []; } };
const write = a => { a = a.slice(-MAX); for (let k = 0; k < 6; k++) try { return localStorage.setItem(KEY, JSON.stringify(a)); } catch { a = a.slice(Math.ceil(a.length / 5)); } }; // no room left: let the oldest go
function add(x, me, at) {
  if (!x?.done || x.daily || !ints(x.past?.[0]) || x.past.length !== x.round) return; const a = read(); if (a.some(r => r.k === x.key)) return;
  const plain = Object.keys(HOUSE).every(k => ['target', 'charges', 'puffs'].includes(k) || (x.setup?.[k] ?? HOUSE[k]) === HOUSE[k]), r = { k: x.key, t: at || Date.now(), m: x.pass ? 2 : x.online ? 1 : 0, n: x.names.map(n => String(n).slice(0, 14)), l: x.levels.map(l => l || 0), y: x.pass ? -1 : me, s: x.past, g: x.setup?.target || 0 };
  if (x.online && T.S.room?.code) r.c = T.S.room.code; if (!plain) r.x = 1; if (good(r)) write([...a, r]);
}
self.Hist = { add };

// ---- numbers ----
const totals = r => r.n.map((_, p) => r.s.reduce((q, s) => q + s[p], 0)), when = t => { const d = new Date(t), n = new Date(), days = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days < 1 ? 'today' : days === 1 ? 'yesterday' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }) }); };
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
function namer(all) { // the same person under one name: my seat, and the name I use in rooms, are both "You"
  const mine = new Set(all.filter(r => r.m === 1 && r.y >= 0).map(r => r.n[r.y].toLowerCase())); return (r, p) => r.l[p] ? null : p === r.y || r.m === 2 && mine.has(r.n[p].toLowerCase()) ? 'You' : r.n[p];
}
const winners = r => { const t = totals(r), low = Math.min(...t); return t.flatMap((v, p) => v === low ? [p] : []); }, seat = (r, p) => p === r.y ? 'You' : r.n[p];
function tally(all) {
  const who = namer(all), P = new Map(), put = n => { const k = n.toLowerCase(); if (!P.has(k)) P.set(k, { n, games: 0, wins: 0, rounds: 0, sum: 0, best: null, worst: null, low: null, vs: new Map() }); return P.get(k); };
  for (const r of all) {
    const names = r.n.map((_, p) => who(r, p)), people = names.flatMap((n, p) => n ? [p] : []); if (people.length < 2) continue; const t = totals(r), win = winners(r);
    for (const p of people) { const q = put(names[p]); q.games++; q.wins += win.includes(p); q.rounds += r.s.length; q.sum += t[p]; for (const s of r.s) { if (!q.best || s[p] < q.best.v) q.best = { v: s[p], r }; if (!q.worst || s[p] > q.worst.v) q.worst = { v: s[p], r }; } if (r.g === 100 && (!q.low || t[p] < q.low.v)) q.low = { v: t[p], r };
      for (const o of people) if (o !== p && names[o].toLowerCase() !== names[p].toLowerCase()) { const k = names[o].toLowerCase(), v = q.vs.get(k) || q.vs.set(k, { n: names[o], w: 0, l: 0, d: 0 }).get(k); t[p] < t[o] ? v.w++ : t[p] > t[o] ? v.l++ : v.d++; } }
  }
  return [...P.values()].sort((a, b) => b.games - a.games || b.wins - a.wins);
}
function solo(all) { // me against bots only, by level
  const L = {}; for (const r of all) if (r.m === 0 && r.y >= 0) { const b = r.l.filter(Boolean), k = b.every(l => l === b[0]) && T.LEVELS[b[0]] ? T.LEVELS[b[0]].name : 'Mixed levels', q = L[k] ||= { n: 0, w: 0 }; q.n++; q.w += winners(r).includes(r.y); } return Object.entries(L);
}

// ---- games to carry on with ----
function going() {
  const S = T.S, out = [], ago = t => t ? when(t) === 'today' ? `today at ${new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : when(t) : '';
  if (self.Net) for (const [c, r] of Object.entries(S.rooms || {})) if (!r.x.done && Date.now() - r.at < T.DAY) out.push({ id: 'room ' + c, at: r.at, b: `Room ${c}`, s: `Round ${r.x.round} with ${list(r.x.names.filter((_, p) => r.x.ids?.[p] !== self.Net.me()))}`, w: ago(r.at) });
  if (!$('resume').hidden && S.solo) out.push({ id: 'solo', at: S.soloAt || 0, b: 'Game against bots', s: `Round ${S.solo.round} with ${list(S.solo.names.filter((_, p) => S.solo.levels[p]))}`, w: ago(S.soloAt) });
  if (!$('passBack').hidden) { try { const x = JSON.parse(localStorage.getItem('lowbehold-pass-game')); out.push({ id: 'pass', at: x.at || 0, b: 'Passing one phone', s: `Round ${x.round} with ${list(x.names)}`, w: ago(x.at) }); } catch { } }
  return out.sort((a, b) => b.at - a.at);
}
const resume = id => { if ($('dlg').open) $('dlg').close(); (id === 'solo' ? $('resume') : id === 'pass' ? $('passBack') : document.querySelector(`#rooms [data-room="${id.slice(5)}"]`))?.click(); };
function forget(id) {
  const S = T.S; if (id === 'solo') { if (S.game?.key === S.solo?.key) S.game = null; S.solo = null; } else if (id === 'pass') { localStorage.removeItem('lowbehold-pass-game'); if (S.game?.pass) S.game = null; } else { const c = id.slice(5); if (S.game?.online && S.room?.code === c) S.game = null; delete S.rooms?.[c]; if (S.room?.code === c) S.room = null; } T.save(); T.home();
}

// ---- the window ----
let tab = 'go', many = 30, sure = '';
const TABS = [['go', 'Keep playing'], ['done', 'Finished'], ['stats', 'Stats']], top = () => `<h2 id="dlgT">All games</h2><div class="tabs hTabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-h="tab" data-v="${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</div>`, close = '<button class="main" data-do="close">Close</button>', none = t => `<p class="hNone">${t}</p>`;
function show() { const y = $('dlg').scrollTop, was = $('dlg').querySelector('.hTabs') && $('dlg').dataset.h === tab; T.dialog(top() + ({ go: pageGo, done: pageDone, stats: pageStats })[tab]() + close); $('dlg').dataset.h = tab; if (was) $('dlg').scrollTop = y; }
const pageGo = () => going().map(g => `<div class="hGo"><button data-h="open" data-v="${esc(g.id)}"><b>${esc(g.b)}</b><small>${esc(g.s)}${g.w ? `, ${esc(g.w)}` : ''}</small></button><button data-h="forget" data-v="${esc(g.id)}" class="${sure === g.id ? 'sure' : ''}" aria-label="Remove ${esc(g.b)}">${sure === g.id ? 'Remove?' : '\u00d7'}</button></div>`).join('') || none('No games waiting. Start a new one from the home screen.');
function pageDone() {
  const all = read().reverse(); if (!all.length) return none('Finished games will show up here, with every round\u2019s scores.');
  return all.slice(0, many).map(r => { const t = totals(r), w = winners(r); return `<button class="hRow" data-h="game" data-v="${esc(r.k)}"><b>${esc(list([...w].sort((a, b) => (b === r.y) - (a === r.y)).map(p => seat(r, p))))} ${w.length > 1 ? 'tied' : 'won'}</b><small>${esc(when(r.t))}</small><span>${r.n.map((_, p) => p).sort((a, b) => t[a] - t[b]).map(p => `${esc(seat(r, p))}\u00a0${num(t[p])}`).join(', ')}</span></button>`; }).join('') + (all.length > many ? `<button data-h="more">Show more (${all.length - many} older)</button>` : '');
}
function pageGame(k) {
  const r = read().find(q => q.k === k); if (!r) return show(); const t = totals(r), w = winners(r), o = r.n.map((_, p) => p).sort((a, b) => t[a] - t[b]), run = r.n.map(() => [0]); for (const s of r.s) s.forEach((v, p) => run[p].push(run[p].at(-1) + v));
  const W = 380, H = 170, L = 38, all = run.flat(), hi = Math.max(10, ...all), lo = Math.min(0, ...all), step = [10, 20, 25, 50, 100, 200, 500, 1000].find(s => (hi - lo) / s <= 5) || 5000, a = Math.ceil(hi / step) * step, b = Math.floor(lo / step) * step, X = i => L + i * (W - L - 8) / r.s.length, Y = v => 8 + (a - v) * (H - 30) / (a - b); let grid = ''; for (let v = b; v <= a; v += step) grid += `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5dfe8"/><text x="${L - 6}" y="${Y(v) + 5}" text-anchor="end">${num(v)}</text>`;
  const every = Math.ceil(r.s.length / 10); for (let i = every; i <= r.s.length; i += every) grid += `<text x="${X(i)}" y="${H}" text-anchor="middle">${i}</text>`; const level = p => r.l[p] ? T.LEVELS[r.l[p]]?.name || 'Bot' : '';
  T.dialog(`<h2 id="dlgT">${esc(list([...w].sort((a, b) => (b === r.y) - (a === r.y)).map(p => seat(r, p))))} ${w.length > 1 ? 'tied' : 'won'}</h2><p>${new Date(r.t).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}. ${['Against bots', r.c ? `Room ${esc(r.c)}` : 'In a room', 'On one phone'][r.m]}${r.g && r.g !== 100 ? `, played to ${r.g}` : ''}${r.x ? ', with changed rules' : ''}.</p><svg class="hChart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Total points after each round">${grid}${o.map(p => `<polyline points="${run[p].map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${LINE[p]}" stroke-width="${p === r.y ? 4 : 2.4}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}</svg><div class="hWide"><table class="hTable"><thead><tr><th>Round</th>${o.map(p => `<th><i style="background:${LINE[p]}"></i>${esc(seat(r, p))}${level(p) ? `<small>${level(p)}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${r.s.map((s, i) => `<tr><td>${i + 1}</td>${o.map(p => `<td${s[p] === Math.min(...s) ? ' class="hBest"' : ''}>${num(s[p])}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><td>Total</td>${o.map(p => `<td>${num(t[p])}</td>`).join('')}</tr></tfoot></table></div><button class="main" data-h="back">Back</button>`); $('dlg').dataset.h = '';
}
const pct = (w, n) => `${Math.round(100 * w / n)}%`;
function pageStats() {
  const all = read(), P = tally(all), B = solo(all); if (!P.length && !B.length) return none('Stats start with your first finished game.'); let h = '';
  if (P.length) { const pick = (f, hi) => P.filter(q => q[f]).reduce((a, q) => !a || (hi ? q[f].v > a[f].v : q[f].v < a[f].v) ? q : a, null), best = pick('best'), worst = pick('worst', true), low = pick('low');
    h += `<h3 class="hH">Family and friends</h3><div class="hWide"><table class="hTable hTap"><thead><tr><th>Player</th><th>Games</th><th>Wins</th><th>Per round</th></tr></thead><tbody>${P.slice(0, 40).map(q => `<tr><td><button data-h="who" data-v="${esc(q.n)}">${esc(q.n)}</button></td><td>${q.games}</td><td>${q.wins} <small>(${pct(q.wins, q.games)})</small></td><td>${num((q.sum / q.rounds).toFixed(1))}</td></tr>`).join('')}</tbody></table></div><p class="hNote">Games with at least two people. Tap a name for head-to-head.</p><dl><div><dt>Best round</dt><dd>${esc(best.n)}, ${num(best.best.v)}</dd></div><div><dt>Worst round</dt><dd>${esc(worst.n)}, ${num(worst.worst.v)}</dd></div>${low ? `<div><dt>Lowest game to 100</dt><dd>${esc(low.n)}, ${num(low.low.v)}</dd></div>` : ''}</dl>`; }
  if (B.length) h += `<h3 class="hH">You against bots</h3><dl>${B.map(([k, q]) => `<div><dt>${k}</dt><dd>${q.w} of ${q.n} won</dd></div>`).join('')}</dl>`; return h;
}
function pageWho(n) {
  const q = tally(read()).find(p => p.n === n); if (!q) return show(); const you = q.n === 'You', V = [...q.vs.values()].sort((a, b) => b.w + b.l + b.d - a.w - a.l - a.d);
  T.dialog(`<h2 id="dlgT">${esc(q.n)}</h2><dl><div><dt>Games</dt><dd>${q.games}</dd></div><div><dt>Wins</dt><dd>${q.wins} (${pct(q.wins, q.games)})</dd></div><div><dt>Average round</dt><dd>${num((q.sum / q.rounds).toFixed(1))}</dd></div><div><dt>Best and worst round</dt><dd>${num(q.best.v)} and ${num(q.worst.v)}</dd></div></dl><h3 class="hH">Head-to-head</h3>${V.map(v => `<div class="hVs"><span><b>${esc(q.n)} ${v.w}</b><b>${esc(v.n)} ${v.l}</b></span><i><u style="width:${v.w + v.l ? 100 * v.w / (v.w + v.l) : 50}%"></u></i>${v.d ? `<small>${v.d} tied</small>` : ''}</div>`).join('')}<p class="hNote">Who finished lower in games ${you ? 'you' : 'they'} both played, whoever won overall.</p><button class="main" data-h="back">Back</button>`); $('dlg').dataset.h = '';
}
$('dlg').addEventListener('click', e => {
  const b = e.target.closest('[data-h]'); if (!b || b === $('dlg')) return; const k = b.dataset.h, v = b.dataset.v; if (k !== 'forget') sure = '';
  if (k === 'tab') { tab = v; many = 30; show(); } if (k === 'back') show(); if (k === 'more') { many += 60; show(); } if (k === 'game') pageGame(v); if (k === 'who') pageWho(v); if (k === 'open') resume(v); if (k === 'new') fresh(v);
  if (k === 'forget') { if (sure !== v) sure = v; else { sure = ''; forget(v); } show(); }
});

// ---- a new game takes the place of an unfinished one of the same kind, so ask first ----
let sureNew = false; const begun = x => x?.g && !x.done && (x.round > 1 || x.g.turns > 0);
document.addEventListener('click', e => {
  const b = e.target.closest?.('#start,[data-pass="go"]'); if (!b || b.disabled) return; if (sureNew) { sureNew = false; return; } const one = b.id !== 'start'; let x = null; try { x = one ? $('passBack').hidden ? null : JSON.parse(localStorage.getItem('lowbehold-pass-game')) : $('resume').hidden ? null : T.S.solo; } catch { } if (!begun(x)) return;
  e.stopPropagation(); e.preventDefault(); T.dialog(`<h2 id="dlgT">You have a game going</h2><p>Round ${x.round} with ${esc(list(x.names.filter((_, p) => one || x.levels[p])))}. Starting a new one replaces it.</p><button class="main" data-h="open" data-v="${one ? 'pass' : 'solo'}">Keep playing it</button><button data-h="new" data-v="${b.id || 'go'}">Start a new game</button><button data-do="close">Cancel</button>`);
}, true);
const fresh = v => { sureNew = true; if (v === 'start') { $('dlg').close(); $('start').click(); } else { $('pass').click(); $('dlg').querySelector('[data-pass="go"]').click(); } sureNew = false; };

// ---- on the home screen: the latest game to carry on with, and the way in ----
const css = document.createElement('style'); css.textContent = `#home .go>#rooms,#home .go>#resume,#home .go>#passBack{display:none}#home .go>#latest,#home .go>#games{grid-column:1/-1}#latest,.hGo>button:first-child{display:grid;gap:2px;overflow:hidden}#latest{background:#fff;color:var(--dark)}#latest[hidden]{display:none}#latest small,.hGo small{font-weight:500;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tabs.hTabs{grid-template-columns:repeat(3,1fr);margin:12px 0 6px}.hTabs button{padding:6px 4px}.hNone{padding:26px 6px;text-align:center}.hGo{display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:8px}.hGo button{margin:0;min-width:48px;padding-inline:14px}.hGo>button:first-child{text-align:left}.hGo .sure{background:#c0392b;color:#fff}.hRow{display:grid!important;grid-template-columns:1fr auto;gap:2px 10px;text-align:left;margin-top:8px!important}.hRow small,.hRow span{font-weight:500;font-size:15px}.hRow span{grid-column:1/-1}
.hWide{overflow-x:auto;margin-top:8px}.hTable{width:100%;border-collapse:collapse;font-size:15px;font-variant-numeric:tabular-nums}.hTable :is(th,td){padding:7px 6px;text-align:right;border-top:1px solid #dfe8ef;white-space:nowrap}.hTable thead :is(th){border:0;font-size:15px}.hTable :is(th,td):first-child{text-align:left}.hTable td small{font-size:14px}@media(max-width:359px){.hTap td small{font-size:12px!important}#dlg .hTap :is(th,td){font-size:14px;padding-inline:3px}}.hTable th small{display:block;font-weight:500;font-size:14px}.hTable th i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}.hTable .hBest{font-weight:800;color:#17704a}.hTable tfoot td{font-weight:800}.hTable td button{margin:0;min-height:40px;padding:4px 10px;width:auto;max-width:112px;overflow:hidden;text-overflow:ellipsis}.hTap :is(th,td){padding-inline:4px}.hTap :is(th,td):first-child{padding-left:0}
.hH{font:600 20px/1.1 Fredoka,sans-serif;margin:18px 0 6px}.hNote{font-size:15px;margin-top:8px}.hChart{width:100%;overflow:visible;display:block;margin-top:12px}.hChart text{font:600 16px Nunito,sans-serif;fill:#4b6072}.hVs{margin-top:12px}.hVs span{display:flex;justify-content:space-between}.hVs i{display:block;height:12px;border-radius:6px;background:#d9581f;overflow:hidden;margin-top:4px}.hVs u{display:block;height:100%;background:#1c63a8}.hVs small{font-size:15px}`; document.head.append(css);
const latest = document.createElement('button'), games = document.createElement('button'); latest.id = 'latest'; latest.hidden = true; games.id = 'games'; games.textContent = 'All games and stats'; $('start').after(latest); $('rules1').after(games); games.onclick = () => { sure = ''; many = 30; tab = going().length ? 'go' : 'done'; show(); }; let drawn = '';
function home() {
  if ($('home').hidden) return; for (const [c, r] of Object.entries(T.S.rooms || {})) if (r?.x?.done) { const me = r.x.ids?.indexOf(self.Net?.me()); if (me >= 0) add(r.x, me, r.at); }
  if (T.S.solo?.done) add(T.S.solo, 0, T.S.soloAt); try { const x = JSON.parse(localStorage.getItem('lowbehold-pass-game')); if (x?.done) add(x, -1, x.at); } catch { }
  const g = going()[0], h = g ? `<b>Continue: ${esc(g.b)}</b><small>${esc(g.s)}${g.w ? `, ${esc(g.w)}` : ''}</small>` : ''; if (h !== drawn) { drawn = h; latest.innerHTML = h; latest.hidden = !g; } latest.onclick = () => g && resume(g.id);
}
let due = 0; const soon = () => { clearTimeout(due); due = setTimeout(home); }; new MutationObserver(soon).observe($('home'), { attributes: true, attributeFilter: ['hidden'] }); new MutationObserver(soon).observe($('rooms'), { childList: true }); for (const id of ['resume', 'passBack']) new MutationObserver(soon).observe($(id), { attributes: true, attributeFilter: ['hidden'], childList: true }); addEventListener('load', home); home();
}
