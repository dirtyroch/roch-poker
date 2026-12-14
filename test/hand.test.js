'use strict';
const test = require('node:test');
const assert = require('node:assert');
const H = require('../lib/hand');
const b = s => H.best(s.split(' '));
const beats = (x, y) => H.cmp(b(x).score, b(y).score) > 0;
const ties = (x, y) => H.cmp(b(x).score, b(y).score) === 0;

test('categories are named right', () => {
  assert.equal(b('As Ks Qs Js Ts 2d 3c').name, 'Royal Flush');
  assert.equal(b('9s 8s 7s 6s 5s Ad Ac').name, 'Straight Flush');
  assert.equal(b('9s 9d 9h 9c 5s Ad Ac').name, 'Four of a Kind');
  assert.equal(b('9s 9d 9h 5c 5s Ad 2c').name, 'Full House');
  assert.equal(b('2h 7h 9h Jh Kh Ad Ac').name, 'Flush');
  assert.equal(b('5d 6c 7h 8s 9d Ad Ac').name, 'Straight');
  assert.equal(b('Ah 2d 3c 4s 5d Kd Qc').name, 'Straight');
  assert.equal(b('7h 7d 7c Ks 2d 4h 9c').name, 'Three of a Kind');
  assert.equal(b('7h 7d Kc Ks 2d 4h 9c').name, 'Two Pair');
  assert.equal(b('7h 7d Qc Ks 2d 4h 9c').name, 'Pair');
  assert.equal(b('7h 3d Qc Ks 2d 4h 9c').name, 'High Card');
});
test('labels read naturally', () => {
  assert.equal(b('7h 7d Kc Ks 2d 4h 9c').label, 'Two Pair, Kings and Sevens');
  assert.equal(b('9s 9d 9h 5c 5s Ad 2c').label, 'Full House, Nines full of Fives');
  assert.equal(b('Ah 2d 3c 4s 5d Kd Qc').label, 'Straight, Five high');
  assert.equal(H.quick(['Ks', 'Kd']), 'Pair of Kings');
  assert.equal(H.quick(['As', '7d']), 'Ace High');
  assert.equal(H.quick(['As', '7d', '7c', 'Ah', '2c']), 'Two Pair, Aces and Sevens');
});
test('wheel is the lowest straight, six-high beats it', () => {
  assert.ok(beats('2h 3d 4c 5s 6d Kd Qc', 'Ah 2d 3c 4s 5d Kd Qc'));
  assert.ok(beats('Ah Kd Qc Js Td 2d 3c', '9h Kd Qc Js Td 2d 3c'));
});
test('kickers decide pairs and high cards', () => {
  assert.ok(beats('Ah Ad Kc 7s 4d 3c 2h', 'Ah Ad Qc 7s 4d 3c 2h'));
  assert.ok(beats('Ah Ad Kc 8s 4d 3c 2h', 'Ah Ad Kc 7s 5d 3c 2h'));
  assert.ok(ties('Ah Ad Kc Qs Jd 3c 2h', 'Ah Ad Kc Qs Jd 4c 2h')); // only best five count
  assert.ok(beats('Kh Kd 4c 4s Ad 3c 2h', 'Kh Kd 4c 4s Qd 3c 2h'));
  assert.ok(beats('Ah Kd 9c 7s 5d 3c 2h', 'Ah Kd 9c 7s 4d 3c 2h'));
});
test('category order and comparisons within a category', () => {
  assert.ok(beats('2h 7h 9h Jh Kh Ad Ac', '5d 6c 7h 8s 9d Ad Ac'));
  assert.ok(beats('9s 9d 9h 5c 5s Ad 2c', '2h 7h 9h Jh Kh Ad Ac'));
  assert.ok(beats('Ts Td Th 2c 2s', '9s 9d 9h Ac As'));
  assert.ok(beats('Ah Th 9h 4h 2h', 'Kh Qh Jh 9h 7h'));
  assert.ok(beats('Ah Kh 9h 4h 3h', 'Ah Kh 9h 4h 2h'));
  assert.ok(beats('Ks Kd 7h 7c 2s 2d Ac', 'Ks Kd 7h 7c 2s 2d Qc')); // three pairs: best two + kicker
  assert.ok(ties('As Ks Qs Js Ts', 'Ah Kh Qh Jh Th'));
});
test('best five of seven picks the flush over the straight', () => {
  const r = b('4h 5h 6h 7d 8h Kh 2c');
  assert.equal(r.name, 'Flush');
  assert.equal(r.cards.length, 5);
});
