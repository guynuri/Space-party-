import { buildIndexAsync, findAnswer } from './match.js';
import { CRITTERS, COLORS, critterSVG } from './critters.js';
import { connect, isLocal } from './net.js';
import { sfx, setMuted, isMuted } from './sound.js';
import { starSVG } from './star.js';

// ───────────────────────── constants ─────────────────────────
const TIER_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const TIER_POINTS = [1, 2, 3, 5, 8];
const MAX_PLAYERS = 12;
const HB_MS = 2000;              // heartbeat
const GONE_MS = 7000;            // considered disconnected after this

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k, d) { try { const v = localStorage.getItem('sp:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sp:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

// ───────────────────────── keyboard-safe viewport ─────────────────────────
// iOS Safari keeps the layout viewport full height when the keyboard opens and
// scrolls the page instead. We pin the app to the *visual* viewport so the
// whole game always fits in the space above the keyboard.
const root = document.documentElement;
function syncViewport() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  root.style.setProperty('--app-h', h + 'px');
  root.style.setProperty('--app-top', (vv ? vv.offsetTop : 0) + 'px');
  root.classList.toggle('kb-open', vv ? (window.innerHeight - vv.height > 120) : false);
  if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  if (game.mounted) layoutArena();
}
window.visualViewport?.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('scroll', syncViewport);
window.addEventListener('resize', syncViewport);
document.addEventListener('scroll', () => { if (window.scrollY) window.scrollTo(0, 0); }, { passive: true });

// ───────────────────────── background stars ─────────────────────────
(() => {
  const s = $('#stars');
  let html = '';
  for (let i = 0; i < 70; i++) {
    const size = Math.random() < .85 ? 1 + Math.random() * 1.5 : 2.5 + Math.random() * 1.5;
    html += `<i style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-delay:${(Math.random() * 4).toFixed(2)}s"></i>`;
  }
  s.innerHTML = html;
})();

// Bump on every deploy that changes what phones send each other.
const APP_VERSION = 5;

// ───────────────────────── data ─────────────────────────
let DB = null;
// data/index.json lists the topics. A topic's answers (up to tens of thousands) are in data/t/<id>.json;
// only the host needs them, and it loads them while the topic intro plays.
const dbReady = fetch('data/index.json').then(r => r.json()).then(d => {
  DB = d;
  DB.byId = new Map(d.topics.map(t => [t.id, t]));
  DB.cats = [...new Set(d.topics.map(t => t.cat))];
  DB.total = d.topics.reduce((s, t) => s + t.n, 0);
});
const indexCache = new Map();   // id -> Promise<index>
const loadTopic = id => {
  if (!indexCache.has(id)) {
    const p = fetch(`data/t/${id}.json`).then(r => r.json()).then(d => buildIndexAsync({ ...DB.byId.get(id), answers: d.answers }));
    p.catch(() => indexCache.delete(id));
    indexCache.set(id, p);
    p.then(ix => { p.ready = ix; });
    // big topics take lots of memory: keep only the newest few (current + next)
    for (const old of indexCache.keys()) if (indexCache.size > 3 && old !== id && old !== S?.topic?.id) indexCache.delete(old);
  }
  return indexCache.get(id);
};
const readyIndex = id => indexCache.get(id)?.ready || null;

// ───────────────────────── identity ─────────────────────────
const me = store.get('me', null) || {
  id: Math.random().toString(36).slice(2, 10),
  name: '',
  critter: CRITTERS[Math.floor(Math.random() * CRITTERS.length)].id,
};
const saveMe = () => store.set('me', me);
saveMe();
if (isLocal) me.id = Math.random().toString(36).slice(2, 10); // tabs in one browser = different players

// ───────────────────────── session ─────────────────────────
let net = null;            // transport
let S = null;              // latest game state (authoritative copy on host)
let isHost = false;
const seen = new Map();    // playerId -> last heartbeat time (ms)
let hbTimer = null, tickTimer = null;
let turnEndsLocal = 0;     // performance.now() deadline for the current turn
let lastEv = 0;
let typing = { pid: null, text: '' };

const H = { turnEndsAt: 0, phaseEndsAt: 0, idx: null }; // host-only timing

function roomCode() {
  const L = 'BCDFGHJKLMNPQRSTVWXZ';
  return Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
}

async function openRoom(code, asHost) {
  await dbReady;
  if (net) leaveRoom(true);
  isHost = asHost;
  net = await connect(code, onMessage);
  seen.clear();
  if (asHost) {
    const saved = store.get('settings', {});
    S = {
      v: 0, ver: APP_VERSION, code, hostId: me.id, phase: 'lobby',
      players: [],
      settings: {
        secs: saved.secs ?? 11, hearts: saved.hearts ?? 3, turns: saved.turns ?? 30, bonus: saved.bonus ?? 30,
        shrink: saved.shrink ?? false,
        // categories added since these settings were saved start switched on
        cats: saved.cats ? [...saved.cats.filter(c => DB.cats.includes(c)), ...DB.cats.filter(c => !saved.cats.includes(c) && !(saved.known || []).includes(c))] : DB.cats.slice(),
        known: DB.cats.slice(),
      },
      ev: { n: 0 },
    };
    hostJoin(me.id, { name: me.name, critter: me.critter });
    commit();
  }
  hbTimer = setInterval(() => {
    net?.send('hb', { id: me.id });
    seen.set(me.id, Date.now());
    if (isHost) hostCheckPresence(); else clientCheckHost();
  }, HB_MS);
  tickTimer = setInterval(tick, 100);
  history.replaceState(null, '', '?room=' + code + (isLocal ? '&local' : ''));
}

function leaveRoom(silent) {
  if (net && !silent) net.send('leave', { id: me.id });
  net?.close();
  net = null; S = null; isHost = false; lastView = null; lastEv = 0;
  clearInterval(hbTimer); clearInterval(tickTimer);
  game.mounted = false;
  history.replaceState(null, '', location.pathname + (isLocal ? '?local' : ''));
}

function onMessage(type, p) {
  if (type === 'hb') { seen.set(p.id, Date.now()); return; }
  if (type === 'typing') {
    seen.set(p.id, Date.now());
    if (S && S.turn?.pid === p.id) { typing = { pid: p.id, text: p.text }; renderTyping(); }
    return;
  }
  if (type === 'state') {
    if (p.hostId !== me.id && isHost && p.v <= S.v) return; // stale echo
    if (S && !isHost && p.v === S.v && p.hostId === S.hostId) { // heartbeat resend: just resync the clock
      seen.set(p.hostId, Date.now());
      if (p.phase === 'turn') turnEndsLocal = performance.now() + p.turn.left;
      return;
    }
    if (!S || p.v >= S.v || p.hostId !== S.hostId) {
      if (isHost && p.hostId !== me.id) isHost = false; // someone else took over
      seen.set(p.hostId, Date.now());
      applyState(p);
    }
    return;
  }
  if (type === 'reject') { if (p.to === me.id) onReject(p); return; }
  if (isHost && type === 'act') { seen.set(p.from, Date.now()); hostAction(p.from, p); }
  if (isHost && type === 'leave') hostLeave(p.id);
}

function act(payload) {
  payload.from = me.id;
  if (isHost) hostAction(me.id, payload);
  else net?.send('act', payload);
}

// ───────────────────────── HOST: authoritative game logic ─────────────────────────
function commit() {
  S.v++;
  const out = { ...S };
  if (S.phase === 'turn') out.turn = { ...S.turn, left: Math.max(0, H.turnEndsAt - Date.now()) };
  if (H.phaseEndsAt) out.phaseLeft = Math.max(0, H.phaseEndsAt - Date.now());
  net?.send('state', out);
  applyState(out);
}

const P = id => S.players.find(p => p.id === id);
const alivePlayers = () => S.players.filter(p => p.alive);

function hostJoin(id, { name, critter }) {
  let p = P(id);
  if (p) { p.name = name; p.critter = critter; p.on = true; return; }
  if (S.players.length >= MAX_PLAYERS) return;
  const used = new Set(S.players.map(x => x.color));
  const color = COLORS.find(c => !used.has(c)) || COLORS[S.players.length % COLORS.length];
  const inGame = S.phase !== 'lobby' && S.phase !== 'over';
  S.players.push({ id, name: (name || 'Space cadet').slice(0, 14), critter, color,
    hearts: inGame ? 0 : S.settings.hearts, bar: 0, score: 0, alive: !inGame, on: true, best: null, spectator: inGame });
}

function hostLeave(id) {
  const p = P(id);
  if (!p) return;
  if (S.phase === 'lobby' || S.phase === 'over') S.players = S.players.filter(x => x.id !== id);
  else p.on = false;
  commit();
}

function hostCheckPresence() {
  if (!S) return;
  const now = Date.now();
  let changed = false;
  for (const p of S.players) {
    if (p.id === me.id) continue;
    const on = now - (seen.get(p.id) || 0) < GONE_MS;
    if (on !== p.on) { p.on = on; changed = true; }
  }
  if ((S.phase === 'lobby' || S.phase === 'over')) {
    const before = S.players.length;
    S.players = S.players.filter(p => p.id === me.id || now - (seen.get(p.id) || 0) < GONE_MS * 2);
    if (S.players.length !== before) changed = true;
  }
  if (changed) commit();
  else net?.send('state', { ...S, turn: S.turn && { ...S.turn, left: Math.max(0, H.turnEndsAt - Date.now()) }, phaseLeft: H.phaseEndsAt ? Math.max(0, H.phaseEndsAt - Date.now()) : 0 });
}

function hostAction(from, a) {
  if (!S) return;
  switch (a.t) {
    case 'join': hostJoin(from, a); commit(); break;
    case 'settings': if (from === S.hostId && S.phase === 'lobby') { Object.assign(S.settings, a.settings); store.set('settings', S.settings); commit(); } break;
    case 'start': if (from === S.hostId) hostStart(); break;
    case 'answer': hostAnswer(from, a.text); break;
    case 'lobby': if (from === S.hostId) { S.phase = 'lobby'; S.players.forEach(p => { p.spectator = false; }); H.phaseEndsAt = 0; commit(); } break;
  }
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Shuffle the chosen categories' topics, with word puzzles about every 4th round (there are lots of them).
function makeDeck() {
  const cats = new Set(S.settings.cats.length ? S.settings.cats : DB.cats);
  let pool = DB.topics.filter(t => cats.has(t.cat));
  if (!pool.length) pool = DB.topics;
  const words = shuffle(pool.filter(t => t.cat === 'Words').map(t => t.id));
  const rest = shuffle(pool.filter(t => t.cat !== 'Words').map(t => t.id));
  if (!rest.length || !words.length) return [...rest, ...words];
  const deck = [];
  while (rest.length) {
    deck.push(...rest.splice(0, 3));
    if (words.length) deck.push(words.pop());
  }
  return deck;
}

function hostStart() {
  S.deck = makeDeck();
  S.players.forEach(p => Object.assign(p, { hearts: S.settings.hearts, bar: 0, score: 0, alive: true, spectator: false, best: null, out: 0 }));
  S.round = 0;
  S.winner = null;
  S.turn = { pid: shuffle(alivePlayers().map(p => p.id))[0] };
  hostNewTopic();
}

function hostNewTopic() {
  if (!S.deck.length) S.deck = makeDeck();
  const id = S.deck.shift();
  const t = DB.byId.get(id);
  S.round++;
  S.topic = { id, title: t.title, emoji: t.emoji, cat: t.cat, total: t.n };
  loadTopic(id);
  if (S.deck[0]) setTimeout(() => loadTopic(S.deck[0]), 4000); // next topic, ahead of time
  S.used = [];
  S.missed = null;
  S.lapEnd = null;
  S.topicTurns = 0;
  S.phase = 'intro';
  H.phaseEndsAt = Date.now() + 3000;
  commit();
}

function nextAlive(fromId) {
  const list = S.players;
  const start = list.findIndex(p => p.id === fromId);
  for (let k = 1; k <= list.length; k++) {
    const p = list[(start + k) % list.length];
    if (p.alive) return p.id;
  }
  return fromId;
}

// Did the turn order, going from `fromId` to `toId`, reach (or pass) the seat of `seatId`?
function reachesSeat(fromId, toId, seatId) {
  const list = S.players;
  const start = list.findIndex(p => p.id === fromId);
  for (let k = 1; k <= list.length; k++) {
    const id = list[(start + k) % list.length].id;
    if (id === seatId) return true;
    if (id === toId) return false;
  }
  return false;
}

// Pass the star on — or change topic once the circle is back at the first player who lost a heart.
function hostAdvance(fromId) {
  const next = nextAlive(fromId);
  if (S.lapEnd && reachesSeat(fromId, next, S.lapEnd)) return hostRecap();
  if (S.topicTurns >= S.settings.turns) return hostRecap();
  hostStartTurn(next);
}

function turnDuration() {
  const base = S.settings.secs * 1000;
  return S.settings.shrink ? Math.max(3500, base * Math.pow(0.95, S.topicTurns)) : base;
}

function hostStartTurn(pid) {
  S.phase = 'turn';
  const dur = turnDuration();
  S.turn = { pid, dur };
  H.turnEndsAt = Date.now() + dur;
  H.phaseEndsAt = 0;
  commit();
}

function hostAnswer(from, text) {
  if (S.phase !== 'turn' || S.turn.pid !== from) return reject(from, 'wait', text);
  const idx = readyIndex(S.topic.id);
  if (!idx) { // answers still downloading: check once they arrive
    const topic = S.topic.id;
    return loadTopic(topic).then(() => { if (S.topic?.id === topic) hostAnswer(from, text); }, () => reject(from, 'nope', text));
  }
  const i = findAnswer(idx, text);
  if (i < 0) return reject(from, 'nope', text);
  const prev = S.used.find(u => u.i === i);
  if (prev) return reject(from, 'used', text, P(prev.by)?.name);
  const tier = idx.topic.answers[i][1];
  const pts = TIER_POINTS[tier];
  const p = P(from);
  p.score += pts;
  p.bar += pts;
  let bonus = false;
  if (p.bar >= S.settings.bonus) {
    p.bar -= S.settings.bonus;
    if (p.hearts < S.settings.hearts + 2) { p.hearts++; bonus = true; }
  }
  if (!p.best || tier > p.best.tier) p.best = { tier, label: idx.topic.answers[i][0], topic: S.topic.title };
  S.used.push({ i, by: from, tier, a: idx.topic.answers[i][0] });
  S.topicTurns++;
  S.ev = { n: S.ev.n + 1, kind: 'ok', pid: from, i, tier, pts, bonus, a: idx.topic.answers[i][0] };
  if (S.used.length >= S.topic.total) return hostRecap();
  hostAdvance(from);
}

function reject(to, why, text, by) {
  const msg = { to, why, text, by };
  if (to === me.id) onReject(msg); else net?.send('reject', msg);
}

function hostTimeout() {
  const p = P(S.turn.pid);
  p.hearts--;
  if (!S.lapEnd) S.lapEnd = p.id;   // topic ends when the circle comes back to this seat
  S.topicTurns++;
  if (p.hearts <= 0) { p.hearts = 0; p.alive = false; p.out = S.round; }
  S.ev = { n: S.ev.n + 1, kind: 'boom', pid: p.id, out: !p.alive };
  S.phase = 'boom';
  H.phaseEndsAt = Date.now() + 2600;
  commit();
}

function hostAfterBoom() {
  const alive = alivePlayers();
  const solo = S.players.filter(p => !p.spectator).length === 1;
  if ((solo && alive.length === 0) || (!solo && alive.length <= 1)) return hostOver();
  hostAdvance(S.turn.pid);
}

function hostRecap() {
  const t = readyIndex(S.topic.id)?.topic;
  S.missed = [];
  if (t) {
    const usedSet = new Set(S.used.map(u => u.i));
    const common = [], rare = [];
    for (let i = 0; i < t.answers.length && (common.length < 5 || rare.length < 40); i++) {
      if (usedSet.has(i)) continue;
      if (common.length < 5) common.push(i);
      else if (t.answers[i][1] >= 3) rare.push(i);
    }
    const pick = rare.length ? rare[Math.floor(Math.random() * rare.length)] : null;
    // send the names themselves: guests never download the answer list
    S.missed = (pick != null ? [...common, pick] : common).map(i => [t.answers[i][0], t.answers[i][1]]);
  }
  S.phase = 'recap';
  H.phaseEndsAt = Date.now() + 6000;
  commit();
}

function hostOver() {
  const alive = alivePlayers();
  S.winner = alive.length === 1 ? alive[0].id : null;
  S.phase = 'over';
  H.phaseEndsAt = 0;
  S.ev = { n: S.ev.n + 1, kind: 'over' };
  commit();
}

function hostTick() {
  const now = Date.now();
  if (S.phase === 'turn' && now >= H.turnEndsAt) hostTimeout();
  else if (H.phaseEndsAt && now >= H.phaseEndsAt) {
    H.phaseEndsAt = 0;
    if (S.phase === 'intro') hostStartTurn(P(S.turn.pid)?.alive ? S.turn.pid : nextAlive(S.turn.pid));
    else if (S.phase === 'boom') hostAfterBoom();
    else if (S.phase === 'recap') hostNewTopic();
  }
}

// If the host vanishes, the next connected player takes over the room with the last state.
let hostSilentSince = 0;
function clientCheckHost() {
  if (!S) return;
  const last = seen.get(S.hostId) || 0;
  if (Date.now() - last < GONE_MS + 2000) return;
  const candidates = S.players.filter(p => p.id !== S.hostId && Date.now() - (seen.get(p.id) || 0) < GONE_MS);
  if (!candidates.length || candidates[0].id !== me.id) return;
  // take over
  isHost = true;
  const oldHost = P(S.hostId);
  if (oldHost) oldHost.on = false;
  S.hostId = me.id;
  S.ver = APP_VERSION;
  H.turnEndsAt = Date.now() + Math.max(1500, turnEndsLocal - performance.now());
  H.phaseEndsAt = S.phase === 'turn' || S.phase === 'lobby' || S.phase === 'over' ? 0 : Date.now() + 1500;
  toast('The host left — you are now hosting');
  if (S.topic) loadTopic(S.topic.id);
  commit();
}

function tick() {
  if (isHost && S) hostTick();
  if (game.mounted) renderStarProgress();
}

// ───────────────────────── CLIENT: render state ─────────────────────────
let lastView = null;       // snapshot of the last rendered state (for diffing)
function applyState(s) {
  if (!isHost && checkVersion(s.ver, s.code)) return;
  const prev = lastView;
  lastView = structuredClone(s);
  if (!isHost) S = s;        // the host keeps mutating its live copy
  if (s.phase === 'turn') turnEndsLocal = performance.now() + (s.turn.left ?? s.turn.dur);
  if (s.phase === 'turn' && (prev?.turn?.pid !== s.turn.pid || prev?.phase !== 'turn')) typing = { pid: s.turn.pid, text: '' };
  if (!P(me.id) && !isHost && s.phase !== 'over') {
    // not in the room yet (or got dropped) — ask to join
    net?.send('act', { t: 'join', from: me.id, name: me.name, critter: me.critter });
  }
  render(prev);
}

function render(prev) {
  if (!S) return;
  if (S.phase === 'lobby') { game.mounted = false; return renderLobby(); }
  if (!game.mounted) mountGame();
  updateGame(prev);
}

// ───────────────────────── HOME ─────────────────────────
function renderHome(err) {
  game.mounted = false;
  const params = new URLSearchParams(location.search);
  const code = (params.get('room') || '').toUpperCase();
  app.className = 'screen home';
  app.innerHTML = `
    <div class="home-scroll">
      <header class="brand">
        <div class="brand-star">${starSVG()}</div>
        <h1>Space Party</h1>
        <p class="tag">Name things before your star goes supernova.</p>
      </header>
      <section class="card">
        <label class="lbl" for="name">Your name</label>
        <input id="name" class="field" dir="auto" maxlength="14" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Space cadet" value="${esc(me.name)}">
        <div class="lbl">Pick your critter</div>
        <div class="critter-grid">
          ${CRITTERS.map((c, i) => `<button class="critter-pick ${c.id === me.critter ? 'on' : ''}" data-id="${c.id}" aria-label="${c.name}">${critterSVG(c.id, COLORS[i])}<span>${c.name}</span></button>`).join('')}
        </div>
      </section>
      ${err ? `<p class="err">${esc(err)}</p>` : ''}
      <section class="card actions">
        <button class="btn big primary" id="create">🚀 Create a room</button>
        <div class="join-row">
          <input id="code" class="field code" maxlength="4" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" value="${esc(code)}">
          <button class="btn big" id="join">Join</button>
        </div>
        <button class="btn ghost" id="solo">Practice solo</button>
      </section>
      <p class="foot">Answers come from <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> and open word lists. ${DB ? DB.topics.length + ' topics · ' + DB.total.toLocaleString() + ' answers' : ''}</p>
    </div>`;
  const nameEl = $('#name');
  nameEl.oninput = () => { me.name = nameEl.value.trim(); saveMe(); };
  app.querySelectorAll('.critter-pick').forEach(b => b.onclick = () => {
    me.critter = b.dataset.id; saveMe();
    app.querySelectorAll('.critter-pick').forEach(x => x.classList.toggle('on', x === b));
    sfx('pick');
  });
  const go = async (code, host, solo) => {
    if (!me.name) { me.name = nameEl.value.trim() || 'Space cadet'; saveMe(); }
    sfx('pick');
    app.querySelectorAll('button').forEach(b => b.disabled = true);
    try {
      await openRoom(code, host);
      if (!host) waitForRoom(code);
      else if (solo) { act({ t: 'start' }); }
    } catch (e) { leaveRoom(true); renderHome(e.message); }
  };
  $('#create').onclick = () => go(roomCode(), true);
  $('#solo').onclick = () => go('SOLO' + Math.random().toString(36).slice(2, 6), true, true);
  const join = () => {
    const c = $('#code').value.trim().toUpperCase();
    if (c.length !== 4) { $('#code').focus(); return toast('Enter the 4-letter room code'); }
    go(c, false);
  };
  $('#join').onclick = join;
  $('#code').onkeydown = e => { if (e.key === 'Enter') join(); };
  // just reloaded to match the host's newer version: go straight back into the room
  let rejoin = null;
  try { rejoin = sessionStorage.getItem('sp-rejoin'); sessionStorage.removeItem('sp-rejoin'); } catch {}
  if (rejoin && rejoin === code) go(code, false);
}

function waitForRoom(code) {
  app.className = 'screen center';
  app.innerHTML = `<div class="waiting"><div class="spin">${starSVG()}</div><p>Joining room <b>${esc(code)}</b>…</p><button class="btn ghost" id="cancel">Cancel</button></div>`;
  $('#cancel').onclick = () => { leaveRoom(); renderHome(); };
  let tries = 0;
  const t = setInterval(() => {
    if (!net) return clearInterval(t);
    if (S) return clearInterval(t);
    net.send('act', { t: 'join', from: me.id, name: me.name, critter: me.critter });
    if (++tries > 10) { clearInterval(t); leaveRoom(true); renderHome(`Couldn't find room ${code}. Check the code with your host.`); }
  }, 1000);
  net.send('act', { t: 'join', from: me.id, name: me.name, critter: me.critter });
}

// ───────────────────────── LOBBY ─────────────────────────
function renderLobby() {
  const host = S.hostId === me.id;
  const st = S.settings;
  const shareUrl = location.origin + location.pathname + '?room=' + S.code + (isLocal ? '&local' : '');
  const seg = (key, vals, fmt = v => v) => `<div class="seg" data-key="${key}">${vals.map(v => `<button class="${st[key] === v ? 'on' : ''}" data-v="${v}" ${host ? '' : 'disabled'}>${fmt(v)}</button>`).join('')}</div>`;
  const keepScroll = $('.lobby-scroll')?.scrollTop || 0;
  app.className = 'screen lobby';
  app.innerHTML = `
    <div class="lobby-scroll">
      <div class="room-head">
        <div><div class="lbl">Room code</div><div class="room-code">${esc(S.code)}</div></div>
        <button class="btn" id="share">📡 Invite</button>
      </div>
      <section class="card">
        <div class="lbl">Crew · ${S.players.length}/${MAX_PLAYERS}</div>
        <div class="crew">
          ${S.players.map(p => `<div class="crew-member ${p.on ? '' : 'off'}">${critterSVG(p.critter, p.color)}<span>${esc(p.name)}${p.id === S.hostId ? ' 👑' : ''}${p.id === me.id ? ' (you)' : ''}</span></div>`).join('')}
        </div>
      </section>
      <section class="card settings ${host ? '' : 'ro'}">
        <div class="lbl">Seconds per turn</div>
        <div class="stepper" data-key="secs"><button data-d="-1" ${host ? '' : 'disabled'}>−</button><b>${st.secs}s</b><button data-d="1" ${host ? '' : 'disabled'}>+</button></div>
        <div class="lbl">Hearts</div>${seg('hearts', [1, 2, 3, 4, 5], v => '❤️'.repeat(1) + v)}
        <div class="lbl">Points for a bonus heart</div>${seg('bonus', [20, 30, 40, 60])}
        <div class="lbl">Max turns per topic</div>${seg('turns', [10, 20, 30, 50])}
        <label class="toggle"><input type="checkbox" id="shrink" ${st.shrink ? 'checked' : ''} ${host ? '' : 'disabled'}> <span>Shrinking fuse (turns get faster)</span></label>
        <div class="lbl">Topics</div>
        <div class="chips">${DB.cats.map(c => `<button class="chip ${st.cats.includes(c) ? 'on' : ''}" data-cat="${esc(c)}" ${host ? '' : 'disabled'}>${esc(c)}</button>`).join('')}</div>
      </section>
      <div class="lobby-actions">
        ${host ? `<button class="btn big primary" id="start">🌟 Start (${S.players.length} player${S.players.length === 1 ? '' : 's'})</button>` : `<p class="muted">Waiting for the host to start…</p>`}
        <button class="btn ghost" id="leave">Leave room</button>
      </div>
    </div>`;
  $('.lobby-scroll').scrollTop = keepScroll;
  $('#share').onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Space Party', text: `Join my Space Party room ${S.code}!`, url: shareUrl });
      else { await navigator.clipboard.writeText(shareUrl); toast('Invite link copied'); }
    } catch { /* cancelled */ }
  };
  $('#leave').onclick = () => { leaveRoom(); renderHome(); };
  if (!host) return;
  const send = patch => act({ t: 'settings', settings: patch });
  app.querySelectorAll('.seg').forEach(seg => seg.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    send({ [seg.dataset.key]: +b.dataset.v });
  });
  $('#shrink').onchange = e => send({ shrink: e.target.checked });
  app.querySelectorAll('.stepper').forEach(el => el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    send({ secs: Math.max(3, Math.min(30, st.secs + +b.dataset.d)) });
  });
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => {
    const cats = new Set(st.cats);
    cats.has(c.dataset.cat) ? cats.delete(c.dataset.cat) : cats.add(c.dataset.cat);
    if (!cats.size) return toast('Pick at least one topic group');
    send({ cats: [...cats] });
  });
  $('#start').onclick = () => { sfx('start'); act({ t: 'start' }); };
}

