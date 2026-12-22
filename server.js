'use strict';
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { Table, MAX_SEATS } = require('./lib/engine');
const BOT = require('./lib/bot');
const CHAT = require('./lib/chat');
const CONFIG = require('./lib/config');

const CODE_CHARS = 'BCDFGHJKLMNPQRSTVWXZ';
const BOT_NAMES = ['Bot Bubba', 'Bot Dottie', 'Bot Earl', 'Bot Lulu', 'Bot Hank', 'Bot Pearl', 'Bot Vinnie', 'Bot Rosa', 'Bot Duke'];
const LIMITS = { sb: [1, 5000], bb: [2, 10000], startStack: [100, 1000000], bombEvery: [2, 50], bombAnte: [1, 20], actionTime: [10, 90] };

function createGameServer(opts = {}) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: false } });
  const rooms = new Map();
  const fast = !!opts.fast; // tests: shorter pauses
  const T = { bot: fast ? [30, 60] : [700, 1600], next: fast ? 150 : 5200, nextFold: fast ? 100 : 2600, gone: fast ? 300 : 6000, bombGap: fast ? 80 : 1500 };

  app.get(['/health', '/healthz'], (_req, res) => res.json({ ok: true, rooms: rooms.size }));
  app.get('/config.js', (_req, res) => { res.type('application/javascript').send('window.GAME=' + JSON.stringify(CONFIG) + ';'); });
  app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

  function newCode() { let c; do { c = Array.from({ length: 4 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join(''); } while (rooms.has(c)); return c; }
  const cleanName = n => CHAT.clean(n).slice(0, 16) || 'Player';
  function cleanAvatar(a) {
    if (!a || typeof a !== 'object') return null;
    const out = {};
    for (const k of ['body', 'hat', 'shirt', 'face', 'glasses', 'hair']) if (typeof a[k] === 'string' && /^[a-z0-9-]{1,16}$/.test(a[k])) out[k] = a[k];
    for (const k of ['skin', 'shirtColor', 'hairColor', 'hatColor']) if (typeof a[k] === 'string' && /^#[0-9a-f]{6}$/i.test(a[k])) out[k] = a[k];
    return out;
  }

  function makeRoom(cfg) {
    const room = { code: newCode(), table: new Table({ cfg }), players: new Map(), host: null, running: false, timer: null, chat: [], limiter: CHAT.makeLimiter(), lastSeen: Date.now(), feed: [] };
    rooms.set(room.code, room);
    return room;
  }
  const playerBySeat = (room, seat) => [...room.players.values()].find(p => p.seat === seat);

  function send(room) {
    const t = room.table;
    const events = t.drain();
    for (const e of events) feedLine(room, e);
    const meta = { code: room.code, running: room.running, hostSeat: room.host ? (room.players.get(room.host) || {}).seat : -1,
      connected: t.seats.map((s, i) => { if (!s) return false; if (s.bot) return true; const p = playerBySeat(room, i); return !!(p && p.connected); }), feed: room.feed.slice(-6),
      turnMs: t.hand && !t.hand.done && t.hand.actionMs ? t.hand.actionMs : 0, turnLeft: t.hand && t.hand.actionMs ? Math.max(0, t.hand.actionMs - (Date.now() - t.hand.actionStart)) : 0 };
    for (const p of room.players.values()) {
      if (!p.socketId) continue;
      const v = t.view(p.seat);
      io.to(p.socketId).emit('state', Object.assign(v, meta, { mySeat: p.seat, isHost: p.token === room.host, events }));
    }
  }

  function feedLine(room, e) {
    const t = room.table, nm = i => (t.seats[i] ? t.seats[i].name : 'Seat ' + (i + 1));
    let s = '';
    const F = n => Number(n).toLocaleString('en-US');
    if (e.type === 'act') s = nm(e.seat) + ' ' + ({ fold: 'folds', check: 'checks', call: 'calls ' + F(e.amount), bet: 'bets ' + F(e.amount), raise: 'raises to ' + F(e.amount), allin: 'is ALL IN for ' + F(e.amount) }[e.action] || e.action);
    else if (e.type === 'bomb') s = '💣 Bomb pot! Everyone antes ' + F(e.ante);
    else if (e.type === 'bombArm') s = e.on ? '💣 ' + e.by + ' armed a bomb pot for the next hand' : e.by + ' canceled the bomb pot';
    else if (e.type === 'result') s = e.result.pots.filter(p => !p.returned).map(p => p.winners.map(nm).join(' & ') + ' win' + (p.winners.length > 1 ? '' : 's') + ' ' + F(p.amount) + (p.hand ? ' with ' + p.hand : '')).join(' · ');
    else if (e.type === 'deal') s = 'Hand #' + e.hand;
    if (s) { room.feed.push(s); if (room.feed.length > 30) room.feed.shift(); }
  }

  let closed = false;
  function pump(room) {
    clearTimeout(room.timer); room.timer = null;
    if (closed) return;
    const t = room.table, h = t.hand;
    if (h && !h.done && h.toAct >= 0) {
      const seat = h.toAct, s = t.seats[seat];
      const handNum = h.num, street = h.street, bet = h.currentBet;
      const stale = () => !(t.hand === h && !h.done && h.toAct === seat && h.street === street && h.currentBet === bet && h.num === handNum);
      if (s.bot) {
        const ms = T.bot[0] + Math.random() * (T.bot[1] - T.bot[0]);
        room.timer = setTimeout(() => { if (stale()) return; const d = BOT.decide(t, seat); if (!d || !t.act(seat, d.action, d.amount).ok) t.act(seat, t.legal(seat).canCheck ? 'check' : 'fold'); after(room); }, ms);
      } else {
        const p = playerBySeat(room, seat);
        const ms = (!p || !p.connected || s.sittingOut) ? T.gone : t.cfg.actionTime * 1000;
        h.actionStart = Date.now(); h.actionMs = ms;
        room.timer = setTimeout(() => { if (stale()) return; t.timeout(seat); after(room); }, ms);
      }
      return;
    }
    if (room.running && t.canStart()) {
      const wait = t.bombNext ? (h ? T.bombGap : 0) : !h ? 600 : (h.result && h.result.byFold ? T.nextFold : T.next);
      room.timer = setTimeout(() => { if (room.running && t.canStart()) { t.startHand(); after(room); } }, wait);
    }
  }
  function after(room) { pump(room); send(room); }

  function seatPlayer(room, token, name, avatar) {
    const seat = room.table.firstEmptySeat();
    if (seat < 0) return -1;
    room.table.sit(seat, { id: token, name, avatar });
    if (room.table.hand && !room.table.hand.done) {} // joins next hand automatically
    return seat;
  }

  io.on('connection', socket => {
    let room = null, me = null;
    const reply = (cb, x) => typeof cb === 'function' && cb(x);
    const isHost = () => room && me && room.host === me.token;

    function attach(r, token, name, avatar, cb) {
      let p = r.players.get(token);
      if (p && r.table.seats[p.seat] && r.table.seats[p.seat].id === token) { // reconnect
        p.socketId = socket.id; p.connected = true;
        if (avatar) r.table.seats[p.seat].avatar = avatar;
      } else {
        const seat = seatPlayer(r, token, name, avatar);
        if (seat < 0) return reply(cb, { ok: false, error: 'That table is full (10 players).' });
        p = { token, seat, socketId: socket.id, connected: true };
        r.players.set(token, p);
      }
      room = r; me = p; r.lastSeen = Date.now();
      socket.join(r.code);
      reply(cb, { ok: true, code: r.code, seat: p.seat });
      socket.emit('chatHistory', r.chat);
      after(r);
    }

    socket.on('create', (d = {}, cb) => {
      const token = typeof d.token === 'string' && d.token.length <= 64 ? d.token : crypto.randomUUID();
      const r = makeRoom({});
      r.host = token;
      attach(r, token, cleanName(d.name), cleanAvatar(d.avatar), cb);
    });
    socket.on('quickSolo', (d = {}, cb) => {
      const token = typeof d.token === 'string' && d.token.length <= 64 ? d.token : crypto.randomUUID();
      const r = makeRoom({});
      r.host = token;
      const botCount = Math.max(1, Math.min(9, Number(d.bots) || 3));
      attach(r, token, cleanName(d.name), cleanAvatar(d.avatar), cb);
      const t = r.table;
      for (let k = 0; k < botCount; k++) {
        const seat = t.firstEmptySeat();
        if (seat < 0) break;
        t.sit(seat, { id: 'bot' + seat + Date.now() + k, name: BOT_NAMES[k] || ('Bot ' + (k + 1)), bot: true, avatar: botAvatar(seat) });
      }
      r.running = true;
      after(r);
    });
    socket.on('join', (d = {}, cb) => {
      const r = rooms.get(String(d.code || '').toUpperCase().trim());
      if (!r) return reply(cb, { ok: false, error: 'No table with that code.' });
      const token = typeof d.token === 'string' && d.token.length <= 64 ? d.token : crypto.randomUUID();
      attach(r, token, cleanName(d.name), cleanAvatar(d.avatar), cb);
    });
    socket.on('settings', (d = {}, cb) => {
      if (!isHost()) return reply(cb, { ok: false });
      const c = room.table.cfg;
      for (const k of Object.keys(LIMITS)) if (d[k] !== undefined) { const n = Math.round(Number(d[k])); if (Number.isFinite(n)) c[k] = Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], n)); }
      if (['off', 'every', 'vote'].includes(d.bombMode)) c.bombMode = d.bombMode;
      if (['classic', 'double', 'plo'].includes(d.bombStyle)) c.bombStyle = d.bombStyle;
      if (c.sb >= c.bb) c.sb = Math.max(1, Math.floor(c.bb / 2));
      if (room.table.handNum === 0) for (const s of room.table.seats) if (s) s.stack = c.startStack;
      reply(cb, { ok: true }); after(room);
    });
    socket.on('start', () => { if (!isHost()) return; room.running = !room.running; after(room); });
    socket.on('addBot', () => {
      if (!isHost()) return;
      const t = room.table, seat = t.firstEmptySeat();
      if (seat < 0) return;
      const used = new Set(t.seats.filter(Boolean).map(s => s.name));
      const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot ' + (seat + 1);
      t.sit(seat, { id: 'bot' + seat + Date.now(), name, bot: true, avatar: botAvatar(seat) });
      after(room);
    });
    socket.on('removeBot', () => {
      if (!isHost()) return;
      const t = room.table;
      for (let i = MAX_SEATS - 1; i >= 0; i--) if (t.seats[i] && t.seats[i].bot && !t.seats[i].leaving) { t.leave(i); break; }
      after(room);
    });
    socket.on('bombNext', (d, cb) => {
      if (!room) return reply(cb, { ok: false });
      if (!isHost()) return reply(cb, { ok: false, error: 'Only the host can arm a bomb pot.' });
      const t = room.table, s = t.seats[me.seat];
      t.bombNext = !t.bombNext;
      t.emit({ type: 'bombArm', on: t.bombNext, by: s ? s.name : 'Host' });
      // Nothing in progress? Deal the bomb pot right away (pump starts it).
      if (t.bombNext && t.canStart()) room.running = true;
      reply(cb, { ok: true, on: t.bombNext });
      after(room);
    });
    socket.on('voteBomb', () => { if (!room) return; room.table.voteBomb(me.seat); after(room); });
    socket.on('act', (d = {}, cb) => {
      if (!room) return;
      const r = room.table.act(me.seat, String(d.action), d.amount);
      reply(cb, r);
      if (r.ok) after(room);
    });
    socket.on('rebuy', () => { if (room && room.table.rebuy(me.seat)) after(room); });
    socket.on('newSession', (d, cb) => {
      if (!isHost()) return reply(cb, { ok: false, error: 'Only the host can start a new session.' });
      room.table.resetSession();
      room.feed.push('🔄 New session started — stacks reset');
      room.running = true;
      reply(cb, { ok: true });
      after(room);
    });
    socket.on('sitBack', () => { if (!room) return; const s = room.table.seats[me.seat]; if (s) { s.sittingOut = false; s.timeouts = 0; } after(room); });
    socket.on('avatar', a => { if (!room) return; const s = room.table.seats[me.seat]; const av = cleanAvatar(a); if (s && av) { s.avatar = av; after(room); } });
    socket.on('chat', text => {
      if (!room || !room.limiter.allow(me.token)) return;
      const msg = CHAT.mask(text);
      if (!msg || !/[^*\s]/.test(msg)) return;
      const s = room.table.seats[me.seat];
      const line = { t: Date.now(), seat: me.seat, name: s ? s.name : '?', text: msg };
      room.chat.push(line); if (room.chat.length > CHAT.HISTORY) room.chat.shift();
      io.to(room.code).emit('chat', line);
    });
    socket.on('emote', id => {
      if (!room || !CHAT.EMOTES.includes(id) || !room.limiter.allow(me.token + ':e')) return;
      io.to(room.code).emit('emote', { seat: me.seat, id });
    });
    socket.on('leave', () => {
      if (!room) return;
      const r = room;
      r.table.leave(me.seat); r.players.delete(me.token);
      if (r.host === me.token) { const next = [...r.players.values()][0]; r.host = next ? next.token : null; }
      socket.leave(r.code); room = null; me = null;
      after(r);
    });
    socket.on('disconnect', () => {
      if (!room || !me) return;
      me.connected = false; me.socketId = null; room.lastSeen = Date.now();
      after(room);
    });
  });

  // Close tables nobody has used for 30 minutes.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [code, r] of rooms) if (![...r.players.values()].some(p => p.connected) && now - r.lastSeen > 30 * 60 * 1000) { clearTimeout(r.timer); rooms.delete(code); }
  }, 60 * 1000);
  sweep.unref();

  return {
    app, io, server, rooms,
    refresh: room => after(room),
    listen(port, cb) { return server.listen(port, cb); },
    close() { closed = true; for (const r of rooms.values()) clearTimeout(r.timer); io.close(); server.close(); },
  };
}

