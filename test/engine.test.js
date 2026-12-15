'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { table, stack, chips, mulberry } = require('./helpers');

test('3-handed blinds, button and first to act', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  t.startHand();
  assert.equal(t.button, 0); assert.equal(t.hand.sb, 1); assert.equal(t.hand.bb, 2);
  assert.equal(t.seats[1].stack, 995); assert.equal(t.seats[2].stack, 990);
  assert.equal(t.hand.toAct, 0);
  t.act(0, 'call'); t.act(1, 'call');
  assert.equal(t.hand.toAct, 2, 'big blind gets the option');
  const L = t.legal(2); assert.ok(L.canCheck); assert.ok(L.canRaise);
  t.act(2, 'check');
  assert.equal(t.hand.street, 'flop'); assert.equal(t.hand.board.length, 3);
  assert.equal(t.hand.toAct, 1, 'small blind acts first after the flop');
});

test('button rotates and skips empty seats', () => {
  const t = table({ 0: 1000, 3: 1000, 7: 1000 });
  const btns = [];
  for (let k = 0; k < 4; k++) { t.startHand(); btns.push(t.button); while (!t.hand.done) t.act(t.hand.toAct, 'fold'); }
  assert.deepEqual(btns, [0, 3, 7, 0]);
});

test('heads-up: button is small blind, acts first preflop and last after', () => {
  const t = table({ 2: 1000, 5: 1000 });
  t.startHand();
  assert.equal(t.button, 2); assert.equal(t.hand.sb, 2); assert.equal(t.hand.bb, 5);
  assert.equal(t.hand.toAct, 2);
  t.act(2, 'call'); assert.equal(t.hand.toAct, 5); t.act(5, 'check');
  assert.equal(t.hand.street, 'flop'); assert.equal(t.hand.toAct, 5, 'big blind acts first on the flop');
});

test('no-limit min raise: raise at least the last full raise, bets at least a big blind', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  t.startHand();
  assert.equal(t.legal(0).minTo, 20);
  assert.equal(t.act(0, 'raise', 15).ok, false);
  assert.ok(t.act(0, 'raise', 40).ok); // raise of 30
  assert.equal(t.legal(1).minTo, 70);
  assert.equal(t.act(1, 'raise', 60).ok, false);
  assert.ok(t.act(1, 'raise', 100).ok);
  assert.equal(t.legal(2).minTo, 160);
  t.act(2, 'fold'); t.act(0, 'call');
  assert.equal(t.hand.street, 'flop');
  assert.equal(t.legal(t.hand.toAct).minTo, 10);
  assert.equal(t.act(t.hand.toAct, 'bet', 5).ok, false);
});

test('short all-in raise does not reopen betting for players who already acted', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 130 });
  t.startHand(); // btn 0, sb 1, bb 2
  t.act(0, 'raise', 100); t.act(1, 'call');
  t.act(2, 'allin'); // to 130: only a 30 raise
  assert.equal(t.hand.currentBet, 130);
  const L = t.legal(0);
  assert.equal(L.toCall, 30); assert.equal(L.canRaise, false, 'cannot re-raise a short all-in');
  assert.equal(t.act(0, 'raise', 300).ok, false);
  t.act(0, 'call');
  assert.equal(t.legal(1).canRaise, false); t.act(1, 'call');
  assert.equal(t.hand.street, 'flop');
});

test('a full raise after a short all-in reopens it', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000, 3: 130 });
  t.startHand(); // btn 0, sb 1, bb 2, utg 3
  t.act(3, 'allin'); // 130 is a full raise (120 over 10)
  t.act(0, 'call'); t.act(1, 'raise', 400);
  assert.equal(t.legal(2).canRaise, true);
  t.act(2, 'fold');
  assert.equal(t.legal(0).canRaise, true);
});

test('all-in side pots: short stack wins main, middle wins side, big gets the rest back', () => {
  const t = table({ 0: 1000, 1: 100, 2: 300 }); // btn 0, sb 1, bb 2
  stack(t, { 0: ['2c', '3d'], 1: ['As', 'Ad'], 2: ['Ks', 'Kd'] }, ['7h', '8c', '9d', 'Jc', '4s']);
  const before = chips(t);
  t.startHand();
  t.act(0, 'allin'); t.act(1, 'allin'); t.act(2, 'allin');
  assert.ok(t.hand.done); assert.equal(t.hand.board.length, 5);
  const r = t.hand.result;
  assert.equal(r.pots[0].amount, 300); assert.deepEqual(r.pots[0].winners, [1]);
  assert.equal(r.pots[1].amount, 400); assert.deepEqual(r.pots[1].winners, [2]);
  assert.equal(r.pots[2].amount, 700); assert.equal(r.pots[2].returned, true);
  assert.equal(t.seats[1].stack, 300); assert.equal(t.seats[2].stack, 400); assert.equal(t.seats[0].stack, 700);
  assert.equal(chips(t), before);
  assert.deepEqual(Object.keys(r.shown).map(Number).sort(), [0, 1, 2], 'all-in hands are tabled');
});