// ───────────────────────── GAME SCREEN ─────────────────────────
const game = { mounted: false };

// keep the keyboard up: taps elsewhere in the game must not steal focus from the input
app.addEventListener('mousedown', e => {
  if (!game.mounted) return;
  if (e.target.closest('input, .menu, .overlay button, #menu')) return;
  e.preventDefault();
});

function mountGame() {
  app.className = 'screen game';
  app.innerHTML = `
    <header class="topbar">
      <button class="icon-btn" id="menu" aria-label="Menu">☰</button>
      <div class="topic"><span class="t-emoji"></span><span class="t-title"></span></div>
      <div class="t-count" title="Answers found"></div>
    </header>
    <div class="feed" aria-live="polite"></div>
    <section class="arena">
      <div class="ring"></div>
      <div class="star-wrap"><div class="star">${starSVG()}</div><div class="boom-fx"></div></div>
      <div class="bubble"></div>
    </section>
    <div class="status"></div>
    <form class="dock" autocomplete="off">
      <input id="answer" class="answer" type="text" dir="auto" inputmode="text" enterkeyhint="send"
        autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="60" placeholder="Type an answer…">
      <button class="send" type="submit" aria-label="Send">➤</button>
    </form>
    <div class="overlay" hidden></div>
    <div class="menu" hidden>
      <button class="btn" id="mute"></button>
      <button class="btn" id="howto">How to play</button>
      <button class="btn ghost" id="quit">Leave game</button>
    </div>`;
  game.mounted = true;
  game.input = $('#answer');
  game.arena = $('.arena');
  game.ring = $('.ring');
  game.star = $('.star');
  game.feed = $('.feed');
  game.avatars = new Map();
  game.feedN = 0;

  $('.dock').onsubmit = e => {
    e.preventDefault();
    const text = game.input.value.trim();
    if (!text) return;
    if (S.phase !== 'turn' || S.turn.pid !== me.id) { shake(); toast(S.phase === 'turn' ? 'Not your turn yet — keep it ready!' : 'Hold on…'); return; }
    act({ t: 'answer', text });
  };
  let lastSent = 0, pending = null;
  game.input.addEventListener('input', () => {
    if (S?.phase !== 'turn' || S.turn.pid !== me.id) return;
    const text = game.input.value;
    typing = { pid: me.id, text }; renderTyping();
    const send = () => { lastSent = Date.now(); net?.send('typing', { id: me.id, text: game.input.value }); };
    clearTimeout(pending);
    if (Date.now() - lastSent > 120) send(); else pending = setTimeout(send, 120);
  });
  $('#menu').onclick = () => { const m = $('.menu'); m.hidden = !m.hidden; $('#mute').textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on'; };
  $('#mute').onclick = () => { setMuted(!isMuted()); $('#mute').textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on'; };
  $('#howto').onclick = () => { $('.menu').hidden = true; showHowTo(); };
  $('#quit').onclick = () => { if (confirm('Leave this game?')) { leaveRoom(); renderHome(); } };
  game.arena.addEventListener('click', () => game.input.focus());
  layoutArena();
  // on the host's phone this runs inside the Start tap, so iOS allows the keyboard to open right away
  try { game.input.focus({ preventScroll: true }); } catch { /* ignore */ }
}

function layoutArena() {
  if (!game.mounted || !S) return;
  const r = game.arena.getBoundingClientRect();
  const w = r.width, h = r.height;
  const players = S.players.filter(p => !p.spectator || p.alive);
  const n = Math.max(players.length, 1);
  const minSide = Math.min(w, h);
  const size = Math.max(30, Math.min(68, minSide / 4.2, (Math.PI * Math.min(w, h * 1.4)) / (n * 1.25)));
  game.size = size;
  // each avatar is its body plus name/hearts/bar underneath (~size*.14 + 32px)
  const below = size * .14 + 32;
  const rx = Math.max(10, w / 2 - size * .7 - 4);
  const yMin = size * .62 + 4, yMax = h - below - size / 2;
  const cy = (yMin + yMax) / 2;
  const ry = Math.max(10, (yMax - yMin) / 2);
  const starSize = Math.max(54, Math.min(Math.min(rx, ry) * 1.15, 220));
  root.style.setProperty('--star', starSize + 'px');
  game.arena.style.setProperty('--cy', cy + 'px');
  root.style.setProperty('--av', size + 'px');
  // stable seat order, starting at the bottom (closest to the dock) for "me"
  const meIdx = Math.max(0, players.findIndex(p => p.id === me.id));
  const seen = new Set();
  players.forEach((p, i) => {
    const k = (i - meIdx + n) % n;
    const ang = Math.PI / 2 + (k / n) * Math.PI * 2;
    const x = w / 2 + rx * Math.cos(ang);
    const y = cy + ry * Math.sin(ang);
    let el = game.avatars.get(p.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'av';
      el.innerHTML = `<div class="av-ring"></div><div class="av-body"></div><div class="av-name"></div><div class="av-hearts"></div><div class="av-bar"><i></i></div>`;
      game.arena.appendChild(el);
      game.avatars.set(p.id, el);
    }
    el.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
    el.dataset.ang = ang;
    seen.add(p.id);
  });
  for (const [id, el] of game.avatars) if (!seen.has(id)) { el.remove(); game.avatars.delete(id); }
  updateAvatars();
}

function updateAvatars() {
  for (const p of S.players) {
    const el = game.avatars.get(p.id);
    if (!el) continue;
    const key = p.critter + p.color;
    const body = el.querySelector('.av-body');
    if (body.dataset.key !== key) { body.innerHTML = critterSVG(p.critter, p.color); body.dataset.key = key; }
    el.querySelector('.av-name').textContent = p.name + (p.id === me.id ? ' (you)' : '');
    const maxH = S.settings.hearts + 2;
    el.querySelector('.av-hearts').innerHTML = p.alive ? '<b>♥</b>'.repeat(Math.min(p.hearts, maxH)) : '💀';
    el.querySelector('.av-bar i').style.width = (p.bar / S.settings.bonus * 100) + '%';
    el.classList.toggle('active', S.phase === 'turn' && S.turn?.pid === p.id);
    el.classList.toggle('dead', !p.alive);
    el.classList.toggle('off', !p.on);
    el.classList.toggle('me', p.id === me.id);
    el.style.setProperty('--c', p.color);
  }
}

function updateGame(prev) {
  // re-layout if the roster changed
  const ids = S.players.map(p => p.id + (p.spectator ? 's' : '')).join();
  if (ids !== game.ids) { game.ids = ids; layoutArena(); } else updateAvatars();

  $('.t-emoji').textContent = S.topic?.emoji || '🪐';
  $('.t-title').textContent = S.topic?.title || '';
  $('.t-count').textContent = S.topic ? `${S.used.length}/${S.topic.total}` : '';
  if (prev?.topic?.id !== S.topic?.id) { game.feed.innerHTML = ''; game.feedN = 0; }

  // feed of accepted answers this topic
  if (S.topic && S.used.length > game.feedN) {
    for (const u of S.used.slice(game.feedN)) addFeed(u.a ?? '?', u.tier, P(u.by));
    game.feedN = S.used.length;
  }

  // events (animations / sounds)
  if (S.ev && S.ev.n !== lastEv) {
    const firstSync = lastEv === 0 && prev == null;
    lastEv = S.ev.n;
    if (!firstSync) playEvent(S.ev);
  }

  const myTurn = S.phase === 'turn' && S.turn.pid === me.id;
  const mine = P(me.id);
  game.input.placeholder = !mine || mine.spectator ? 'Watching — you join next game'
    : !mine.alive ? 'You\'re out — cheer them on!'
    : myTurn ? 'Your turn! Type an answer…' : 'Get your next answer ready…';
  app.classList.toggle('my-turn', myTurn);
  if (myTurn && prev?.turn?.pid !== me.id) { sfx('yourturn'); }

  // status line
  const cur = S.turn && P(S.turn.pid);
  const status = $('.status');
  if (S.phase === 'turn') status.innerHTML = myTurn ? `<b class="you">Your turn!</b>` : `<b style="color:${cur.color}">${esc(cur.name)}</b>'s turn`;
  else if (S.phase === 'intro') status.textContent = 'New topic!';
  else if (S.phase === 'boom') status.textContent = '💥 Supernova!';
  else if (S.phase === 'recap') status.textContent = 'Topic over';
  else status.textContent = '';

  if (S.phase !== 'turn') { typing = { pid: null, text: '' }; }
  renderTyping();
  renderOverlay(prev);
  // make the star look at the active player
  if (cur && game.avatars.get(cur.id)) {
    const a = +game.avatars.get(cur.id).dataset.ang;
    game.star.style.setProperty('--lx', (Math.cos(a) * 3).toFixed(1) + 'px');
    game.star.style.setProperty('--ly', (Math.sin(a) * 3).toFixed(1) + 'px');
  }
}

function addFeed(label, tier, p) {
  const el = document.createElement('div');
  el.className = 'chip-ans t' + tier;
  el.innerHTML = `<span class="dot" style="background:${p?.color || '#fff'}"></span>${esc(label)}<em>${TIER_NAMES[tier]}</em>`;
  game.feed.prepend(el);
  while (game.feed.children.length > 12) game.feed.lastChild.remove();
}

function renderTyping() {
  if (!game.mounted) return;
  const b = $('.bubble');
  const show = S?.phase === 'turn' && typing.pid === S.turn.pid && typing.text && typing.pid !== me.id;
  b.textContent = show ? typing.text : '';
  b.classList.toggle('on', !!show);
}

function renderStarProgress() {
  if (!S) return;
  let prog = 0;
  if (S.phase === 'turn') {
    const left = Math.max(0, turnEndsLocal - performance.now());
    prog = 1 - left / S.turn.dur;
    const el = game.avatars.get(S.turn.pid);
    if (el) el.style.setProperty('--prog', prog.toFixed(3));
  }
  const st = game.star;
  if (S.phase === 'boom') { st.style.setProperty('--p', 0); return; }
  st.style.setProperty('--p', prog.toFixed(3));
  st.classList.toggle('hot', S.phase === 'turn' && prog > .72);
  if (prog > .7 && S.phase === 'turn') {
    const now = performance.now();
    const gap = prog > .9 ? 220 : 420;
    if (!game.lastTick || now - game.lastTick > gap) { game.lastTick = now; sfx('tick', prog); }
  }
}

function playEvent(ev) {
  if (ev.kind === 'ok') {
    const p = P(ev.pid);
    sfx('ok', ev.tier);
    const el = game.avatars.get(ev.pid);
    if (el) {
      const pop = document.createElement('div');
      pop.className = 'pop t' + ev.tier;
      pop.textContent = `+${ev.pts} ${TIER_NAMES[ev.tier]}`;
      el.appendChild(pop);
      setTimeout(() => pop.remove(), 1400);
      if (ev.bonus) {
        const b = document.createElement('div');
        b.className = 'pop bonus';
        b.textContent = '+1 ♥';
        el.appendChild(b);
        setTimeout(() => b.remove(), 1600);
        sfx('bonus');
      }
    }
    if (ev.pid === me.id) game.input.value = '';
    game.star.classList.remove('gulp'); void game.star.offsetWidth; game.star.classList.add('gulp');
    if (ev.tier >= 3 && ev.a) toast(`${p?.name} found ${ev.tier === 3 ? 'an' : 'a'} ${TIER_NAMES[ev.tier]} one: ${ev.a}!`);
  } else if (ev.kind === 'boom') {
    sfx('boom');
    const fx = $('.boom-fx');
    fx.innerHTML = Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2, d = 60 + Math.random() * 90;
      return `<i style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;--h:${Math.floor(Math.random() * 60)}"></i>`;
    }).join('');
    app.classList.remove('boom'); void app.offsetWidth; app.classList.add('boom');
    setTimeout(() => app.classList.remove('boom'), 1200);
    const el = game.avatars.get(ev.pid);
    if (el) {
      el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
      const o = document.createElement('div');
      o.className = 'pop ouch'; o.textContent = ev.out ? 'OUT!' : '-1 ♥';
      el.appendChild(o); setTimeout(() => o.remove(), 1500);
    }
    if (ev.pid === me.id) { game.input.value = ''; navigator.vibrate?.(200); }
  } else if (ev.kind === 'over') sfx('win');
}

