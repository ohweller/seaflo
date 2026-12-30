// daily.js - the daily deal: one round against two Expert bots, dealt from the date, so everyone gets the same cards that day.
// Par is what Expert scores in your seat with the same deal. The first try counts, and it is kept on this device.
{
const T = self.Table, $ = id => document.getElementById(id), KEY = 'lowbehold-daily', num = v => String(v).replace('-', '\u2212'), LINK = 'https://ohweller.github.io/seaflo/';
const day = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, date = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }, name = (s, o = { month: 'long', day: 'numeric' }) => date(s).toLocaleDateString(undefined, o);
const before = s => { const d = date(s); d.setDate(d.getDate() - 1); return day(+d); };
const whole = x => { try { const g = x.g; return typeof x.daily === 'string' && x.setup && [x.names, x.levels, x.totals, g.boards].every(a => a.length === 3) && x.totals.every(Number.isFinite) && x.round === 1 && [0, 1, 2].includes(g.turn) && Array.isArray(g.deck) && g.pile.length > 0 && g.boards.every(b => [b.card, b.see, b.id].every(a => Array.isArray(a) && a.length === 24)); } catch { return false; } }; // a save that can be opened
function read() { try { const x = JSON.parse(localStorage.getItem(KEY)) || {}, log = {}; for (const [k, v] of Object.entries(x.log || {})) if (/^\d{4}-\d\d-\d\d$/.test(k) && Array.isArray(v) && v.every(Number.isInteger)) log[k] = v; return { log, game: whole(x.game) ? x.game : null }; } catch { return { log: {}, game: null }; } }
const write = x => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { } };
function rand(text) { let h = 2166136261; for (const c of 'seaflo ' + text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const first = d => Math.floor(rand(d + ' first')() * 3), today = () => { const { game } = read(); return game?.daily === day() && !game.done ? game : null; };
function par(d) { const g = Rules.deal(3, first(d), rand(d)); let n = 0; while (!g.over && n++ < 400) playTurn(g, 0); return g.score[0]; }
const against = (s, p) => s === p ? 'right on par' : `${Math.abs(s - p)} ${s < p ? 'under' : 'over'} par`, points = s => `${num(s)} ${Math.abs(s) === 1 ? 'point' : 'points'}`;
function streak(log) { let d = day(), n = 0; if (!log[d]) d = before(d); while (log[d]) { n++; d = before(d); } return n; }
self.Daily = { rand };

// ---- the window ----
function show() {
  const d = day(), { log } = read(), mine = log[d], run = streak(log), days = Object.keys(log).sort().reverse().filter(k => k !== d).slice(0, 7), chip = run > 1 ? `<p class="hNote">${run} days in a row.</p>` : '';
  T.dialog(`<h2 id="dlgT">Daily deal</h2>${mine ? `<p>${name(d)}. A new one comes tomorrow.</p><p class="dBig"><b>${points(mine[0])}</b><span>${against(mine[0], mine[1])}</span></p>${chip}<button class="main" data-day="share" data-v="${d}">Share my score</button>`
    : `<p><b>${name(d)}.</b> Everyone gets the same cards today. Play one round against two Expert bots. Your first try counts.</p><p>Par is what Expert would score with your cards.</p>${chip}<button class="main" data-day="play" data-v="${d}">Play today\u2019s deal</button>`}${days.length ? `<dl>${days.map(k => `<div><dt>${name(k, { weekday: 'short', month: 'short', day: 'numeric' })}</dt><dd>${num(log[k][0])}, ${against(...log[k])}</dd></div>`).join('')}</dl>` : ''}<button data-do="close">Close</button>`);
}
function play() { const d = day(), x = read(); if (x.log[d]) return show(); T.sit(0); T.deal0({ names: ['You', T.NAMES[1], T.NAMES[2]], levels: [null, 'expert', 'expert'], setup: { ...HOUSE, target: 0 }, starter: first(d), daily: d }); }
async function share(b) {
  const d = b.dataset.v, r = read().log[d]; if (!r) return; const text = `SeaFlo daily deal, ${name(d, { month: 'short', day: 'numeric' })}: ${points(r[0])}, ${against(...r)}`;
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ text, url: LINK }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${LINK}`); b.textContent = 'Copied, ready to paste'; } catch { b.textContent = 'Couldn\u2019t copy it here'; }
}
$('dlg').addEventListener('click', e => { const b = e.target.closest('[data-day]'), k = b?.dataset.day; if (k === 'play') b.dataset.v === day() ? play() : show(); if (k === 'share') share(b); });

// ---- while one is being played: keep it apart from other games, and note the score once ----
let kept = ''; const at = () => { const x = T.S.game; return x?.daily && !$('game').hidden ? x : null; };
function watch() {
  const x = at(); if (!x) return; if (T.S.last !== x.key + x.round) T.S.last = x.key + x.round; // not part of the record against bots
  const tag = x.key + x.v + x.done; if (tag === kept) return; kept = tag; const all = read(); if (x.done && !all.log[x.daily]) { all.log[x.daily] = [x.totals[0], par(x.daily)]; const old = Object.keys(all.log).sort().slice(0, -400); for (const k of old) delete all.log[k]; } all.game = x.done ? null : x; write(all);
}
setInterval(watch, 150);
function dress() { // the result, in this game's own words
  const x = at(), d = $('dlg'), b = d.querySelector('[data-do="again"]'); if (!x?.done || !b) return; watch(); const r = read().log[x.daily]; if (!r) return;
  d.querySelector('h2').textContent = points(r[0]); const p = document.createElement('p'); p.innerHTML = `<b>${against(...r)[0].toUpperCase() + against(...r).slice(1)}.</b> Daily deal, ${name(x.daily)}.`; d.querySelector('h2').after(p);
  b.removeAttribute('data-do'); b.dataset.day = 'share'; b.dataset.v = x.daily; b.textContent = 'Share my score'; for (const q of d.querySelectorAll('p')) if (/^You've won \d/.test(q.textContent)) q.remove(); for (const q of d.querySelectorAll('[data-do="home"]')) q.textContent = 'Home';
}
new MutationObserver(dress).observe($('dlg'), { childList: true });

// ---- the way in ----
const css = document.createElement('style'); css.textContent = '#daily{display:flex;align-items:center;justify-content:center;gap:8px}#daily i{width:10px;height:10px;border-radius:50%;background:var(--sun)}#home .go>#games{grid-column:auto}.dBig{display:grid;justify-items:center;background:var(--tint);border-radius:14px;padding:14px;margin-top:12px}.dBig b{font:600 34px/1.1 Fredoka,sans-serif}'; document.head.append(css);
const way = document.createElement('button'); way.id = 'daily'; way.onclick = () => { const g = today(); if (!g) return show(); try { T.enter(g, 0); } catch { write({ ...read(), game: null }); T.home(); show(); } }; $('games').before(way); $('games').textContent = 'Games and stats';
const label = () => { if ($('home').hidden) return; const left = !read().log[day()], t = `${today() ? 'Finish daily deal' : 'Daily deal'}${left ? '<i role="img" aria-label="not played yet"></i>' : ''}`; if (way.dataset.t !== t) { way.dataset.t = t; way.innerHTML = t; } };
new MutationObserver(label).observe($('home'), { attributes: true, attributeFilter: ['hidden'] }); document.addEventListener('visibilitychange', label); label();
}