test('folded chips stay in the pot and side pots skip folded players', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 200, 3: 1000 }); // btn 0 sb 1 bb 2 utg 3
  stack(t, { 0: ['Qs', 'Qd'], 1: ['2c', '7d'], 2: ['As', 'Ad'], 3: ['Ks', 'Kd'] }, ['3h', '8c', '9d', 'Jc', '4s']);
  t.startHand();
  t.act(3, 'raise', 500); t.act(0, 'call'); t.act(1, 'fold'); t.act(2, 'allin');
  // flop: K and Q check it down
  while (!t.hand.done) t.act(t.hand.toAct, 'check');
  const r = t.hand.result;
  assert.equal(r.pots[0].amount, 5 + 200 * 3); assert.deepEqual(r.pots[0].winners, [2]);
  assert.equal(r.pots[1].amount, 600); assert.deepEqual(r.pots[1].winners, [3]);
  assert.equal(t.seats[2].stack, 605); assert.equal(t.seats[3].stack, 1100);
});

test('split pot gives the odd chip to the first winner left of the button', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  stack(t, { 0: ['2c', '3d'], 1: ['4h', '5h'], 2: ['2d', '3c'] }, ['As', 'Kd', 'Qc', 'Jh', 'Ts']);
  t.startHand();
  t.act(0, 'call'); t.act(1, 'fold'); t.act(2, 'check');
  while (!t.hand.done) t.act(t.hand.toAct, 'check');
  const p = t.hand.result.pots[0];
  assert.equal(p.amount, 25); assert.deepEqual(p.winners, [2, 0]);
  assert.equal(p.pays[2], 13); assert.equal(p.pays[0], 12);
  assert.equal(t.hand.result.hands[0], 'Straight, Ace high');
});

test('everyone folds to a raise: pot goes to the raiser and cards stay hidden', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  t.startHand();
  t.act(0, 'raise', 50); t.act(1, 'fold'); t.act(2, 'fold');
  assert.ok(t.hand.result.byFold);
  assert.equal(t.seats[0].stack, 1015);
  assert.deepEqual(t.hand.result.shown, {});
  const v = t.view(1); assert.deepEqual(v.seats[0].cards, ['??', '??']);
});

test('losing hand that acts after a better shown hand is mucked', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  stack(t, { 0: ['2c', '3d'], 1: ['As', 'Ad'], 2: ['7c', '6d'] }, ['Kh', '8c', '9d', 'Jc', '4s']);
  t.startHand();
  t.act(0, 'call'); t.act(1, 'call'); t.act(2, 'check');
  while (!t.hand.done) t.act(t.hand.toAct, 'check');
  const r = t.hand.result;
  assert.ok(r.shown[1], 'first to show is left of the button and wins');
  assert.ok(!r.shown[2] && !r.shown[0], 'worse hands muck');
});

test('bomb pot: everyone antes, no preflop betting, flop out, action left of button', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 5 });
  t.startHand();
  assert.ok(t.hand.bomb);
  assert.equal(t.hand.street, 'flop'); assert.equal(t.hand.board.length, 3);
  assert.equal(t.potTotal(), 200);
  for (const s of [0, 1, 2, 3]) assert.equal(t.seats[s].stack, 950);
  assert.equal(t.hand.toAct, 1);
  assert.equal(t.legal(1).minTo, 10);
  const before = chips(t);
  t.act(1, 'bet', 100); t.act(2, 'call'); t.act(3, 'fold'); t.act(0, 'fold');
  assert.equal(t.hand.street, 'turn');
  while (!t.hand.done) t.act(t.hand.toAct, 'check');
  assert.equal(chips(t), before);
  const won = t.hand.result.pots.reduce((a, p) => a + p.amount, 0);
  assert.equal(won, 400);
});

