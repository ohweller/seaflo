// net.js - playing with friends. One device hosts and passes moves on; the room code finds it (PeerJS, WebRTC).
{
const T = self.Table, $ = id => document.getElementById(id), S = () => T.S, ABC = 'BCDFGHJKLMNPQRSTVWXZ', OPTS = self.PEER_OPTS || {};
const clean = s => String(s || '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/'/g, '\u2019').trim().slice(0, 12), LINK = c => location.href.split('#')[0] + '#' + c;
let peer = null, conns = [], host = null, room = null, lobby = [], code = '', beat = 0, lock = null, note = '', bots = []; // the level of each bot in my room
const me = () => { let i = null; try { i = localStorage.getItem('lowbehold-me') || Math.random().toString(36).slice(2); localStorage.setItem('lowbehold-me', i); } catch {} return i || (self._me ||= Math.random().toString(36).slice(2)); };
const myName = () => { try { return clean(localStorage.getItem('lowbehold-name')); } catch { return ''; } }, setName = n => { try { localStorage.setItem('lowbehold-name', n); } catch {} };
const BUILD = 0/*BUILD*/; let hostB; // which version each phone runs, so an old page can be told to refresh
const put = (c, m) => { try { if (c?.open) c.send(JSON.stringify(m.t === 'hi' || m.t === 'lobby' || m.t === 'start' ? { ...m, b: BUILD } : m)); } catch {} }, all = (m, but) => conns.forEach(c => c !== but && put(c, m));
const read = raw => { try { const m = typeof raw === 'string' && raw.length < 2e5 && !/[<>&]|\\u00(3c|3e|26)/i.test(raw) ? JSON.parse(raw) : null; return m && typeof m === 'object' ? m : null; } catch { return null; } }; // friends' data is never trusted as page code
const list = (v, n, f = Number.isFinite) => Array.isArray(v) && (n === undefined || v.length === n) && v.every(f), whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
function sound(x) { // is this really a game? anything else could freeze or break the table
  const s = x?.setup, g = x?.g, n = x?.names?.length; if (!s || !g || !whole(n, 2, 8) || !whole(s.rows, 2, 6) || !whole(s.cols, 4, 8) || !whole(s.flips, 0, 6) || ![1, 2].includes(s.swaps) || ![3, 4].includes(s.set) || !['both', 'rows', 'cols'].includes(s.match) || ![1, 2].includes(s.last) || !Number.isFinite(s.target)) return false;
  const size = s.rows * s.cols, card = v => whole(v, -2, 12); if (typeof x.key !== 'string' || !whole(x.v, 0, 9e5) || !whole(x.e || 0, 0, 9e5) || !whole(x.host || 0, 0, n - 1) || !whole(x.n || 0, 0, 9e5) || !whole(x.round, 0, 9e5) || !whole(x.starter, 0, n - 1) || !list(x.names, n, v => typeof v === 'string') || !list(x.totals, n) || !list(x.levels, n, l => l === null || Object.hasOwn(T.LEVELS, l)) || !list(x.ids, n, i => i === null || typeof i === 'string')) return false;
  if (!list(g.boards, n, b => list(b?.card, size) && list(b.see, size, v => card(v) || v === 20 || v === 30) && list(b.id, size)) || !list(g.deck, undefined, card) || !list(g.pile, undefined, card) || !whole(g.turn, 0, n - 1) || !whole(g.ender, -1, n - 1) || (g.over && (!list(g.score, n) || !list(g.raw, n)))) return false;
  const t = x.turn, maybe = f => v => v === undefined || v === null || f(v), flags = v => Array.isArray(v) && v.length <= n; // the fun twists and the round graph
  if (!['depth', 'charges', 'puffer', 'puffs', 'crab', 'whirl', 'catch', 'dive', 'ring'].every(k => maybe(v => whole(v, 0, 12))(s[k])) || (t && (!['take', 'place', 'second', 'sets', 'dive'].includes(t.phase) || !maybe(card)(t.hand))) || !maybe(v => list(v, undefined, r => list(r, n)))(x.past) || !maybe(v => list(v, undefined, r => list(r, n, c => list(c, 2))))(g.track)) return false;
  if (![g.extra, g.crab, g.grabbed, g.sets, g.charged, g.stung].every(maybe(flags)) || !maybe(v => whole(v, 0, n * 12 + 1))(g.count) || !maybe(v => whole(v, 0, n - 1))(g.by) || !maybe(v => list([].concat(v), undefined, card))(g.free)) return false;
  x.names = x.names.map(clean); return true;
}
const film = f => list(f, undefined, s => s && typeof s === 'object' && Object.entries(s).every(([k, v]) => k === 'do' ? typeof v === 'string' : [].concat(v).flat(3).every(q => q === null || typeof q === 'number' || typeof q === 'boolean'))) && f.length < 60, // steps are numbers only: they are drawn on the page
  keepSeats = (x, to) => Object.assign(to, { setup: x.setup, names: x.names, levels: x.levels, ids: x.ids, host: x.host }), // who sits where is the host's to say
  seats = v => Array.isArray(v) ? v.filter(p => whole(p, 0, 7)) : [];
const safe = f => raw => { const m = read(raw); if (!m || m.x && !sound(m.x) || m.film && !film(m.film)) return; try { f(m); } catch (e) { console.log('ignored a bad message', e.message); } };
const awake = async () => { try { lock?.release?.(); lock = await navigator.wakeLock?.request('screen'); } catch {} };

const Net = self.Net = {
  on: false, host: false, away: [], slow: [], me: () => me(),
  picks(is) { put(room, { t: 'pick', is }); },
  wave(i) { if (Net.host) all({ t: 'wave', p: T.me, i }); else put(room, { t: 'wave', i }); }, // a reaction
  send(m) { m = JSON.parse(JSON.stringify(m)); Net.host ? all(m) : put(room, m); },
  start(x) { conns.forEach(c => { const seat = x.ids?.indexOf(c.who); if (seat >= 0 && seat !== T.me) put(c, { t: 'start', x, seat }); }); },
  leave() { if (!Net.on && !peer) return; Net.on = Net.host = false; Net.away = []; Net.slow = []; clearInterval(beat); peer?.destroy(); peer = room = null; conns = []; lock?.release?.(); status(''); $('dlg').close(); },
  resume(c) { // back into the game straight away, then reconnect behind it
    const s = S(), r = c ? { code: c } : s.room, old = c && s.rooms?.[c]; if (!r) return; if (r.lobby) { if (r.host && Array.isArray(r.bots) && !lobby.length) bots = r.bots.filter(l => Object.hasOwn(T.LEVELS, l)).slice(0, 7); return r.host ? openRoom(r.code, 'lobby') : join(r.code); }
    if (old) s.game = old.x; const x = s.game, seat = x?.ids?.indexOf(me()) ?? -1; s.room = { code: r.code }; if (seat < 0) return join(r.code);
    if (seat === (x.host || 0)) return openRoom(r.code, 'game'); join(r.code, true); lost = Date.now() - 5000; T.enter(x, seat); status('Reconnecting\u2026');
  },
};
const mySeat = () => S().game?.ids?.indexOf(me()) ?? -1;
function takeOver() { const x = T.truth(); if (x !== S().game) T.enter(x, mySeat()); // skip the rest of any film, or its older state would come back
  x.e = (x.e || 0) + 1; x.host = mySeat(); x.v++; Net.host = true; Net.away = []; T.save(); }
let said = '';
const status = t => { said = t; const s = t || (outdated() ? 'Tap to update' : laggards()); if ($('net').textContent !== s) $('net').textContent = s; };
const outdated = () => Net.on && (Net.host ? conns.some(c => c.b > BUILD) : hostB > BUILD), laggards = () => { const x = S().game, p = Net.host && x?.ids ? conns.filter(c => c.who && c.b < BUILD).map(c => x.names[x.ids.indexOf(c.who)]).filter(Boolean) : []; return p.length ? `${p.join(', ')}: refresh needed` : ''; };
$('net').addEventListener('click', () => { if (!said && outdated()) { T.save(); location.reload(); } });
const UPDATE = '<p><b>A newer version is ready.</b> You\u2019ll come straight back to this room.</p><button data-net="fresh">Update now</button>';
function whoIsAway() { const x = S().game; if (!Net.host || !x?.ids) return; const a = x.ids.map((id, p) => id && p !== T.me && !conns.some(c => c.open && c.who === id) ? p : -1).filter(p => p >= 0); if (a.join() === Net.away.join()) return; Net.away = a; all({ t: 'away', a }); refresh(); }
function refresh() { const x = S().game, p = x?.g?.turn; if (!x?.online || $('game').hidden) return; if (Net.host && !x.g.over && !x.levels[p] && !T.playing) { if (!document.getElementById('fly')) T.begin(); } else T.show(); }

// ---- hosting ----
function openRoom(want, again) { // again: 'lobby' or 'game' when the room already exists
  code = want || Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); Net.leave(); note = 'Opening the room\u2026'; if (again !== 'lobby' || !lobby.length) lobby = [{ id: me(), name: myName() }]; Net.on = true; Net.host = again !== 'game' || mySeat() === (S().game.host || 0); awake(); let was = false;
  if (again === 'game') { if ($('game').hidden) T.enter(S().game, mySeat()); lost = Date.now() - 6000; /* time to open before trying again */ status('Reconnecting\u2026'); }
  const p = peer = new Peer('lowbehold-' + code, { token: me(), ...OPTS }); if (again !== 'game') drawLobby(); // the token lets this device take its own code back at once
  p.on('open', () => { was = true; status(''); if (again === 'game' && !Net.host) takeOver(); note = ''; if ($('game').hidden) { S().room = { code, host: true, lobby: true, at: Date.now(), bots: [...bots] }; T.save(); drawLobby(); } else { S().room = { code, host: true }; T.save(); whoIsAway(); T.begin(); } });
  p.on('disconnected', () => { if (peer !== p) return; if (was) status('Reconnecting\u2026'); setTimeout(() => peer === p && !p.destroyed && p.disconnected && p.reconnect(), 1500); });
  p.on('error', e => { console.log('room', e.type, e.message); if (peer !== p) return; if (e.type === 'unavailable-id') { if (!again && !was) return openRoom(); if (!$('game').hidden) { join(code, true); lost = Date.now() - 8000; return; } return setTimeout(() => peer === p && p.disconnected && (p.destroyed ? openRoom(code, $('game').hidden ? 'lobby' : 'game') : p.reconnect()), 3000); } if (!p.open) { note = 'Can\u2019t reach the room service. Check your internet.'; if ($('game').hidden) drawLobby(); } });
  p.on('connection', c => {
    c.seen = Date.now(); c.on('close', () => drop(c)); c.on('error', () => drop(c));
    c.on('data', safe(m => {
      c.seen = Date.now(); if (m.t === 'hi') { c.b = m.b | 0; hello(c, m); status(said); }
      else if (m.t === 'pong') c.rtt = Date.now() - m.at;
      else if (m.t === 'wave') { const p = S().game?.ids?.indexOf(c.who); if (p >= 0 && Number.isInteger(m.i) && m.i >= 0 && m.i < React.count && Date.now() - (c.waved || 0) > 700) { c.waved = Date.now(); React.show(p, m.i); all({ t: 'wave', p, i: m.i }, c); } }
      else if (m.t === 'pick') { const seat = S().game?.ids?.indexOf(c.who); if (seat >= 0 && Array.isArray(m.is) && !$('game').hidden) T.flip(seat, m.is.filter(Number.isInteger).slice(0, 48)); }
      else if (m.t === 'play') { const x = T.truth(), seat = x?.ids?.indexOf(c.who); if (!(seat >= 0) || !m.x?.g) return; if (m.p === seat && x.g.turn === seat && Array.isArray(m.film) && m.x.key === x.key && T.age(m.x) === T.age(x) + 1 && T.heard({ ...m, x: keepSeats(x, m.x) })) all(m, c); else put(c, { t: 'start', x, seat, back: true, force: true }); }
    }));
  });
  beats();
}
function hello(c, m, n = 0) { // someone connects, comes back, or asks for a seat
  if (!Net.host || !c.open) return; c.who = String(m.id).slice(0, 40); const twin = conns.find(o => o !== c && o.who === c.who); if (twin) { put(twin, { t: 'no', why: 'This game is open in another tab or window.', twin: true }); conns = conns.filter(o => o !== twin); setTimeout(() => twin.close(), 500); } if (!conns.includes(c)) conns.push(c);
  let x = T.truth(); if (x?.online && !$('game').hidden && m.x && m.x.key !== x.key && (m.x.n || 0) > (x.n || 0) && m.x.ids.includes(me()) && m.x.ids.includes(c.who)) { const seat = m.x.ids.indexOf(me()); x = m.x; x.host = seat; x.e = (x.e || 0) + 1; x.v++; m.x = null; T.enter(x, seat); Net.start(x); } // they started a new game while I was gone
  const on = x?.online && !$('game').hidden, later = () => n < 100 && setTimeout(() => conns.includes(c) && hello(c, m, n + 1), 250); let seat = on ? x.ids.indexOf(c.who) : -1; if (seat === T.me) seat = -1;
  if (seat >= 0 && x.levels[seat]) { if (T.playing || x.g.turn === seat && !x.g.over) return later(); x.levels[seat] = null; T.tell(seat, []); T.show(); m.x = null; m.lost = true; } // the bot gives the seat back after its turn
  if (on && seat < 0) { // a new device: let them pick up a free seat
    const free = x.names.map((nm, p) => ({ p, nm, bot: !!x.levels[p] })).filter(q => q.p !== T.me && (q.bot || !conns.some(o => o !== c && o.open && o.who === x.ids[q.p]))), q = free.find(q => q.p === m.seat);
    if (!q) return put(c, { t: 'seats', free, gone: m.seat !== undefined }); if (T.playing || q.bot && x.g.turn === q.p && !x.g.over) return later(); x.ids[q.p] = c.who; if (q.bot) { x.levels[q.p] = null; x.names[q.p] = clean(m.name) || q.nm; } seat = q.p; T.tell(seat, []); T.show(); m.x = null;
  }
  if (seat >= 0) {
    if (m.x && m.x.key === x.key && T.age(m.x) > T.age(x)) { const x2 = m.x; if ((x2.host || 0) !== T.me) { x2.e = (x2.e || 0) + 1; x2.host = T.me; } else if (JSON.stringify([x2.ids, x2.levels]) !== JSON.stringify([x.ids, x.levels])) { keepSeats(x, x2); x2.v++; } if (T.heard({ p: seat, film: [], x: x2 })) all({ t: 'play', p: seat, film: [], x: x2 }); } // they moved while cut off, or played on under another host
    else put(c, { t: 'start', x, seat, back: true, force: !!m.lost || !!m.x && JSON.stringify(m.x.g) !== JSON.stringify(x.g) });
    put(c, { t: 'away', a: Net.away }); return whoIsAway();
  }
  if (lobby.length + bots.length > 7 && !lobby.some(l => l.id === c.who)) return put(c, { t: 'no', why: 'That room is full.' });
  const old = lobby.find(l => l.id === c.who), base = clean(m.name) || 'Friend'; let nm = base; for (let k = 2; lobby.some(l => l !== old && l.name === nm); k++) nm = `${base.slice(0, 10)} ${k}`; if (old) old.name = nm; else lobby.push({ id: c.who, name: nm }); drawLobby();
}
function drop(c) { if (!conns.includes(c)) return; conns = conns.filter(o => o !== c); try { c.close(); } catch {} if ($('game').hidden) { lobby = lobby.filter(l => l.id === me() || l.id !== c.who); drawLobby(); } else whoIsAway(); }
function drawLobby() {
  if (!Net.host) return; if (S().room?.lobby && S().room.code === code) { S().room.bots = [...bots]; T.save(); } all({ t: 'lobby', names: lobby.map(l => l.name), bots: bots.map((l, i) => [T.botName(i), T.LEVELS[l].name]) });
  T.dialog(`<h2 id="dlgT">Your room</h2>${note ? `<p>${note}</p>` : `<p>Friends open the link, or tap Play with friends and type this code:</p><p id="code">${code}</p><button data-net="share">Send the link</button>`}<div style="margin-top:12px">${lobby.map((l, i) => `<div class="who"><b>${l.name}</b><span>${!i ? 'You, the host' : conns.some(c => c.who === l.id && c.b < BUILD) ? 'Needs to refresh' : 'Joined'}</span></div>`).join('')}</div>${outdated() ? UPDATE : ''}${bots.map((l, i) => `<div class="who bot"><b>${T.botName(i)}</b><select data-lb="${i}" aria-label="${T.botName(i)}: level">${Object.entries(T.LEVELS).map(([k, v]) => `<option value="${k}"${k === l ? ' selected' : ''}>${v.name}</option>`).join('')}</select><button data-net="less" data-i="${i}" aria-label="Remove ${T.botName(i)}">\u00d7</button></div>`).join('')}<button class="link" data-net="more" ${lobby.length + bots.length > 7 ? 'disabled' : ''}>Add a bot</button><button class="main" data-net="go" ${lobby.length + bots.length < 2 || note ? 'disabled style="opacity:.5"' : ''}>Start the game</button><button data-net="quit">Close the room</button><p style="margin-top:10px">The board, rules and twists come from your setup screen${T.twists() ? `: ${T.twists()}` : ''}.</p>`);
}
function go() { S().rooms && delete S().rooms[code]; S().room = { code, host: true }; const free = [0, 1, 2, 3, 4, 5, 6].map(T.botName).filter(n => !lobby.some(l => l.name === n)).slice(0, bots.length); T.sit(0); T.deal0({ names: [...lobby.map(l => l.name), ...free], levels: [...lobby.map(() => null), ...free.map((_, i) => bots[i])], ids: [...lobby.map(l => l.id), ...free.map(() => null)], host: 0, e: 0, online: true }); }

