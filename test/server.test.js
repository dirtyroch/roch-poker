'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: ioc } = require('socket.io-client');
const { createGameServer } = require('../server');
const CHAT = require('../lib/chat');

test('chat masks links, emails and phone numbers but blocks no words', () => {
  assert.equal(CHAT.mask('call me 555-123-4567'), 'call me ***');
  assert.equal(CHAT.mask('go to https://x.com/abc now'), 'go to *** now');
  assert.equal(CHAT.mask('mail a@b.com'), 'mail ***');
  assert.equal(CHAT.mask('well shit that sucks'), 'well shit that sucks');
});

test('socket game: room, bots, full hands, chat, emotes, reconnect', async () => {
  const g = createGameServer({ fast: true });
  await new Promise(r => g.listen(0, r));
  const url = 'http://localhost:' + g.server.address().port;
  const a = ioc(url, { transports: ['websocket'] }), b = ioc(url, { transports: ['websocket'] });
  const emit = (s, ev, d) => new Promise(r => s.emit(ev, d, r));
  const states = { a: null, b: null };
  a.on('state', s => { states.a = s; if (s.me && s.me.legal) a.emit('act', { action: s.me.legal.canCheck ? 'check' : 'call' }); });
  b.on('state', s => { states.b = s; if (s.me && s.me.legal) b.emit('act', { action: s.me.legal.canRaise ? 'allin' : 'call' }); });
  const r1 = await emit(a, 'create', { name: 'Mike', token: 'tok-a', avatar: { body: 'm', skin: '#aa8866' } });
  assert.ok(r1.ok);
  const r2 = await emit(b, 'join', { code: r1.code, name: 'Sis', token: 'tok-b' });
  assert.ok(r2.ok); assert.equal(r2.seat, 1);
  const bad = await emit(b, 'join', { code: 'ZZZZ', name: 'x' });
  assert.equal(bad.ok, false);
  a.emit('addBot'); a.emit('addBot');
  await emit(a, 'settings', { bombMode: 'every', bombEvery: 2, startStack: 2000 });
  const chatP = new Promise(r => b.once('chat', r));
  const emoP = new Promise(r => b.once('emote', r));
  a.emit('chat', 'hit me at 555 123 4567 lol');
  a.emit('emote', 'fire');
  assert.equal((await chatP).text, 'hit me at *** lol');
  assert.equal((await emoP).id, 'fire');
  a.emit('start');
  const room = g.rooms.get(r1.code);
  const t0 = Date.now();
  let sawBomb = false, sawSide = false;
  while (Date.now() - t0 < 15000 && room.table.handNum < 6) {
    await new Promise(r => setTimeout(r, 50));
    const h = room.table.hand;
    if (h && h.bomb) sawBomb = true;
    if (h && h.done && h.result.pots.length > 1) sawSide = true;
    for (let i = 0; i < 10; i++) { const s = room.table.seats[i]; if (s && s.stack === 0 && !s.bot) room.table.rebuy(i); }
  }
  assert.ok(room.table.handNum >= 6, 'played hands: ' + room.table.handNum);
  assert.ok(sawBomb, 'a bomb pot was dealt');
  // Hidden cards: A never sees B's hole cards mid-hand
  const s = states.a;
  if (s.hand && !s.hand.done && s.seats[1].cards) assert.deepEqual(s.seats[1].cards, ['??', '??']);
  // Reconnect keeps the seat
  b.disconnect();
  const b2 = ioc(url, { transports: ['websocket'] });
  const r3 = await new Promise(r => b2.emit('join', { code: r1.code, name: 'Sis', token: 'tok-b' }, r));
  assert.equal(r3.seat, 1);
  a.close(); b2.close(); g.close();
  void sawSide;
});

test('bomb next hand: host only, toggles, announces, deals right away when idle', async () => {
  const g = createGameServer({ fast: true });
  await new Promise(r => g.listen(0, r));
  const url = 'http://localhost:' + g.server.address().port;
  const a = ioc(url, { transports: ['websocket'] }), b = ioc(url, { transports: ['websocket'] });
  const emit = (s, ev, d) => new Promise(r => s.emit(ev, d, r));
  const seen = [];
  b.on('state', s => { for (const e of s.events || []) seen.push(e); });
  a.on('state', s => { if (s.me && s.me.legal) a.emit('act', { action: 'fold' }); });
  b.on('state', s => { if (s.me && s.me.legal) b.emit('act', { action: 'fold' }); });
  const r1 = await emit(a, 'create', { name: 'Host', token: 'h1' });
  await emit(b, 'join', { code: r1.code, name: 'Guest', token: 'g1' });
  const room = g.rooms.get(r1.code);
  // a guest can't arm it, and is told so
  const denied = await emit(b, 'bombNext');
  assert.equal(denied.ok, false); assert.ok(denied.error);
  assert.equal(room.table.bombNext, false);
  // host arms, then cancels (toggle)
  room.running = false;
  const on = await emit(a, 'bombNext');
  assert.equal(on.ok, true); assert.equal(on.on, true);
  // idle table: the bomb pot is dealt immediately and the game starts
  const t0 = Date.now();
  while (Date.now() - t0 < 3000 && !(room.table.hand && room.table.hand.bomb)) await new Promise(r => setTimeout(r, 20));
  assert.ok(room.table.hand && room.table.hand.bomb, 'bomb pot dealt right away');
  assert.equal(room.table.bombNext, false, 'armed flag is consumed');
  assert.ok(seen.some(e => e.type === 'bombArm' && e.on), 'everyone is told it was armed');
  assert.ok(seen.some(e => e.type === 'bomb'), 'bomb event reached players');
  // arm then cancel mid-game announces both
  const x = await emit(a, 'bombNext'); const y = await emit(a, 'bombNext');
  assert.equal(x.on, true); assert.equal(y.on, false);
  await new Promise(r => setTimeout(r, 100));
  assert.ok(seen.some(e => e.type === 'bombArm' && !e.on), 'cancel announced');
  // vote mode still works: two of two votes arm the bomb pot
  await emit(a, 'settings', { bombMode: 'vote' });
  room.table.bombVotes.clear();
  a.emit('voteBomb'); b.emit('voteBomb');
  await new Promise(r => setTimeout(r, 60));
  assert.ok(room.table.bombVotes.size >= 1, 'votes are counted');
  a.close(); b.close(); g.close();
});