test('bomb pot every N hands, and by vote', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 }, { bombMode: 'every', bombEvery: 3 });
  const bombs = [];
  for (let k = 0; k < 6; k++) { t.startHand(); bombs.push(t.hand.bomb); while (!t.hand.done) t.act(t.hand.toAct, 'fold'); }
  assert.deepEqual(bombs, [false, false, true, false, false, true]);
  const v = table({ 0: 1000, 1: 1000, 2: 1000 }, { bombMode: 'vote' });
  v.voteBomb(0); assert.equal(v.isBombNext(), false);
  v.voteBomb(1); assert.equal(v.isBombNext(), true);
  v.startHand(); assert.ok(v.hand.bomb); assert.equal(v.bombVotes.size, 0);
});

test('bomb pot ante can put a short stack all-in and still run out fairly', () => {
  const t = table({ 0: 30, 1: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 5 });
  const before = chips(t);
  t.startHand();
  assert.ok(t.hand.done, 'one player is all-in from the ante so the board runs out');
  assert.equal(t.hand.board.length, 5);
  assert.equal(chips(t), before);
});

test('short big blind all-in: others still call the full big blind', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 6 });
  t.startHand();
  assert.equal(t.hand.currentBet, 10);
  assert.equal(t.legal(0).toCall, 10);
});

test('timeouts check when free, fold otherwise, and sit you out after two', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  t.startHand();
  t.timeout(0); assert.ok(t.hand.ps[0].folded);
  t.act(1, 'call'); t.timeout(2); assert.equal(t.hand.street, 'flop', 'big blind checked');
  while (!t.hand.done) t.act(t.hand.toAct, 'fold');
  t.startHand(); // btn 1, sb 2, bb 0, first to act 1
  t.timeout(1);
  assert.ok(t.seats[1].sittingOut === false);
  while (!t.hand.done) t.timeout(t.hand.toAct);
  assert.equal(t.seats[2].sittingOut, true, 'second timeout in a row sits you out');
});

test('leaving mid-hand folds you and frees the seat after the hand', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000 });
  t.startHand();
  t.leave(1);
  assert.ok(t.hand.ps[1].folded); assert.ok(t.seats[1]);
  t.act(0, 'fold');
  assert.ok(t.hand.done); assert.equal(t.seats[1], null);
});

test('rebuy only when busted and not in a live hand', () => {
  const t = table({ 0: 0, 1: 1000, 2: 1000 });
  assert.ok(t.rebuy(0)); assert.equal(t.seats[0].stack, 1000);
  assert.equal(t.rebuy(1), false);
});

test('random play keeps every chip accounted for', () => {
  const rng = mulberry(42);
  const t = table({ 0: 500, 1: 800, 2: 300, 3: 1000, 4: 50, 5: 700 }, { bombMode: 'every', bombEvery: 4 });
  t.rng = rng;
  let total = chips(t);
  for (let n = 0; n < 300; n++) {
    for (let s = 0; s < 10; s++) if (t.seats[s] && t.seats[s].stack === 0) { t.rebuy(s); total += 1000; }
    if (!t.startHand()) break;
    let guard = 0;
    while (!t.hand.done && guard++ < 200) {
      const s = t.hand.toAct, L = t.legal(s), x = rng();
      if (x < 0.15) t.act(s, 'fold');
      else if (x < 0.3 && L.canRaise) t.act(s, 'raise', L.minTo + Math.floor(rng() * (L.maxTo - L.minTo + 1)));
      else if (x < 0.35) t.act(s, 'allin');
      else t.act(s, L.canCheck ? 'check' : 'call');
    }
    assert.ok(t.hand.done, 'hand finished');
    assert.equal(chips(t), total, 'hand ' + n);
    for (const s of t.seats) if (s) assert.ok(s.stack >= 0);
  }
});

test('deal event carries the real deal order; bomb event carries every ante', () => {
  const t = table({ 0: 1000, 1: 1000, 2: 1000, 3: 1000 }, { bombMode: 'every', bombEvery: 1, bombAnte: 5 });
  t.startHand();
  const ev = t.drain();
  const d = ev.find(e => e.type === 'deal'), b = ev.find(e => e.type === 'bomb');
  assert.equal(d.order.length, 4);
  assert.equal(d.order[0], (d.button + 1) % 4, 'first card goes left of the button');
  assert.equal(d.order[3], d.button, 'dealer gets the last card of each round');
  assert.deepEqual(b.seats.slice().sort(), [0, 1, 2, 3]);
  for (const s of b.seats) assert.equal(b.paid[s], b.ante);
  assert.equal(t.view(0).bombArmed, false);
});
