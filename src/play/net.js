// net.js - playing with friends. One device hosts and passes moves on; the room code finds it (PeerJS, WebRTC).
{
const T = self.Table, $ = id => document.getElementById(id), S = () => T.S, ABC = 'BCDFGHJKLMNPQRSTVWXZ', OPTS = self.PEER_OPTS || {};
const clean = s => String(s || '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/'/g, '\u2019').trim().slice(0, 12), LINK = c => location.href.split('#')[0] + '#' + c;
let peer = null, conns = [], host = null, room = null, lobby = [], code = '', beat = 0, lock = null, note = '', bots = 0, level = 'medium';
const me = () => { let i = null; try { i = localStorage.getItem('lowbehold-me') || Math.random().toString(36).slice(2); localStorage.setItem('lowbehold-me', i); } catch {} return i || (self._me ||= Math.random().toString(36).slice(2)); };
const myName = () => { try { return clean(localStorage.getItem('lowbehold-name')); } catch { return ''; } }, setName = n => { try { localStorage.setItem('lowbehold-name', n); } catch {} };
const put = (c, m) => { try { if (c?.open) c.send(JSON.stringify(m)); } catch {} }, all = (m, but) => conns.forEach(c => c !== but && put(c, m));
const read = raw => { try { const m = typeof raw === 'string' && raw.length < 2e5 && !/[<>&]/.test(raw) ? JSON.parse(raw) : null; return m && typeof m === 'object' ? m : null; } catch { return null; } }; // friends' data is never trusted as page code
const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };

const Net = self.Net = {
  on: false, host: false, away: [],
  send(m) { m = JSON.parse(JSON.stringify(m)); Net.host ? all(m) : put(room, m); },
  start(x) { conns.forEach(c => { const seat = x.ids?.indexOf(c.who); if (seat > 0) put(c, { t: 'start', x, seat }); }); },
  leave() { if (!Net.on && !peer) return; Net.on = Net.host = false; Net.away = []; clearInterval(beat); peer?.destroy(); peer = room = null; conns = []; lock?.release?.(); $('dlg').close(); },
  resume() { const r = S().room; if (!r) return; r.host ? openRoom(r.code, true) : join(r.code); },
};
function whoIsAway() { const x = S().game; if (!Net.host || !x?.ids) return; const a = x.ids.map((id, p) => id && p && !conns.some(c => c.open && c.who === id) ? p : -1).filter(p => p > 0); if (a.join() === Net.away.join()) return; Net.away = a; all({ t: 'away', a }); refresh(); }
function refresh() { const x = S().game, p = x?.g?.turn; if (!x?.online || $('game').hidden) return; if (Net.host && !x.g.over && p && !x.levels[p]) { if (!document.getElementById('fly')) T.begin(); } else T.show(); }