const SKINS = ['#f1c7a5', '#d9a27a', '#a86b45', '#6e4329', '#e8b98f', '#c58c5c', '#8d5a3b', '#f5d6bd', '#b97a50'];
const SHIRTS = ['suit', 'tee', 'hoodie', 'tux', 'polo', 'vest', 'suit', 'hoodie', 'tee'];
const HATS = ['cowboy', 'none', 'cap', 'fedora', 'beanie', 'none', 'top', 'visor', 'none'];
const COLORS = ['#2b59c3', '#c0392b', '#1e8449', '#7d3c98', '#d68910', '#17202a', '#117a65', '#a93226', '#5d6d7e'];
function botAvatar(i) {
  return { body: i % 2 ? 'f' : 'm', skin: SKINS[i % 9], shirt: SHIRTS[i % 9], shirtColor: COLORS[i % 9], hat: HATS[i % 9], hatColor: COLORS[(i + 4) % 9],
    face: ['smile', 'smirk', 'grin', 'poker', 'wink'][i % 5], glasses: ['none', 'shades', 'none', 'round', 'none', 'aviator'][i % 6], hair: ['short', 'long', 'curly', 'bun', 'buzz'][i % 5], hairColor: ['#2c1b10', '#6b3e1f', '#d4a54a', '#111111', '#8a2b0e'][i % 5] };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createGameServer().listen(port, () => console.log(CONFIG.GAME_NAME + ' on http://localhost:' + port));
}
module.exports = { createGameServer, botAvatar };