// ---- joining ----
let tries = 0, lost = 0; // lost: when I last had the host
function join(c, quiet) {
  code = clean(c).toUpperCase(); Net.leave(); Net.on = true; Net.host = false; seating = ''; claim = undefined; tries = 0; lost = Date.now(); awake(); if (!quiet) T.dialog(`<h2 id="dlgT">Joining ${code}\u2026</h2><button data-net="quit">Cancel</button>`); dial(); beats();
}
function dial() {
  if (!Net.on || Net.host) return; tries++; room = null; peer?.destroy(); const p = peer = new Peer(OPTS);
  p.on('open', () => { if (peer !== p) return; const c = p.connect('lowbehold-' + code, { reliable: true }); c.seen = Date.now(); c.on('close', () => { if (peer !== p || !Net.on) return; room = null; beats.at = Date.now(); if (!$('game').hidden) status('Reconnecting\u2026'); setTimeout(() => peer === p && dial(), 1000); });
    c.on('open', () => { room = c; status(''); c.seen = lost = Date.now(); const x = $('game').hidden ? null : T.truth(); put(c, { t: 'hi', id: me(), name: myName(), x: x?.online ? x : undefined, seat: claim }); });
    c.on('data', safe(m => { if (peer !== p) return; c.seen = lost = Date.now(); tries = 0;
      if (m.t === 'lobby' || m.t === 'start') { hostB = m.b | 0; status(said); }
      if (m.t === 'seats') { if (m.gone) claim = undefined; if (claim !== undefined) return; const f = Array.isArray(m.free) ? m.free : [], sig = JSON.stringify(f); if (seating === sig && $('dlg').open) return; seating = sig; return T.dialog(`<h2 id="dlgT">Room ${code} is playing</h2><p>${f.length ? 'Which seat is yours? Pick a bot to join as a new player.' : 'Every seat is taken right now.'}</p>${f.map(q => `<button data-net="seat" data-p="${+q.p}">${q.bot ? `Take over from ${clean(q.nm)} (bot)` : `I\u2019m ${clean(q.nm)}`}</button>`).join('')}<button data-net="quit">Cancel</button>`); }
      if (m.t === 'lobby') { S().room = { code, host: false, lobby: true, at: Date.now() }; T.save(); T.dialog(`<h2 id="dlgT">You\u2019re in room ${code}</h2>${m.names.map(n => `<div class="who"><b>${clean(n)}</b></div>`).join('')}${(Array.isArray(m.bots) ? m.bots : []).map(q => `<div class="who"><b>${clean(q[0])}</b><span>${clean(q[1])} bot</span></div>`).join('')}<p style="margin-top:12px"><b>Waiting for ${clean(m.names[0])} to start.</b></p>${outdated() ? UPDATE : ''}<button data-net="quit">Leave</button>`); }
      else if (m.t === 'start' && m.x?.g) { S().room = { code, host: false }; claim = undefined; seating = ''; const x = S().game; if (m.back && !m.force && x?.key === m.x.key && T.age(x) >= T.age(m.x) && !$('game').hidden) return x.g.over && !$('dlg').open ? T.begin() : T.show(); T.enter(m.x, m.seat); }
      else if (m.t === 'wave') { if (Number.isInteger(m.p) && Number.isInteger(m.i) && m.p !== T.me) React.show(m.p, m.i); }
      else if (m.t === 'play' && m.x?.g) T.heard(m); else if (m.t === 'away') { Net.away = seats(m.a); refresh(); }
      else if (m.t === 'beat') { put(c, { t: 'pong', at: m.at }); if (m.key) { const was = Net.slow.join(); Net.slow = seats(m.slow); status(Net.slow.includes(S().game?.ids?.indexOf(me())) ? 'Slow connection' : ''); if (was !== Net.slow.join() && !$('game').hidden) T.show(); if (T.picks.length) Net.picks(T.picks); behind(m, c); } }
      else if (m.t === 'no') { const c = code; Net.leave(); if (m.twin && !$('game').hidden) return T.dialog(`<h2 id="dlgT">Open somewhere else</h2><p>This game is open in another tab or window.</p><button class="main" data-net="here" data-c="${c}">Play here instead</button>`); T.dialog(`<h2 id="dlgT">Can\u2019t join</h2><p>${clean(m.why)}</p><button class="main" data-net="friends">Try another room</button>`); } }));
  });
  p.on('error', e => { if (peer !== p) return; if (e.type === 'peer-unavailable') { beats.at = Date.now(); setTimeout(() => peer === p && dial(), 2500); } // the host may be in another app: keep trying
    if (!$('game').hidden) return status('Waiting for the host\u2026'); if (tries === 3) T.dialog(`<h2 id="dlgT">Looking for room ${code}\u2026</h2><p>Check the code. If the host is sending invites or using another app, you\u2019ll join when they come back to the game.</p><button data-net="friends">Try another code</button><button data-net="quit">Cancel</button>`); if (tries > 50) { Net.leave(); T.dialog(`<h2 id="dlgT">Can\u2019t find room ${code}</h2><p>Ask the host for a new link.</p><button class="main" data-net="friends">Try again</button>`); } });
}
let seating = ''; // the free seats on offer; asked again until I pick one
let claim; // the seat I asked for on a new device
let slow = { v: -1, at: 0 };
function behind(m, c) { // a guest whose table hasn't kept up for a while asks for the whole game again
  const x = $('game').hidden ? null : S().game, now = Date.now(); if (!x) return; if (x.key === m.key && T.age(x) === m.v) { slow.at = 0; return; }
  if (!slow.at || slow.v !== x.v) { slow = { v: x.v, at: now }; return; } if (now - slow.at < 7000) return;
  slow.at = 0; console.log('catching up', x.v, 'to', m.v, JSON.stringify(T.why())); put(c, { t: 'hi', id: me(), name: myName(), lost: true, x: x.key === m.key && T.age(x) > m.v ? x : undefined });
}
function beats() { // notice lost connections and reconnect
  clearInterval(beat); beat = setInterval(() => {
    status(said); const now = Date.now(); if (Net.host) { if (peer?.destroyed) return openRoom(code, $('game').hidden ? 'lobby' : 'game'); const x = $('game').hidden ? null : T.truth(); const late = x ? conns.filter(c => c.rtt > 700 || now - c.seen > 6500).map(c => x.ids.indexOf(c.who)).filter(p => p >= 0) : []; if (late.join() !== Net.slow.join()) { Net.slow = late; if (x && !T.playing) T.show(); } all({ t: 'beat', at: now, key: x?.key, v: x && T.age(x), slow: late }); if (x && x !== S().game) { if (slow.v !== S().game.v) slow = { v: S().game.v, at: now }; else if (now - slow.at > 9000) { console.log('host catching up', JSON.stringify(T.why())); T.enter(x, mySeat()); } } conns.filter(c => now - c.seen > 14000).forEach(drop); return whoIsAway(); }
    if (room?.open) put(room, { t: 'beat' }); if (seating && $('game').hidden) put(room, { t: 'hi', id: me(), name: myName(), seat: claim }); const last = room?.seen || 0; if ((!room?.open || now - last > 9000) && (!beats.at || now - beats.at > 12000)) { beats.at = now; if (!$('game').hidden) status('Reconnecting\u2026'); dial(); }
    const x = S().game; if (!$('game').hidden && !document.hidden && x?.online) { // the host is gone: the next player in line runs the room (not someone whose seat was taken on another device)
      const line = x.ids.map((id, p) => id && p !== x.host ? p : -1).filter(p => p >= 0), turn = Math.max(0, line.indexOf(mySeat())); if (!seating && !room?.open && now - lost > 20000 + turn * 7000) { openRoom(code, 'game'); }
    }
  }, 2000); beats.at = Date.now();
}
let gone = Date.now();
document.addEventListener('visibilitychange', () => { if (document.hidden) { gone = Date.now(); return T.save(); } if (!Net.on) return; lost = Date.now(); awake(); // back from another app: reconnect now, don't wait to notice
  const long = Date.now() - gone > 4000; if (Net.host) { if (peer?.destroyed) openRoom(code, $('game').hidden ? 'lobby' : 'game'); else if (peer?.disconnected) peer.reconnect(); else if (long) peer?.disconnect(); } else if (long && Date.now() - (room?.seen || 0) > 3500) { beats.at = Date.now(); dial(); } });
