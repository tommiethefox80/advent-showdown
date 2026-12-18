// Phone page: a player's buzzer, or the host remote (#h=CODE.KEY)
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okColor = c => /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#555';
const HEAD = a => a <= 8 ? 1500 : a <= 12 ? 750 : 0;

const H = new URLSearchParams(location.hash.slice(1));
const MODE = H.has('h') ? 'host' : 'player';
let CODE = '', KEY = '';
if (MODE === 'host') { [CODE, KEY] = String(H.get('h') || '').split('.'); }
else CODE = String(H.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

let pickedQ = 0, pickedTxt = '', draftAns = '', sentAns = '';
let C = null, ST = null, LAST = 0, OFFSET = 0, BEST = 1e9, PID = null, pressedQ = 0, earlyUntil = 0, lastFlash = -1, liveTimer = null, buzzedVib = 0;
const T0 = {};
// A phone belongs to one team: it joins through that team's QR code (#c=CODE&t=TEAMID)
let TEAM = String(H.get('t') || '').replace(/[^a-z0-9]/g, '');
try {
  if (TEAM) localStorage.setItem('acs-team-' + CODE, TEAM); else TEAM = localStorage.getItem('acs-team-' + CODE) || '';
  PID = localStorage.getItem('acs-pid-' + CODE);
} catch (e) { }

function screen(html) { $('#main').innerHTML = html; }

// ---------- start ----------
if (!CODE) codeEntry(); else connect();

function codeEntry(err) {
  screen(`<div class="rm"><h1 class="title">Advent Calendar Showdown</h1><p class="sub">Enter the game code from the TV.</p>
  <input id="cin" class="codein" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="CODE">
  <button class="big green" id="cgo" style="width:100%;margin-top:.6em">Join</button><div class="err">${esc(err || '')}</div></div>`);
  const go = () => { const c = $('#cin').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) return codeEntry('The code has 6 characters.'); location.hash = 'c=' + c; location.reload(); };
  $('#cgo').onclick = go; $('#cin').onkeydown = e => { if (e.key === 'Enter') go(); };
}

async function connect() {
  screen(`<div class="rm"><div class="rmwait">Connecting…</div></div>`);
  try { C = await RT.connect({ role: MODE, code: CODE, key: KEY }); }
  catch (e) {
    const why = e.status ? ` (server said: ${e.detail || e.status})` : '';
    if (MODE === 'host') return screen(`<div class="rm"><div class="rmwait">${e.status === 403 ? "This host link isn't valid any more.<br><small>Scan the host QR code on the TV again.</small>" : 'Could not connect.'}<br><small>${esc(why)}</small></div></div>`);
    return codeEntry((e.status === 400 || e.status === 403 ? "That code didn't work. Check the TV." : 'Could not connect.') + why);
  }
  C.onStatus(() => MODE === 'host' ? renderHost() : render());
  if (MODE === 'host') {
    C.on('state', (d, m) => { if (m.kind === 'h' && d) { ST = d; LAST = Date.now(); renderHost(); } });
    const hi = () => C.send('h', 'hhello', {});
    C.on('whois', (d, m) => { if (m.kind === 'h') hi(); });
    C.onOpen(hi); hi();
    setInterval(() => { if (Date.now() - LAST > 40000) hi(); renderHost(); }, 5000);
    renderHost();
  } else {
    C.on('state', (d, m) => {
      if (m.kind !== 'pub' || !d) return;
      if (!ST && d.flash) lastFlash = d.flash.k;
      ST = d; LAST = Date.now(); render(); sketchSync();
    });
    C.on('syncr', (d, m) => { if (m.kind === 'pub' && d && Array.isArray(d.r)) onSyncReply(d); });
    C.on('gallery', (d, m) => { if (m.kind === 'pub' && d && Array.isArray(d.items)) { SKS.gal = d; render(); } });
    C.on('whois', (d, m) => { if (m.kind === 'pub') hello(); });   // the TV restarted: check in again
    C.on('early', (d, m) => { if (m.kind === 'pub' && d && d.pid === PID) { earlyUntil = Date.now() + 1000; render(); setTimeout(render, 1050); } });
    const start = () => { hello(); syncClock(); };
    C.onOpen(start); start();
    setInterval(() => { if (Date.now() - LAST > 45000) hello(); }, 15000);
    setInterval(() => { BEST += 20; syncClock(3); }, 60000);
    render();
  }
}