// ---- hosting ----
function openRoom(want, again) {
  code = want || Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); Net.leave(); note = 'Opening the room\u2026'; lobby = [{ id: me(), name: myName() }]; Net.on = Net.host = true; awake();
  const p = peer = new Peer('lowbehold-' + code, OPTS); if (!again) drawLobby();
  p.on('open', () => { S().room = { code, host: true }; T.save(); note = ''; if (again) { if (S().game?.online && $('game').hidden) T.enter(S().game, 0); whoIsAway(); } else drawLobby(); });
  p.on('disconnected', () => setTimeout(() => peer === p && !p.destroyed && p.reconnect(), 1500));
  p.on('error', e => { console.log('room', e.type, e.message); if (peer !== p) return; if (e.type === 'unavailable-id') return again ? setTimeout(() => peer === p && openRoom(code, true), 3000) : openRoom(); if (!lobby || !p.open) { note = 'Can\u2019t reach the room service. Check your internet.'; if (!S().game?.online || $('game').hidden) drawLobby(); } });
  p.on('connection', c => {
    c.seen = Date.now(); c.on('close', () => drop(c)); c.on('error', () => drop(c));
    c.on('data', raw => {
      const m = read(raw); if (!m) return; c.seen = Date.now();
      if (m.t === 'hi') {
        c.who = String(m.id).slice(0, 40); conns = conns.filter(o => o === c || o.who !== c.who); if (!conns.includes(c)) conns.push(c); const x = T.truth(), seat = x?.online && !$('game').hidden ? x.ids.indexOf(c.who) : -1;
        if (seat > 0) { if (m.x && m.x.key === x.key && m.x.v > x.v && m.x.g) { if (T.heard({ p: seat, film: [], x: m.x })) all({ t: 'play', p: seat, film: [], x: m.x }, c); } else put(c, { t: 'start', x, seat, back: true, force: !!m.lost }); put(c, { t: 'away', a: Net.away }); return whoIsAway(); }
        if (!$('game').hidden) return put(c, { t: 'no', why: 'That game has already started.' }); if (lobby.length + bots > 7 && !lobby.some(l => l.id === c.who)) return put(c, { t: 'no', why: 'That room is full.' });
        const old = lobby.find(l => l.id === c.who); let n = clean(m.name) || 'Friend'; while (lobby.some(l => l !== old && l.name === n)) n = n.slice(0, 10) + ' 2'; if (old) old.name = n; else lobby.push({ id: c.who, name: n }); drawLobby();
      } else if (m.t === 'play') { const x = T.truth(), seat = x?.ids?.indexOf(c.who); if (!(seat > 0) || !m.x?.g) return; if (m.p === seat && x.g.turn === seat && Array.isArray(m.film) && m.x.key === x.key && m.x.v === x.v + 1 && T.heard(m)) all(m, c); else put(c, { t: 'start', x, seat, back: true, force: true }); }
    });
  });
  beats();
}
function drop(c) { if (!conns.includes(c)) return; conns = conns.filter(o => o !== c); try { c.close(); } catch {} if ($('game').hidden) { lobby = lobby.filter(l => l.id === me() || l.id !== c.who); drawLobby(); } else whoIsAway(); }
function drawLobby() {
  if (!Net.host) return; all({ t: 'lobby', names: lobby.map(l => l.name), bots, level: T.LEVELS[level].name });
  T.dialog(`<h2 id="dlgT">Your room</h2>${note ? `<p>${note}</p>` : `<p>Friends open the link, or tap Play with friends and type this code:</p><p id="code">${code}</p><button data-net="share">Send the link</button>`}<div style="margin-top:12px">${lobby.map((l, i) => `<div class="who"><b>${l.name}</b><span>${i ? 'Joined' : 'You, the host'}</span></div>`).join('')}</div><div class="who"><b>Bots</b><span>${bots}</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button data-net="less" ${bots ? '' : 'disabled'}>Remove a bot</button><button data-net="more" ${lobby.length + bots > 7 ? 'disabled' : ''}>Add a bot</button></div>${bots ? `<label for="blevel">Bot level</label><select id="blevel" style="font:700 17px Nunito,sans-serif;width:100%;min-height:46px;border-radius:14px;border:1px solid #9cc9b8;padding:0 12px;background:#fff;color:#0a4735">${Object.entries(T.LEVELS).map(([k, v]) => `<option value="${k}"${k === level ? ' selected' : ''}>${v.name}</option>`).join('')}</select>` : ''}<button class="main" data-net="go" ${lobby.length + bots < 2 || note ? 'disabled style="opacity:.5"' : ''}>Start the game</button><button data-net="quit">Close the room</button><p style="margin-top:10px">The game uses the board and rules from your setup screen. Keep this page open while you play.</p>`);
}
function go() { const free = T.NAMES.slice(1).filter(n => !lobby.some(l => l.name === n)).slice(0, bots); T.sit(0); T.deal0({ names: [...lobby.map(l => l.name), ...free], levels: [...lobby.map(() => null), ...free.map(() => level)], ids: [...lobby.map(l => l.id), ...free.map(() => null)], online: true }); }

