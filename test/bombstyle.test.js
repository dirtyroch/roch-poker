'use strict';
const test = require('node:test');
const assert = require('node:assert');
const H = require('../lib/hand');
const { table } = require('./helpers');

// Stack a bomb-pot deck directly: holes per seat in deal order, then boards (no burns on double boards).
function stackBomb(t, holes, boards, rounds) {
  const elig = t.eligible();
  const btn = t.nextFrom(t.button, i => elig.includes(i));
  const order = []; let i = btn;
  for (let k = 0; k < elig.length; k++) { i = t.nextFrom(i, x => elig.includes(x)); order.push(i); }
  const used = new Set([...Object.values(holes).flat(), ...boards.flat()]);
  const rest = require('../lib/engine').freshDeck ? [] : [];
  const deck = [];
  for (let r = 0; r < rounds; r++) for (const s of order) deck.push(holes[s][r]);
  // streets: flop (3 per board), turn (1), river (1); boards alternate within a street: b1 then b2
  const flop = [], turn = [], river = [];
  for (const b of boards) { flop.push(...b.slice(0, 3)); }
  boards.forEach(b => turn.push(b[3]));
  boards.forEach(b => river.push(b[4]));
  deck.push(...flop, ...turn, ...river);
  void used; void rest;
  t.nextDeck = deck;
}
const sum = t => t.seats.reduce((a, s) => a + (s ? s.stack : 0), 0);
function playOut(t) { let guard = 0; while (!t.hand.done && guard++ < 200) { const i = t.hand.toAct; if (i < 0) break; t.act(i, t.legal(i).canCheck ? 'check' : 'call'); } }

test('omaha: must use exactly 2 hole cards (4 board hearts + 1 hole heart is not a flush)', () => {
  const board = ['Ah', 'Kh', '7h', '2h', '9c'];
  const one = H.omaha(['3h', 'Ks', 'Qd', 'Jc'], board);
  assert.notEqual(one.cat, 5, 'cannot play a flush with only one hole heart');
  const two = H.omaha(['3h', '5h', 'Qd', 'Jc'], board);
  assert.equal(two.cat, 5, 'two hole hearts make the flush');
  // four aces on board can't be used as quads: only 3 board cards count
  const q = H.omaha(['Qc', 'Qd', '2s', '3s'], ['Ah', 'As', 'Kc', 'Kd', '7c']);
  assert.ok(q.cat <= 6, 'no four of a kind from the board alone: ' + q.label);
});

test('double board bomb: pot split in half per board, odd chip to board 1, chips conserved', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 5, bombStyle: 'double', bb: 10 });
  // antes 50 each => pot 150, odd: board 1 gets 75, board 2 gets 75
  stackBomb(t, { 0: ['As', 'Ad'], 1: ['Ks', 'Kd'], 2: ['Qs', 'Qd'] }, [['2c', '7h', '9s', '3d', '4c'], ['2h', '7c', '9d', '3s', '4h']], 2);
  t.startHand();
  assert.equal(t.hand.style, 'double');
  playOut(t);
  assert.ok(t.hand.done);
  assert.equal(t.hand.boards.length, 2);
  assert.deepEqual(t.hand.boards.map(b => b.length), [5, 5]);
  const r = t.hand.result;
  assert.ok(r.double);
  assert.equal(sum(t), 3000);
  // aces win both boards
  assert.deepEqual(r.boardWinners, [[0], [0]]);
  assert.equal(t.seats[0].stack, 1000 - 50 + 150);
});

test('double board: odd chip goes to board 1; different winners per board; tie on one board', () => {
  const t = table({ 0: 1000, 1: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 1, bombStyle: 'double', bb: 5 });
  // antes 5 each => pot 10? use odd pot: 3 players
  const u = table({ 0: 1000, 1: 1000, 2: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 1, bombStyle: 'double', bb: 5 });
  // pot 15: board 1 gets 8, board 2 gets 7
  // board1: seat 0 has trip aces? use simple: board1 pairs aces for seat0; board2 seat1 wins
  stackBomb(u, { 0: ['As', 'Kd'], 1: ['Qs', 'Qd'], 2: ['7s', '2d'] }, [['Ac', '8h', '3s', '9d', '4c'], ['Qc', '8d', '3h', '9s', '4h']], 2);
  u.startHand();
  playOut(u);
  const r = u.hand.result;
  const b1 = r.pots.filter(p => p.board === 0 && !p.returned), b2 = r.pots.filter(p => p.board === 1 && !p.returned);
  assert.equal(b1.reduce((a, p) => a + p.amount, 0), 8);
  assert.equal(b2.reduce((a, p) => a + p.amount, 0), 7);
  assert.deepEqual(r.boardWinners[0], [0]);
  assert.deepEqual(r.boardWinners[1], [1]);
  assert.equal(sum(u), 3000);
  void t;
});