function onReject({ why, by }) {
  if (!game.mounted) return;
  shake();
  sfx('bad');
  if (why === 'used') { toast(`Already said${by ? ' by ' + by : ''}!`); game.input.value = ''; }
  else if (why === 'nope') toast('Not on the list — try another!');
}

function shake() {
  const d = $('.dock');
  d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake');
}

// ───────────────────────── overlays ─────────────────────────
function renderOverlay(prev) {
  const ov = $('.overlay');
  if (S.phase === 'intro') {
    if (prev?.phase === 'intro' && prev?.topic?.id === S.topic.id) return;
    ov.hidden = false;
    ov.className = 'overlay intro';
    ov.innerHTML = `<div class="card pop-in"><div class="lbl">Round ${S.round} · ${esc(S.topic.cat)}</div>
      <div class="big-emoji">${S.topic.emoji}</div><h2>${esc(S.topic.title)}</h2>
      <p class="muted">${S.topic.total.toLocaleString()} answers in orbit · rarer = more points</p></div>`;
    sfx('topic');
  } else if (S.phase === 'recap') {
    if (prev?.phase === 'recap') return;
    ov.hidden = false;
    ov.className = 'overlay recap';
    const miss = S.missed || [];
    ov.innerHTML = `<div class="card pop-in"><div class="lbl">${esc(S.topic.title)}</div><h2>Missed in orbit</h2>
      <div class="missed">${miss.map(a => `<span class="chip-ans t${a[1]}">${esc(a[0])}<em>${TIER_NAMES[a[1]]}</em></span>`).join('') || '<p class="muted">You found every single one! 🤯</p>'}</div>
      <p class="muted">Next topic coming up…</p></div>`;
  } else if (S.phase === 'over') {
    if (prev?.phase === 'over') return;
    ov.hidden = false;
    ov.className = 'overlay over';
    const w = S.winner && P(S.winner);
    const ranked = [...S.players].filter(p => !p.spectator).sort((a, b) => (b.alive - a.alive) || (b.out || 0) - (a.out || 0) || b.score - a.score);
    ov.innerHTML = `<div class="card pop-in">
      ${w ? `<div class="winner">${critterSVG(w.critter, w.color)}</div><h2>${esc(w.name)} wins!</h2>` : `<h2>Game over</h2>`}
      <ol class="standings">${ranked.map(p => `<li><span class="mini">${critterSVG(p.critter, p.color)}</span><b>${esc(p.name)}</b><span>${p.score} pts</span>
        ${p.best ? `<small class="t${p.best.tier}">Best: ${esc(p.best.label)} (${TIER_NAMES[p.best.tier]})</small>` : ''}</li>`).join('')}</ol>
      ${S.hostId === me.id ? `<button class="btn big primary" id="again">Play again</button><button class="btn ghost" id="tolobby">Back to lobby</button>` : `<p class="muted">Waiting for the host…</p>`}
      <button class="btn ghost" id="home">Leave</button></div>`;
    $('#again')?.addEventListener('click', () => act({ t: 'start' }));
    $('#tolobby')?.addEventListener('click', () => act({ t: 'lobby' }));
    $('#home').addEventListener('click', () => { leaveRoom(); renderHome(); });
  } else if (!ov.hidden) {
    ov.hidden = true;
    ov.innerHTML = '';
  }
}