// ---------- clock sync ----------
function hello() { C && C.send('in', 'hello', { pid: PID || null }); }
function syncClock(n = 6) {
  for (let i = 0; i < n; i++) setTimeout(() => {
    const id = Math.random().toString(36).slice(2, 12); T0[id] = Date.now(); C.send('in', 'sync', { id });
  }, i * 300);
}
function onSyncReply(d) {
  const t1 = Date.now();
  d.r.forEach(r => {
    const t0 = T0[r.id]; if (!t0) return; delete T0[r.id];
    const rtt = (t1 - t0) - (d.s - r.r), off = ((r.r - t0) + (d.s - t1)) / 2;
    if (rtt < BEST) { BEST = rtt; OFFSET = off; }
  });
}
const tvNow = () => Date.now() + OFFSET;

// ---------- leaving ----------
function leaveGame() {
  if (!confirmLeave) { confirmLeave = true; MODE === 'host' ? renderHost() : render(); setTimeout(() => { confirmLeave = false; }, 4000); return; }
  try {
    if (MODE === 'host') C && C.send('h', 'hbye', {});
    else C && C.send('in', 'bye', { pid: PID });
    localStorage.removeItem('acs-pid-' + CODE); localStorage.removeItem('acs-team-' + CODE);
  } catch (e) { }
  setTimeout(() => {
    history.replaceState(null, '', location.pathname + location.search);
    screen(`<div class="rm"><div class="rmwait">👋 You've left the game.<br><small>${MODE === 'host' ? 'Scan the host QR code on the TV to host again.' : 'Scan your team\'s QR code on the TV to join again.'}</small></div></div>`);
    setTimeout(() => location.reload(), 60000);
  }, 300);
}
let confirmLeave = false;
const leaveBtn = () => `<button class="ghost sm leave" id="leave">${confirmLeave ? 'Tap again to leave' : '🚪 Leave game'}</button>`;

