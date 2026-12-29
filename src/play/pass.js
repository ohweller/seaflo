// pass.js - one phone passed around the table. It only uses what play.js offers other files (self.Table) and changes nothing in it.
{
const T = self.Table, $ = id => document.getElementById(id), KEY = 'lowbehold-pass', GAME = 'lowbehold-pass-game', MOST = 8, esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const tidyName = s => String(s || '').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').replace(/'/g, '\u2019').trim().slice(0, 12);
let seats = [{ n: '', l: null }, { n: '', l: null }]; try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s) && s.length > 1 && s.length <= MOST) seats = s.map(p => ({ n: tidyName(p?.n), l: Object.hasOwn(T.LEVELS, p?.l) ? p.l : null })); } catch { }
const mine = () => { const x = T.S.game; return x?.pass && !x.online && !$('game').hidden ? x : null; }, hold = x => x.names[T.me];

// ---- who is playing ----
const label = (p, i) => tidyName(p.n) || (p.l ? T.NAMES[i % (T.NAMES.length - 1) + 1] : `Player ${i + 1}`);
function setup() {
  const people = seats.filter(p => !p.l).length;
  T.dialog(`<h2 id="dlgT">Pass one phone around</h2><p>Everyone plays on this phone. Pass it on when your turn ends.</p>${seats.map((p, i) => `<div class="seatRow"><input data-pn="${i}" value="${esc(p.n)}" placeholder="${esc(label({ l: p.l }, i))}" maxlength="12" autocomplete="off" spellcheck="false" aria-label="Name of player ${i + 1}"><select data-pl="${i}" aria-label="Player ${i + 1}: person or bot"><option value="">Person</option>${Object.entries(T.LEVELS).map(([k, v]) => `<option value="${k}"${k === p.l ? ' selected' : ''}>${v.name} bot</option>`).join('')}</select><button data-pass="less" data-i="${i}" aria-label="Remove player ${i + 1}" ${seats.length < 3 ? 'disabled' : ''}>\u00d7</button></div>`).join('')}${seats.length < MOST ? '<button data-pass="more">Add a player</button>' : ''}<button class="main" data-pass="go" ${people < 2 ? 'disabled style="opacity:.5"' : ''}>${people < 2 ? 'Needs two people' : 'Start the game'}</button><button data-do="close">Cancel</button>`);
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(seats)); } catch { } };
function begin() {
  const names = seats.map(label).map((n, i, all) => all.indexOf(n) < i ? `${n.slice(0, 10)} ${i + 1}` : n); // two people with the same name
  keep(); T.sit(seats.findIndex(p => !p.l)); T.deal0({ names, levels: seats.map(p => p.l), pass: true });
}
$('dlg').addEventListener('input', e => { const i = e.target.dataset?.pn; if (i !== undefined) { seats[i].n = tidyName(e.target.value); keep(); } });
$('dlg').addEventListener('change', e => { const i = e.target.dataset?.pl; if (i !== undefined) { seats[i].l = e.target.value || null; keep(); setup(); } });
$('dlg').addEventListener('click', e => {
  const b = e.target.closest('[data-pass]'), k = b?.dataset.pass; if (!k || b.disabled) return;
  if (k === 'more') { seats.push({ n: '', l: null }); setup(); } if (k === 'less') { seats.splice(+b.dataset.i, 1); setup(); } if (k === 'go') begin();
  if (k === 'take') { const x = mine(), p = next(x); if (x && p >= 0) T.enter(x, p); }
});
document.addEventListener('click', e => { // Play again: the same people, not a new game against bots
  const x = mine(); if (!x || !e.target.closest?.('[data-do="again"]')) return; e.stopPropagation(); e.preventDefault(); T.deal0({ names: x.names, levels: x.levels, setup: x.setup, pass: true });
}, true);