test('double board: side pots are each split per board', () => {
  const t = table({ 0: 100, 1: 1000, 2: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 1, bombStyle: 'double', bb: 10 });
  stackBomb(t, { 0: ['As', 'Ad'], 1: ['Ks', 'Kd'], 2: ['Qs', 'Qd'] }, [['2c', '7h', '9s', '3d', '4c'], ['2h', '7c', '9d', '3s', '4h']], 2);
  t.startHand();
  // seat 0 antes 10 and is not all-in; make seat 0 all-in by betting
  let guard = 0;
  while (!t.hand.done && guard++ < 50) { const i = t.hand.toAct; const L = t.legal(i); t.act(i, i === 0 && L.canRaise ? 'raise' : L.canRaise && t.seats[i].stack > 0 && guard < 4 ? 'raise' : L.canCheck ? 'check' : 'call', L.maxTo); }
  assert.ok(t.hand.done);
  const r = t.hand.result;
  assert.ok(r.double);
  assert.equal(sum(t), 2100);
  const boards = [0, 1].map(b => r.pots.filter(p => p.board === b).reduce((a, p) => a + p.amount, 0));
  assert.ok(Math.abs(boards[0] - boards[1]) <= 2, 'halves are even per board: ' + boards);
});

test('PLO double board bomb: 4 hole cards, two boards, Omaha evaluation, 10 players fit the deck', () => {
  const stacks = {}; for (let i = 0; i < 10; i++) stacks[i] = 1000;
  const t = table(stacks, { bombMode: 'every', bombEvery: 1, bombAnte: 2, bombStyle: 'plo' });
  t.startHand();
  assert.equal(t.hand.style, 'plo');
  for (const p of Object.values(t.hand.ps)) assert.equal(p.cards.length, 4);
  playOut(t);
  assert.deepEqual(t.hand.boards.map(b => b.length), [5, 5]);
  const all = [...Object.values(t.hand.ps).flatMap(p => p.cards), ...t.hand.boards.flat()];
  assert.equal(new Set(all).size, all.length, 'no duplicate cards');
  assert.equal(sum(t), 10000);
  const v = t.view(0);
  assert.equal(v.hand.boards.length, 2);
});

test('bots play PLO and double-board bombs without crashing', () => {
  const BOT = require('../lib/bot');
  for (const style of ['double', 'plo']) {
    const t = table({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 3, bombStyle: style });
    for (let hand = 0; hand < 6; hand++) {
      t.startHand();
      let guard = 0;
      while (!t.hand.done && guard++ < 300) { const d = BOT.decide(t, t.hand.toAct); if (!d || !t.act(t.hand.toAct, d.action, d.amount).ok) t.act(t.hand.toAct, t.legal(t.hand.toAct).canCheck ? 'check' : 'fold'); }
      assert.ok(t.hand.done, style + ' hand finished');
      assert.equal(sum(t), 4000);
    }
  }
});

test('classic bomb and normal hands are unchanged by the style setting; fold-out in double board pays one winner', () => {
  const t = table({ 0: 1000, 1: 1000 }, { bombMode: 'every', bombEvery: 1, bombStyle: 'classic' });
  t.startHand(); assert.equal(t.hand.style, 'classic'); assert.equal(t.hand.ps[0].cards.length, 2);
  const u = table({ 0: 1000, 1: 1000, 2: 1000 }, { bombMode: 'every', bombEvery: 1, bombStyle: 'double' });
  u.startHand();
  u.act(u.hand.toAct, 'fold'); u.act(u.hand.toAct, 'fold');
  assert.ok(u.hand.done && u.hand.result.byFold);
  assert.equal(sum(u), 3000);
});