// ---------- player ----------
function teamIdx() { return ST && Array.isArray(ST.teams) ? ST.teams.findIndex(t => t.id === TEAM) : -1; }
function me() {
  if (!ST || !Array.isArray(ST.roster)) return null;
  const ti = teamIdx();
  if (PID && PID.startsWith('T:')) return ti >= 0 && PID === 'T:' + TEAM ? { id: PID, n: ST.teams[ti].n + ' (team phone)', t: ti, a: 99 } : null;
  const p = ST.roster.find(x => x.id === PID);
  return p && p.t === ti ? p : null;   // only names from this phone's own team
}
function pickTeam() {
  screen(`<div class="rm"><h1 class="title">Which team are you on?</h1><p class="sub">This phone will only buzz for that team.</p>
  ${(ST.teams || []).map(t => `<button class="rbtn pick" style="--bc:${okColor(t.c)}" data-team="${esc(t.id)}">${esc(t.e)} ${esc(t.n)}</button>`).join('')}</div>`);
  document.querySelectorAll('[data-team]').forEach(b => b.onclick = () => {
    TEAM = b.dataset.team; try { localStorage.setItem('acs-team-' + CODE, TEAM); } catch (e) { } render();
  });
}
function pickName() {
  const ti = teamIdx(); if (ti < 0) return pickTeam();
  const t = ST.teams[ti];
  screen(`<div class="rm"><div class="pickteam" style="--c:${okColor(t.c)}"><div class="pthead">${esc(t.e)} ${esc(t.n)}</div>
   <p class="sub">Who's using this phone?</p>
   ${(ST.roster || []).filter(p => p.t === ti).map(p => `<button class="rbtn pick" data-pid="${esc(p.id)}">${esc(p.n)}</button>`).join('')}
   <button class="rbtn pick shared" data-pid="T:${esc(t.id)}">📱 Shared team phone<br><small>buzzes for the whole team</small></button></div>
  <p class="center"><small>Not on the list? Ask the host to add you on the TV. Wrong team? Scan your own team's code on the TV.</small></p></div>`);
  document.querySelectorAll('[data-pid]').forEach(b => b.onclick = () => {
    PID = b.dataset.pid; try { localStorage.setItem('acs-pid-' + CODE, PID); } catch (e) { }
    hello(); wake(); render();
  });
}
let wakeLock = null;
function wake() { try { if ('wakeLock' in navigator && !wakeLock) navigator.wakeLock.request('screen').then(w => { wakeLock = w; w.onrelease = () => wakeLock = null; }).catch(() => { }); } catch (e) { } }
// Where my team stands, for the quiet moments between questions
function standing(ti) {
  const ts = ST.teams || []; if (ts.length < 2 || !ts[ti]) return '';
  const r = ts.map((t, i) => ({ t, i })).sort((a, b) => b.t.s - a.t.s), k = r.findIndex(x => x.i === ti), me = ts[ti];
  if (r.every(x => x.t.s === 0)) return '';
  const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th'][k] || (k + 1) + 'th';
  const tied = r.filter(x => x.t.s === me.s).length > 1;
  let line;
  if (k === 0 && !tied) line = `You're winning! ${me.s - r[1].t.s} ahead of ${esc(r[1].t.n)}`;
  else if (tied) line = `Level with ${r.filter(x => x.t.s === me.s && x.i !== ti).map(x => esc(x.t.n)).join(' & ')}`;
  else line = `${r[k - 1].t.s - me.s} behind ${esc(r[k - 1].t.n)}`;
  return `<div class="standing"><b>${k === 0 && !tied ? '👑' : ['🥇', '🥈', '🥉'][k] || '🎄'} ${tied ? 'Joint ' + ord : ord}</b><span>${line}</span></div>`;
}
// ---------- 🎨 Sketch It: the drawing pad and the vote ----------
let SKS = { id: null, strokes: [], sent: false, vote: null, gal: null, c: 0, w: 1 };
function sketchSync() {
  const sk = ST && ST.sketch, m = me();
  if (!sk || !m || MODE !== 'player') return closePad();
  if (SKS.id !== sk.id) SKS = { id: sk.id, strokes: [], sent: false, vote: null, gal: SKS.gal && SKS.gal.id === sk.id ? SKS.gal : null, c: SKS.c, w: SKS.w };
  if (sk.stage === 'draw' && !SKS.sent) openPad(sk);
  else { if (!SKS.sent && (sk.stage === 'collect' || sk.stage === 'vote')) sendSketch(); closePad(); }
  if (sk.stage === 'vote' && !SKS.gal) { const now = Date.now(); if (!SKS.asked || now - SKS.asked > 4000) { SKS.asked = now; C.send('in', 'galreq', { pid: PID }); } }
}
function sendSketch() { if (SKS.sent) return; SKS.sent = true; if (SK_.count(SKS.strokes)) C.send('in', 'sketch', { pid: PID, id: SKS.id, s: SKS.strokes }); render(); }
let padTimer = null;
function closePad() { const p = document.getElementById('skpad'); if (p) p.remove(); clearInterval(padTimer); }
function openPad(sk) {
  let pad = document.getElementById('skpad');
  if (pad && pad.dataset.id === String(sk.id)) return;
  closePad();
  pad = document.createElement('div'); pad.id = 'skpad'; pad.dataset.id = sk.id;
  pad.innerHTML = `<div class="skhead"><b id="sktime">60</b><span>${esc(sk.d)}</span></div><canvas id="skc"></canvas>
   <div class="sktools">${SK_.PAL.map((c, i) => `<button class="sw ${i === SKS.c ? 'on' : ''} ${i === 7 ? 'rub' : ''}" data-c="${i}" style="--sw:${c}" title="${i === 7 ? 'Rubber' : 'Colour'}">${i === 7 ? '🧽' : ''}</button>`).join('')}</div>
   <div class="sktools">${SK_.WID.map((w, i) => `<button class="sz ${i === SKS.w ? 'on' : ''}" data-w="${i}"><i style="--d:${[6, 12, 22][i]}px"></i></button>`).join('')}
   <button class="skb" id="skundo">↩ Undo</button><button class="skb" id="skclr">🗑</button><button class="skb go" id="skdone">✔ Done</button></div>`;
  document.body.appendChild(pad);
  const cv = pad.querySelector('#skc'), ctx = cv.getContext('2d');
  const fit = () => { const sz = Math.max(160, Math.min(innerWidth - 16, innerHeight - 200)), dpr = Math.min(2, devicePixelRatio || 1); cv.style.width = cv.style.height = sz + 'px'; cv.width = cv.height = Math.round(sz * dpr); SK_.draw(ctx, SKS.strokes, cv.width); };
  fit(); addEventListener('resize', fit);
  let cur = null, lx = 0, ly = 0, pts = SK_.count(SKS.strokes);
  const pos = e => { const r = cv.getBoundingClientRect(); return [Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 4095), Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * 4095)]; };
  const seg = (x0, y0, x1, y1, st) => { const k = cv.width / 4096; ctx.strokeStyle = SK_.PAL[st.c]; ctx.lineWidth = SK_.WID[st.w] * cv.width / 1000; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0 * k, y0 * k); ctx.lineTo(x1 * k + .01, y1 * k); ctx.stroke(); };
  cv.addEventListener('pointerdown', e => { if (SKS.sent || pts >= SK_.MAXPTS) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); cur = { c: SKS.c, w: SKS.w, p: SK_.enc(x) + SK_.enc(y) }; SKS.strokes.push(cur); pts++; lx = x; ly = y; seg(x, y, x, y, cur); });
  cv.addEventListener('pointermove', e => { if (!cur) return; e.preventDefault(); const [x, y] = pos(e); if (Math.hypot(x - lx, y - ly) < 14 || pts >= SK_.MAXPTS) return; cur.p += SK_.enc(x) + SK_.enc(y); pts++; seg(lx, ly, x, y, cur); lx = x; ly = y; });
  const up = () => { cur = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  pad.querySelectorAll('.sw').forEach(b => b.onclick = () => { SKS.c = +b.dataset.c; pad.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)); });
  pad.querySelectorAll('.sz').forEach(b => b.onclick = () => { SKS.w = +b.dataset.w; pad.querySelectorAll('.sz').forEach(x => x.classList.toggle('on', x === b)); });
  pad.querySelector('#skundo').onclick = () => { SKS.strokes.pop(); pts = SK_.count(SKS.strokes); SK_.draw(ctx, SKS.strokes, cv.width); };
  const clr = pad.querySelector('#skclr'); clr.onclick = () => { if (clr.dataset.sure) { SKS.strokes = []; pts = 0; SK_.draw(ctx, [], cv.width); delete clr.dataset.sure; clr.textContent = '🗑'; } else { clr.dataset.sure = 1; clr.textContent = 'Sure?'; setTimeout(() => { delete clr.dataset.sure; clr.textContent = '🗑'; }, 2000); } };
  pad.querySelector('#skdone').onclick = () => { if (!SK_.count(SKS.strokes)) return; sendSketch(); closePad(); };
  const tick = () => { const el = document.getElementById('sktime'); if (!el) return; const left = Math.max(0, Math.ceil(((ST.sketch && ST.sketch.endAt) - tvNow()) / 1000)); el.textContent = isNaN(left) ? '' : left; el.classList.toggle('low', left <= 10); };
  tick(); padTimer = setInterval(tick, 250); wake();
}
function voteHTML(m, sk) {
  const g = SKS.gal;
  if (!g || g.id !== sk.id) return `<div class="bigicon">🖼️</div><div class="bstate">Loading the drawings…</div><div class="bsub">They're on the TV too</div>`;
  const items = g.items || [], mine = items.filter(x => x.t !== m.t);
  if (!mine.length) return `<div class="bigicon">🖼️</div><div class="bstate">Everyone else is voting</div><div class="bsub">All the drawings are from your team!</div>`;
  return `<div class="bsub">${SKS.vote ? `✔ You voted for <b>#${SKS.vote}</b>` : 'Tap your favourite drawing. You can\'t vote for your own team.'}</div>
   <div class="skvotes">${items.map(x => `<button class="skv ${x.t === m.t ? 'own' : ''} ${SKS.vote === x.k ? 'on' : ''}" data-k="${x.k}" ${x.t === m.t || SKS.vote ? 'disabled' : ''}><canvas width="240" height="240" data-k="${x.k}"></canvas><b>#${x.k}${x.t === m.t ? ' · your team' : ''}</b></button>`).join('')}</div>`;
}
function paintVotes() {
  const g = SKS.gal; if (!g) return;
  document.querySelectorAll('.skv canvas').forEach(cv => { const it = g.items.find(x => x.k === +cv.dataset.k); if (it) SK_.draw(cv.getContext('2d'), it.s, cv.width); });
  document.querySelectorAll('.skv:not([disabled])').forEach(b => b.onclick = () => { if (SKS.vote) return; SKS.vote = +b.dataset.k; C.send('in', 'skvote', { pid: PID, id: g.id, k: SKS.vote }); try { navigator.vibrate && navigator.vibrate(40); } catch (e) { } render(); });
}
function render() {
  if (MODE !== 'player') return;
  if (!ST) return screen(`<div class="rm"><div class="rmwait">Waiting for the TV…<br><small>Game code ${esc(CODE)}</small></div></div>`);
  const m = me(); if (!m) return pickName();
  // Don't redraw while someone is typing their answer (it would drop the phone keyboard)
  if (document.activeElement && document.activeElement.id === 'ansin' && ST.answer && ST.answer.done && !ST.answer.done[m.t]) return;
  const team = (ST.teams || [])[m.t] || {}, ph = ST.phase;
  clearTimeout(liveTimer);
  let body = '', cls = 'idle';
  const frozen = (ST.frozen || []).includes(m.t), tooOld = ST.maxAge && m.a > ST.maxAge, locked = (ST.locked || []).includes(PID);
  const sk = ST.sketch;
  if (sk && ph !== 'ended') {
    if (sk.stage === 'draw' || sk.stage === 'collect') {
      cls = 'idle'; body = SKS.sent && SKS.id === sk.id ? `<div class="bigicon">✅</div><div class="bstate">Drawing sent!</div><div class="bsub">Waiting for everyone else to finish…</div>` : `<div class="bigicon">🎨</div><div class="bstate">Get drawing!</div>`;
    } else if (sk.stage === 'vote') { cls = 'choose'; body = voteHTML(m, sk); }
    else { cls = 'idle'; body = `<div class="bigicon">🏆</div><div class="bstate">${esc(ST.msg || 'Results on the TV')}</div>`; }
  } else if (ph === 'ended') {
    const ranked = (ST.teams || []).map((t, i) => ({ t, i })).sort((a, b) => b.t.s - a.t.s);
    const top = ranked.length ? ranked[0].t.s : 0;
    cls = ranked.length && ranked[0].i === m.t ? 'won' : 'idle';
    body = `<div class="bigicon">🏁</div><div class="bstate">${esc(ST.msg || 'Game over')}</div><div class="final">${ranked.map((x, k) => `<div class="frow ${x.i === m.t ? 'mine' : ''}" style="--c:${okColor(x.t.c)}"><span>${x.t.s === top ? '🏆' : ['🥇', '🥈', '🥉', '🎄'][k]} ${esc(x.t.e)} ${esc(x.t.n)}</span><b>${esc(x.t.s)}</b></div>`).join('')}</div>${(ST.awards || []).length ? `<div class="pawards">${ST.awards.map(a => `<div>${esc(a)}</div>`).join('')}</div>` : ''}<div class="bsub">Merry Christmas!</div>`;
  }
  const wg = ST.wager, ch = ST.choice;
  const an = ST.answer;
  if (ph === 'ended' || sk) { /* final scores or Sketch It, set above */ }
  else if (an && Array.isArray(an.done)) {
    cls = 'idle';
    body = an.done[m.t] ? `<div class="bigicon">✅</div><div class="bstate">Answer sent</div><div class="bsub">${esc(sentAns || '')}</div>`
      : `<div class="bstate">Type your team's answer</div><input id="ansin" class="ansin" maxlength="80" autocomplete="off" placeholder="Your answer" value="${esc(draftAns)}"><button class="big green" id="anssend" style="margin-top:.6em;width:100%">Send answer</button><div class="bsub">One answer per team. You can't change it once sent.</div>`;
  } else if (wg && (wg.bets || [])[m.t] !== undefined) {
    const bet = wg.bets[m.t], mx = (wg.max || [])[m.t] || 0, locked = (wg.lk || [])[m.t];
    cls = 'idle';
    body = `<div class="bsub">The final · the category is</div><div class="bstate cat">${esc(wg.cat)}</div>
     <div class="betnum">${bet}</div><div class="bsub">your team's bet (up to ${mx})</div>
     ${locked ? '<div class="bstate">🔒 Locked in</div><div class="bsub">Wait for the question on the TV</div>' :
     `<div class="betbtns">${[-10, -5, 5, 10].map(v => `<button class="ghost" data-bet="${bet + v}">${v > 0 ? '+' + v : '−' + (-v)}</button>`).join('')}<button class="ghost" data-bet="0">0</button><button class="ghost" data-bet="${mx}">All in</button></div>
      <button class="big green" id="betlock" style="margin-top:.8em">🔒 Lock in ${bet}</button>`}`;
  } else if (ch && ch.team === -1 && ch.teams && !ch.teams.includes(m.t)) {
    body = `<div class="bigicon">⚖️</div><div class="bstate">Tie-break!</div><div class="bsub">${esc(ch.q || '')}</div>`;
  } else if (ch && (ch.team === m.t || ch.team === -1)) {
    if (pickedQ === ch.qid || (ch.team === -1 && (ch.done || []).includes(m.t))) { cls = 'pressed'; body = `<div class="bigicon">🔒</div><div class="bstate">Locked in</div><div class="bsub">${esc(pickedTxt)}</div>`; }
    else {
      cls = 'choose'; const kind = ch.kind || 'abcd';
      const btn = (t, i) => kind === 'abcd' && (ch.opts || []).length <= 4 ? `<button class="choice" data-i="${i}"><b>${'ABCD'[i]}</b><span>${esc(t)}</span></button>` : `<button class="choice ${kind}" data-i="${i}"><span>${esc(t)}</span></button>`;
      body = `${ch.q ? `<div class="pq">${esc(ch.q)}</div>` : ''}<div class="bsub">${esc(ch.hint || 'Tap your answer')}</div><div class="choices ${kind}">${(ch.opts || []).map((t, i) => (ch.dis || []).includes(i) ? '' : btn(t, i)).join('')}</div>${ch.pass ? `<button class="choice passbtn" data-i="-1"><span>${esc(ch.pass)}</span></button>` : ''}`;
    }
  } else if (ch && ph !== 'armed' && ph !== 'answering') {
    const ct = (ST.teams || [])[ch.team] || {};
    body = `<div class="bigicon">🤔</div><div class="bstate">${esc(ct.e || '')} ${esc(ct.n || '')} is answering</div>${ch.q ? `<div class="bsub">${esc(ch.q)}</div>` : ''}`;
  } else if (ph === 'armed') {
    const liveAt = ST.armAt - HEAD(m.a), wait = liveAt - tvNow();
    if (frozen) { cls = 'frozen'; body = `<div class="bigicon">❄️</div><div class="bstate">Frozen out</div><div class="bsub">Your team already had a go</div>`; }
    else if (tooOld) { cls = 'idle'; body = `<div class="bigicon">🧝</div><div class="bstate">Little Elves only</div><div class="bsub">This one is for players aged ${ST.maxAge} and under</div>`; }
    else if (Date.now() < earlyUntil || locked) { cls = 'early'; body = `<div class="bigicon">✋</div><div class="bstate">${locked ? 'Frozen for a moment' : 'Too early!'}</div>`; }
    else if (pressedQ === ST.qid) { cls = 'pressed'; body = `<div class="bigicon">🔔</div><div class="bstate">Buzzed!</div><div class="bsub">Waiting…</div>`; }
    else if (wait > 0) { cls = 'ready'; body = `<button class="buzz notyet" id="bz">Get ready…</button>`; liveTimer = setTimeout(render, wait + 10); }
    else { cls = 'live'; body = `<button class="buzz" id="bz">BUZZ!</button>`; }
    if (ST.q && !frozen && !tooOld) body = `<div class="pq small">${esc(ST.q)}</div>` + body;
  } else if (ph === 'answering') {
    const wti = typeof ST.who === 'string' && ST.who.startsWith('T:') ? (ST.teams || []).findIndex(t => 'T:' + t.id === ST.who) : -1;
    const w = wti >= 0 ? { n: ST.teams[wti].n, t: wti } : (ST.roster || []).find(p => p.id === ST.who), wt = w ? (ST.teams || [])[w.t] || {} : {};
    if (ST.who === PID) { cls = 'won'; body = `<div class="bigicon">🎤</div><div class="bstate">You're in!</div><div class="bsub">Answer out loud now</div>${ST.q ? `<div class="pq" style="margin-top:.6em">${esc(ST.q)}</div>` : ''}`; if (buzzedVib !== ST.qid) { buzzedVib = ST.qid; try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) { } } }
    else if (w && w.t === m.t) { cls = 'team'; body = `<div class="bigicon">🤞</div><div class="bstate">${esc(w.n)} is answering</div><div class="bsub">for your team</div>`; }
    else { cls = 'beaten'; body = `<div class="bigicon">😮</div><div class="bstate">Beaten by ${esc(w ? w.n : 'someone')}</div><div class="bsub">${esc(wt.e || '')} ${esc(wt.n || '')}</div>`; }
  } else if (ST.focus && ph !== 'reveal') {
    const f = ST.focus, ft = (ST.teams || [])[f.team] || {};
    if (f.team === m.t) { cls = 'won'; body = `<div class="bstate">${esc(f.title)}</div><div class="${f.big ? 'pcode' : 'pq'}">${esc(f.text)}</div>`; }
    else body = `<div class="bigicon">⏳</div><div class="bstate">${esc(ft.e || '')} ${esc(ft.n || '')}'s turn</div><div class="bsub">${esc(f.big ? 'They\'re cracking codes. No helping!' : f.text)}</div>`;
  } else {
    body = `<div class="bigicon">${ph === 'lobby' ? '🎄' : ph === 'reveal' ? '👀' : '📺'}</div><div class="bstate">${esc(ST.msg || 'Watch the TV')}</div>${ph !== 'lobby' ? standing(m.t) : ''}`;
  }
  const fl = ST.flash; let flashHtml = '';
  if (fl && fl.k > lastFlash) { lastFlash = fl.k; if (fl.ti === m.t) { const ok = fl.ok === true || (fl.ok == null && fl.pts > 0); flashHtml = `<div class="flash ${ok ? 'good' : 'bad'}${fl.fast ? ' fast' : ''}"><div class="fbig">${ok ? '✔' : '✘'}</div><div class="fword">${ok ? 'RIGHT!' : 'WRONG!'}</div><div class="fpts">${fl.pts ? (fl.pts > 0 ? '+' : '−') + Math.abs(fl.pts) + ' points' : ''}</div></div>`; } }
  screen(`<div class="player ${cls}" style="--tc:${okColor(team.c)}">
   <div class="pbar"><span>${esc(team.e || '')} <b>${esc(m.n)}</b> · ${esc(team.n || '')}</span><span>${C && C.connected ? '<span class="ok">●</span>' : '<span class="bad">reconnecting…</span>'} <button class="ghost sm" id="notme">not me</button></span></div>
   ${ST.round ? `<div class="pround">${esc(ST.round)}</div>` : ''}
   <div class="pbody">${body}</div>
   <div class="pscores">${(ST.teams || []).map((t, i) => `<span style="--c:${okColor(t.c)}" class="${i === m.t ? 'mine' : ''}">${esc(t.e)} ${esc(t.s)}</span>`).join('')}</div>
   <div class="center">${leaveBtn()}</div>
   </div>`);
  $('#leave').onclick = leaveGame;
  $('#notme').onclick = () => { PID = null; try { localStorage.removeItem('acs-pid-' + CODE); } catch (e) { } render(); };
  document.querySelectorAll('.choice').forEach(b => b.addEventListener('pointerdown', e => {
    e.preventDefault(); const i = +b.dataset.i, c2 = ST.choice; if (!c2) return;
    C.send('in', 'pick', { pid: PID, qid: c2.qid, i }); pickedQ = c2.qid; pickedTxt = i < 0 ? (c2.pass || 'Pass') : (c2.kind || 'abcd') === 'abcd' && (c2.opts || []).length <= 4 ? 'ABCD'[i] + '  ' + ((c2.opts || [])[i] || '') : ((c2.kind === 'grid' ? 'Door ' : '') + ((c2.opts || [])[i] || ''));
    try { navigator.vibrate && navigator.vibrate(30); } catch (_) { } render();
  }, { once: true }));
  document.querySelectorAll('[data-bet]').forEach(b => b.onclick = () => C.send('in', 'bet', { pid: PID, v: +b.dataset.bet }));
  paintVotes();
  const ai = $('#ansin'); if (ai) { ai.oninput = () => draftAns = ai.value; if (!draftAns) ai.focus(); }
  const as = $('#anssend'); if (as) as.onclick = () => { const t = ($('#ansin').value || '').trim(); if (!t) return; sentAns = t; C.send('in', 'answer', { pid: PID, text: t }); as.disabled = true; as.textContent = 'Sending…'; };
  const bl = $('#betlock'); if (bl) bl.onclick = () => C.send('in', 'betlock', { pid: PID });
  const bz = $('#bz');
  if (bz) bz.addEventListener('pointerdown', e => { e.preventDefault(); press(); }, { once: true });
  if (flashHtml) { // lives outside #main so the next screen update doesn't wipe it
    document.querySelectorAll('body > .flash').forEach(f => f.remove());
    const w = document.createElement('div'); w.innerHTML = flashHtml; const f = w.firstElementChild; document.body.appendChild(f);
    try { navigator.vibrate && navigator.vibrate(f.classList.contains('good') ? 60 : [80, 60, 80]); } catch (_) { }
    setTimeout(() => f.remove(), f.classList.contains('fast') ? 750 : 1800); }
}
function press() {
  if (!ST || ST.phase !== 'armed') return;
  wake();
  C.send('in', 'buzz', { pid: PID, qid: ST.qid, t: Math.round(tvNow()) });
  pressedQ = ST.qid;
  try { navigator.vibrate && navigator.vibrate(30); } catch (e) { }
  render();
}

