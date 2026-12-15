'use strict';
// Simple table bots that fill empty seats. They play a loose-tight style so humans get action without it feeling random.
const H = require('./hand');

function preflop(cards) {
  if (cards.length > 2) { const top = cards.map(H.rv).sort((x, y) => y - x); return Math.min(0.8, (top[0] + top[1]) / 28 * 0.6 + 0.05); }
  const [a, b] = cards.map(H.rv).sort((x, y) => y - x);
  if (a === b) return 0.5 + a / 30;
  let s = (a + b) / 28 * 0.6;
  if (cards[0][1] === cards[1][1]) s += 0.06;
  if (a - b === 1) s += 0.04;
  if (a === 14) s += 0.08;
  return Math.min(s, 0.8);
}

function postflop(cards, board, plo = false) {
  if (board.length < 3) return 0.4;
  const r = plo && cards.length === 4 ? H.omaha(cards, board) : H.best(cards.concat(board));
  if (!r) return 0.3;
  const base = [0.15, 0.45, 0.68, 0.8, 0.86, 0.9, 0.94, 0.98, 1, 1][r.cat];
  let s = base;
  if (r.cat === 1) { // pair: better if it uses a hole card and is high
    const pr = r.score[1];
    const usesHole = cards.some(c => H.rv(c) === pr);
    s = usesHole ? 0.4 + pr / 60 : 0.25;
  }
  if (r.cat === 0 && cards.some(c => c[0] === 'A')) s += 0.08;
  const suits = {}; for (const c of cards.concat(board)) suits[c[1]] = (suits[c[1]] || 0) + 1;
  if (board.length < 5 && Math.max(...Object.values(suits)) === 4) s = Math.max(s, 0.5); // flush draw
  return s;
}

function decide(t, seat, rng = Math.random) {
  const h = t.hand, L = t.legal(seat);
  if (!L) return null;
  const cards = h.ps[seat].cards;
  const s = (h.board.length ? postflop(cards, h.board, h.style === 'plo') : preflop(cards)) + (rng() - 0.5) * 0.12;
  const pot = L.pot;
  const raiseTo = frac => Math.max(L.minTo, Math.min(L.maxTo, Math.round((h.currentBet + frac * (pot + L.toCall)) / t.cfg.sb) * t.cfg.sb));
  if (L.canRaise && s > 0.78 && rng() < 0.55) return { action: 'raise', amount: raiseTo(s > 0.93 ? 1 : 0.6) };
  if (L.canCheck) {
    if (L.canRaise && s > 0.55 && rng() < 0.35) return { action: 'raise', amount: raiseTo(0.5) };
    if (L.canRaise && rng() < 0.06) return { action: 'raise', amount: raiseTo(0.5) }; // the odd bluff
    return { action: 'check' };
  }
  const odds = L.toCall / (pot + L.toCall);
  if (s > odds + 0.12 || (L.toCall <= t.cfg.bb && s > 0.3) || rng() < 0.05) return { action: 'call' };
  return { action: 'fold' };
}

module.exports = { decide, preflop, postflop };