// ---- joining ----
let tries = 0;
function join(c) {
  code = clean(c).toUpperCase(); Net.leave(); Net.on = true; Net.host = false; tries = 0; awake(); T.dialog(`<h2 id="dlgT">Joining ${code}\u2026</h2><button data-net="quit">Cancel</button>`); dial(); beats();
}
function dial() {
  if (!Net.on || Net.host) return; tries++; room = null; peer?.destroy(); const p = peer = new Peer(OPTS);
  p.on('open', () => { if (peer !== p) return; const c = p.connect('lowbehold-' + code, { reliable: true }); c.seen = Date.now();
    c.on('open', () => { room = c; c.seen = Date.now(); const x = S().game; put(c, { t: 'hi', id: me(), name: myName(), x: x?.online ? x : undefined }); });
    c.on('data', raw => { const m = read(raw); if (!m || peer !== p) return; c.seen = Date.now(); tries = 0;
      if (m.t === 'lobby') { S().room = { code, host: false }; T.save(); T.dialog(`<h2 id="dlgT">You\u2019re in room ${code}</h2>${m.names.map(n => `<div class="who"><b>${clean(n)}</b></div>`).join('')}${m.bots ? `<div class="who"><b>${+m.bots} ${m.bots > 1 ? 'bots' : 'bot'}</b><span>${clean(m.level)}</span></div>` : ''}<p style="margin-top:12px"><b>Waiting for ${clean(m.names[0])} to start.</b></p><button data-net="quit">Leave</button>`); }
      else if (m.t === 'start' && m.x?.g) { S().room = { code, host: false }; const x = S().game; if (m.back && !m.force && x?.key === m.x.key && x.v === m.x.v && !$('game').hidden) return T.show(); T.enter(m.x, m.seat); }
      else if (m.t === 'play' && m.x?.g) T.heard(m); else if (m.t === 'away') { Net.away = m.a; refresh(); }
      else if (m.t === 'beat' && m.key) behind(m, c); else if (m.t === 'no') { Net.leave(); T.dialog(`<h2 id="dlgT">Can\u2019t join</h2><p>${clean(m.why)}</p><button class="main" data-net="friends">Try another room</button>`); } });
  });
  p.on('error', e => { if (peer !== p) return; if ($('game').hidden && tries > 2) { Net.leave(); T.dialog(`<h2 id="dlgT">Can\u2019t find room ${code}</h2><p>Check the code, and that the host still has the game open.</p><button class="main" data-net="friends">Try again</button>`); } });
}
let slow = { v: -1, at: 0 };
function behind(m, c) { // a guest whose table hasn't kept up for a while asks for the whole game again
  const x = S().game, now = Date.now(); if ($('game').hidden || !x) return; if (x.key === m.key && x.v === m.v) { slow.at = 0; return; }
  if (!slow.at || slow.v !== x.v) { slow = { v: x.v, at: now }; return; } if (now - slow.at < 7000) return;
  slow.at = 0; console.log('catching up', x.v, 'to', m.v, JSON.stringify(T.why())); put(c, { t: 'hi', id: me(), name: myName(), lost: true, x: x.key === m.key && x.v > m.v ? x : undefined });
}
function beats() { // notice lost connections and reconnect
  clearInterval(beat); beat = setInterval(() => {
    const now = Date.now(); if (Net.host) { const x = $('game').hidden ? null : T.truth(); all({ t: 'beat', key: x?.key, v: x?.v }); if (x && x !== S().game) { if (slow.v !== S().game.v) slow = { v: S().game.v, at: now }; else if (now - slow.at > 9000) { console.log('host catching up', JSON.stringify(T.why())); T.enter(x, 0); } } conns.filter(c => now - c.seen > 14000).forEach(drop); return whoIsAway(); }
    if (room?.open) put(room, { t: 'beat' }); const last = room?.seen || 0; if ((!room?.open || now - last > 14000) && (!beats.at || now - beats.at > 9000)) { beats.at = now; if (!$('game').hidden) { $('msg').innerHTML = '<b>Reconnecting\u2026</b><span>Lost the connection to the host</span>'; } dial(); }
  }, 3000); beats.at = Date.now();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && Net.on) { awake(); if (Net.host) { if (peer?.disconnected && !peer.destroyed) peer.reconnect(); } } });

// ---- buttons ----
const start = (c = '') => T.dialog(`<h2 id="dlgT">Play with friends</h2><label for="nm">Your name</label><input id="nm" maxlength="12" autocomplete="nickname" value="${myName()}"><button class="main" data-net="host" ${c ? 'hidden' : ''}>Start a room</button><p style="margin-top:16px"><label for="cd">${c ? 'Room code' : 'Or join with a code'}</label></p><input id="cd" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${c}"><button data-net="join" class="${c ? 'main' : ''}">Join</button><button data-do="close">Cancel</button>`);
const named = () => { const n = clean($('nm').value); if (!n) { $('nm').placeholder = 'Type your name first'; $('nm').focus(); return false; } setName(n); return true; };
$('dlg').addEventListener('click', async e => {
  const b = e.target.closest('[data-net]'), k = b?.dataset.net; if (!k) return;
  if (k === 'friends') start(); if (k === 'host' && named()) { bots = 0; openRoom(); } if (k === 'join' && named()) { const c = clean($('cd').value).toUpperCase(); c.length === 4 ? join(c) : $('cd').focus(); }
  if (k === 'more' || k === 'less') { bots += k === 'more' ? 1 : -1; drawLobby(); } if (k === 'go') go(); if (k === 'quit') { Net.leave(); T.home(); }
  if (k === 'share') { const url = LINK(code); try { if (navigator.share) await navigator.share({ title: 'Low and Behold', text: `Join my Low and Behold room: ${code}`, url }); else { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } } catch (err) { if (err.name !== 'AbortError') b.textContent = url; } }
});
$('dlg').addEventListener('change', e => { if (e.target.id === 'blevel') { level = e.target.value; drawLobby(); } });
$('dlg').addEventListener('cancel', e => { if (Net.on && $('game').hidden) e.preventDefault(); });
$('friends').hidden = false; $('friends').onclick = () => start(); T.home();
if (/^#[A-Za-z]{4}$/.test(location.hash)) { start(location.hash.slice(1).toUpperCase()); history.replaceState(null, '', location.pathname); }
}