// ---------- host remote ----------
function rsend(id) {
  if (!C) return;
  C.send('h', 'act', { id, rv: ST && ST.rv });
  document.querySelectorAll('.rbtn').forEach(b => b.disabled = true);
  setTimeout(() => document.querySelectorAll('.rbtn').forEach(b => b.disabled = false), 1200);
}
function renderHost() {
  const st = ST, stale = !st || Date.now() - LAST > 45000;
  if (!st) return screen(`<div class="rm"><div class="rmbar"><span>🎩 Host · <b>${esc(CODE)}</b></span></div><div class="rmwait">Waiting for the TV…<br><small>Keep the game open on the TV.</small></div></div>`);
  const teams = Array.isArray(st.teams) ? st.teams : [], btns = Array.isArray(st.buttons) ? st.buttons : [];
  const doorBtns = btns.filter(b => b.k === 'door'), half = btns.filter(b => b.k === 'half'), other = btns.filter(b => b.k !== 'door' && b.k !== 'half');
  const bh = b => { const k = String(b.k || '').split(' ').filter(x => /^[a-z]+$/.test(x)).map(x => 'k-' + x).join(' '); const c = /^#[0-9a-fA-F]{6}$/.test(b.c || '') ? b.c : ''; return `<button class="rbtn ${k}" ${c ? `style="--bc:${c}"` : ''} data-id="${esc(b.id)}">${esc(b.l)}${String(b.k).includes('right') ? ' <span class="rk">✓</span>' : ''}</button>`; };
  screen(`<div class="rm">
  <div class="rmbar"><span>🎩 Host · <b>${esc(CODE)}</b> ${!C.connected || stale ? '<span class="bad">reconnecting…</span>' : '<span class="ok">● live</span>'}</span><span><button class="ghost sm" data-id="g:mute">${st.muted ? '🔇' : '🔊'}</button> <button class="ghost sm" data-id="g:hub">☰ Rounds</button></span></div>
  <div class="rmteams">${teams.map((t, i) => `<div class="rmteam ${i === st.turn ? 'on' : ''}" style="--c:${okColor(t.c)}"><span>${esc(t.e)} ${esc(t.n)}</span><b>${esc(t.s)}</b><span class="rmadj">${[-10, -5, 5, 10, 20].map(v => `<button data-id="g:adj:${i}:${v}">${v > 0 ? '+' + v : '−' + (-v)}</button>`).join('')}</span></div>`).join('')}</div>
  <div class="rmtools">${st.undo ? `<button class="rbtn undo" data-id="g:undo">↩ Undo: ${esc(st.undo)}</button>` : ''}<button class="rbtn pen" data-id="g:pen">⚖️ Penalty or bonus</button></div>
  <div class="rmtitle">${esc(st.title)}</div>${st.sub ? `<div class="rmsub">${esc(st.sub)}</div>` : ''}
  ${st.secret ? `<div class="rmsecret">🤫 ${esc(st.secret)}</div>` : ''}
  ${doorBtns.length ? `<div class="rmdoors">${doorBtns.map(bh).join('')}</div>` : ''}
  ${half.length ? `<div class="rmhalf">${half.map(bh).join('')}</div>` : ''}
  <div class="rmbtns">${other.map(bh).join('')}</div>
  <button class="rbtn endgame" data-id="g:end">🏁 End game for everyone</button>
  <p class="center">${leaveBtn()}</p></div>`);
  document.querySelectorAll('#main [data-id]').forEach(b => b.onclick = () => rsend(b.dataset.id));
  $('#leave').onclick = leaveGame;
}