addEventListener('pagehide', () => T.save());

// ---- buttons ----
const start = (c = '') => T.dialog(`<h2 id="dlgT">Play with friends</h2><label for="nm">Your name</label><input id="nm" maxlength="12" autocomplete="nickname" value="${myName()}"><button class="main" data-net="host" ${c ? 'hidden' : ''}>Start a room</button><p style="margin-top:16px"><label for="cd">${c ? 'Room code' : 'Or join with a code'}</label></p><input id="cd" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${c}"><button data-net="join" class="${c ? 'main' : ''}">Join</button><button data-do="close">Cancel</button>`);
const named = () => { const n = clean($('nm').value); if (!n) { $('nm').placeholder = 'Type your name first'; $('nm').focus(); return false; } setName(n); return true; };
$('dlg').addEventListener('click', async e => {
  const b = e.target.closest('[data-net]'), k = b?.dataset.net; if (!k) return;
  if (k === 'friends') start(); if (k === 'host' && named()) { bots = []; openRoom(); } if (k === 'join' && named()) { const c = clean($('cd').value).toUpperCase(); c.length !== 4 ? $('cd').focus() : S().rooms?.[c] ? Net.resume(c) : join(c); }
  if (k === 'fresh') { T.save(); location.reload(); } if (k === 'here') Net.resume(b.dataset.c); if (k === 'seat') { claim = +b.dataset.p; put(room, { t: 'hi', id: me(), name: myName(), seat: claim }); }
  if (k === 'more' || k === 'less') { if (k === 'more') bots.push(bots[bots.length - 1] || 'medium'); else bots.splice(+b.dataset.i, 1); drawLobby(); } if (k === 'go') go(); if (k === 'quit') { S().room = null; Net.leave(); T.home(); }
  if (k === 'share') { const url = LINK(code); try { if (navigator.share) await navigator.share({ title: 'SeaFlo', text: `Join my SeaFlo room: ${code}`, url }); else { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } } catch (err) { if (err.name !== 'AbortError') b.textContent = url; } }
});
$('dlg').addEventListener('change', e => { if (e.target.dataset.lb) { bots[+e.target.dataset.lb] = e.target.value; drawLobby(); } });
$('dlg').addEventListener('cancel', e => { if (Net.on && $('game').hidden) e.preventDefault(); });
$('friends').hidden = false; $('friends').onclick = () => start(); const live = S().live, r = S().room, hash = /^#[A-Za-z]{4}$/.test(location.hash) ? location.hash.slice(1).toUpperCase() : ''; if (hash || !live || !S().game || S().game.online) T.home(); /* a refresh in a game against bots stays in it */ if (hash && S().rooms?.[hash] && Date.now() - S().rooms[hash].at < T.DAY) { history.replaceState(null, '', location.pathname); Net.resume(hash); } else {
if (hash) history.replaceState(null, '', location.pathname);
if (r && (!hash || hash === r.code) && (r.lobby ? Date.now() - r.at < 36e5 : live && S().game?.online && Date.now() - (S().rooms?.[r.code]?.at || 0) < T.DAY)) Net.resume(); // the page was reloaded mid-game
else if (hash) start(hash);
}
}
