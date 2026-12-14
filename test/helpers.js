'use strict';
const { Table, freshDeck } = require('../lib/engine');
// Build a table with players at the given seats and stacks.
function table(stacks, cfg = {}) {
  const t = new Table({ cfg, rng: mulberry(7) });
  for (const [seat, stack] of Object.entries(stacks)) { t.sit(+seat, { id: 'p' + seat, name: 'P' + seat }); t.seats[seat].stack = stack; }
  return t;
}
// Stack the deck for the next hand: holes = { seat: ['As','Kd'] }, board = 5 cards.
function stack(t, holes, board) {
  const elig = t.eligible();
  const btn = t.nextFrom(t.button, i => elig.includes(i));
  const order = []; let i = btn;
  for (let k = 0; k < elig.length; k++) { i = t.nextFrom(i, x => elig.includes(x)); order.push(i); }
  const used = new Set([...Object.values(holes).flat(), ...board]);
  const rest = freshDeck().filter(c => !used.has(c));
  const deck = [];
  for (let r = 0; r < 2; r++) for (const s of order) deck.push(holes[s] ? holes[s][r] : rest.shift());
  deck.push(rest.shift(), board[0], board[1], board[2], rest.shift(), board[3], rest.shift(), board[4], ...rest);
  t.nextDeck = deck;
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function chips(t) { return t.seats.reduce((a, s) => a + (s ? s.stack : 0), 0) + (t.hand && !t.hand.done ? t.potTotal() : 0); }
module.exports = { table, stack, mulberry, chips };