// ---- passing it on ----
function next(x) { // the person the table is waiting for, if they aren't holding the phone
  if (!x || x.g.over) return -1; const g = x.g, said = $('msg').querySelector('b')?.textContent || '';
  if (said === 'Waiting for the others') return x.levels.findIndex((l, p) => !l && p !== T.me && !g.turns && g.boards[p].see.filter(v => v !== HIDDEN).length < Rules.starts(g.extra?.[p]));
  return g.turn !== T.me && !x.levels[g.turn] && said === `${x.names[g.turn]} is playing` ? g.turn : -1; // said only once the last move has been shown
}
let kept = '';
setInterval(() => {
  const x = mine(); if (!x || document.hidden) return; const S = T.S, tag = x.key + x.round; if (S.last !== tag) S.last = tag; // these games don't count towards anyone's wins against bots
  if (kept !== tag + x.v) { kept = tag + x.v; try { localStorage.setItem(GAME, JSON.stringify({ ...x, at: Date.now() })); } catch { } } // its own copy, so other games don't replace it
  const p = next(x); if (p < 0 || $('dlg').open || $('lb').open) return; const g = x.g, flip = !g.turns && g.boards[p].see.filter(v => v !== HIDDEN).length < Rules.starts(g.extra?.[p]);
  T.dialog(`<h2 id="dlgT">Pass the phone to ${esc(x.names[p])}</h2><p>${flip ? 'Time to flip your starting cards.' : g.ender >= 0 ? `${esc(x.names[g.ender])} went out, so this is ${esc(x.names[p])}\u2019s last turn.` : `It\u2019s ${esc(x.names[p])}\u2019s turn.`}</p><button class="main" data-pass="take">I\u2019m ${esc(x.names[p])}</button>`);
}, 120);

// ---- names instead of "You", since the phone changes hands ----
const YOU = /\bYou\b(?=$|,| won| went| set| and | with| tied)/g; let own = null;
function rename() {
  const x = mine(), head = $('me').querySelector('p b, b'); if (head) { if (own === null) own = head.textContent; const t = x ? hold(x) : own; if (head.textContent !== t) head.textContent = t; } if (!x) return;
  for (const el of [$('totals'), $('lb'), $('last'), $('msg'), ...(x.g.over ? [$('dlg')] : [])]) { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (n.data.includes('You')) { const t = n.data.replace(YOU, hold(x)); if (t !== n.data) n.data = t; } }
  if (x.g.over) for (const p of $('dlg').querySelectorAll('p')) if (/^You've won \d/.test(p.textContent)) p.remove();
}
new MutationObserver(rename).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });

// ---- the way in ----
const css = document.createElement('style'); css.textContent = '.seatRow{display:grid;grid-template-columns:1fr 1fr 44px;gap:8px;margin-top:10px}.seatRow>*{margin:0!important;min-width:0;width:100%}.seatRow button{padding:0;font-size:22px}#dlg .seatRow button:disabled{opacity:.35}#home .go>#pass~#rules1{grid-column:auto}#home .go>#passBack{grid-column:1/-1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dlg .seatRow select{font:700 16px Nunito,sans-serif;min-height:46px;border:0;border-radius:14px;padding:8px 6px 8px 12px;background:var(--tint);color:var(--dark)}'; document.head.append(css);
const way = document.createElement('button'); way.id = 'pass'; way.textContent = 'Pass one phone'; way.onclick = setup; $('tips').after(way);
const back = document.createElement('button'); back.id = 'passBack'; back.hidden = true; $('resume').after(back); const saved = () => { try { const x = JSON.parse(localStorage.getItem(GAME)); return x?.pass && !x.done && Array.isArray(x.names) && Array.isArray(x.levels) && x.g?.boards?.length === x.names.length ? x : null; } catch { return null; } };
const offer = () => { const x = $('home').hidden ? null : saved(); if (back.hidden !== !x) back.hidden = !x; const t = x ? `Continue with ${x.names.filter((_, p) => !x.levels[p]).join(', ')}` : ''; if (back.textContent !== t) back.textContent = t; };
back.onclick = () => { const x = saved(); if (x) T.enter(x, Math.max(0, x.levels.findIndex(l => !l))); }; new MutationObserver(offer).observe($('home'), { attributes: true, attributeFilter: ['hidden'] }); offer();
if (T.S.live && T.S.game?.pass && !location.hash) addEventListener('load', () => { const x = T.S.game; if (x?.pass && !x.done && !self.Net?.on && $('game').hidden) T.enter(x, T.me); }); // refreshed mid-game: straight back to the table
}