function showHowTo() {
  const ov = $('.overlay');
  ov.hidden = false;
  ov.className = 'overlay how';
  ov.innerHTML = `<div class="card pop-in"><h2>How to play</h2>
    <ul class="how-list">
      <li>🪐 Everyone gets the same topic. Take turns naming something that fits.</li>
      <li>⭐ The star swells while you think. If it goes supernova on your turn, you lose a ❤️.</li>
      <li>🔁 Once someone loses a ❤️, the topic changes when the turn comes back around to them.</li>
      <li>💎 Rarer answers earn more fuel: Common 1 · Uncommon 2 · Rare 3 · Epic 5 · Legendary 8.</li>
      <li>⛽ Fill the fuel bar (${S?.settings?.bonus ?? 30} points) to earn an extra ❤️.</li>
      <li>🏆 Last critter floating wins!</li>
    </ul><button class="btn big primary" id="ok">Got it</button></div>`;
  $('#ok').onclick = () => { ov.hidden = true; render(S); };
}

// ───────────────────────── toast ─────────────────────────
let toastT;
// Every phone in a room must run the same version: they send each other answers in the newest format.
// A phone that is behind the host reloads itself (once per version); if the host is behind, everyone is told.
function checkVersion(hostVer = 0, code) {
  if (hostVer === APP_VERSION) { $('.ver-banner')?.remove(); return false; }
  if (hostVer > APP_VERSION) {
    let tried = null;
    try { tried = sessionStorage.getItem('sp-reload'); sessionStorage.setItem('sp-reload', String(hostVer)); sessionStorage.setItem('sp-rejoin', code || ''); } catch {}
    if (tried !== String(hostVer)) { location.reload(); return true; }
  }
  if (!$('.ver-banner')) {
    const b = document.createElement('div');
    b.className = 'ver-banner';
    b.textContent = hostVer > APP_VERSION
      ? '⚠️ The host has a newer version. Reload this page to keep playing.'
      : '⚠️ The host is on an older version of Space Party. Ask them to reload the page.';
    document.body.appendChild(b);
  }
  return false;
}

function toast(msg) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2200);
}

// ───────────────────────── boot ─────────────────────────
syncViewport();
dbReady.then(() => renderHome()).catch(() => renderHome('Could not load the topic database.'));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// debugging / tests
window.__sp = { get S() { return S; }, me, get isHost() { return isHost; } };
