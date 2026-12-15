'use strict';
// Poker hand evaluator: best 5 of up to 7 cards. Cards are strings like "As", "Td", "2c".
const RANKS = '23456789TJQKA';
const NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush'];
const rv = c => RANKS.indexOf(c[0]) + 2;

// Returns [category, ...tiebreak ranks] for exactly 5 cards.
function eval5(cards) {
  const v = cards.map(rv).sort((a, b) => b - a);
  const flush = cards.every(c => c[1] === cards[0][1]);
  const uniq = [...new Set(v)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (v[0] - v[4] === 4) straightHigh = v[0];
    else if (v[0] === 14 && v[1] === 5 && v[4] === 2) straightHigh = 5; // wheel A-2-3-4-5
  }
  const counts = {};
  v.forEach(x => (counts[x] = (counts[x] || 0) + 1));
  const groups = Object.entries(counts).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const ordered = groups.map(g => g[1]);
  if (straightHigh && flush) return [straightHigh === 14 ? 9 : 8, straightHigh];
  if (groups[0][0] === 4) return [7, ...ordered];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...ordered];
  if (flush) return [5, ...v];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, ...ordered];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...ordered];
  if (groups[0][0] === 2) return [1, ...ordered];
  return [0, ...v];
}

function cmp(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Best hand from 5-7 cards: { score, cat, name, cards (the 5 used) }
function best(cards) {
  if (!cards || cards.length < 5) return null;
  let top = null, topCards = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
    const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
    const s = eval5(five);
    if (!top || cmp(s, top) > 0) { top = s; topCards = five; }
  }
  return { score: top, cat: top[0], name: NAMES[top[0]], cards: topCards, label: describe(top) };
}

const WORD = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };
const ONE = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
function describe(s) {
  switch (s[0]) {
    case 9: return 'Royal Flush';
    case 8: return 'Straight Flush, ' + ONE[s[1]] + ' high';
    case 7: return 'Four ' + WORD[s[1]];
    case 6: return 'Full House, ' + WORD[s[1]] + ' full of ' + WORD[s[2]];
    case 5: return 'Flush, ' + ONE[s[1]] + ' high';
    case 4: return 'Straight, ' + ONE[s[1]] + ' high';
    case 3: return 'Three ' + WORD[s[1]];
    case 2: return 'Two Pair, ' + WORD[s[1]] + ' and ' + WORD[s[2]];
    case 1: return 'Pair of ' + WORD[s[1]];
    default: return ONE[s[1]] + ' High';
  }
}

// Short label for 2-6 cards too (your hand before the river): "Pair of Kings", "Ace High".
function quick(cards) {
  if (!cards || cards.length < 2) return '';
  if (cards.length >= 5) return best(cards).label;
  const v = cards.map(rv).sort((a, b) => b - a);
  const counts = {};
  v.forEach(x => (counts[x] = (counts[x] || 0) + 1));
  const g = Object.entries(counts).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  if (g[0][0] === 4) return 'Four ' + WORD[g[0][1]];
  if (g[0][0] === 3) return 'Three ' + WORD[g[0][1]];
  if (g[0][0] === 2 && g[1] && g[1][0] === 2) return 'Two Pair, ' + WORD[g[0][1]] + ' and ' + WORD[g[1][1]];
  if (g[0][0] === 2) return 'Pair of ' + WORD[g[0][1]];
  return ONE[v[0]] + ' High';
}

// Omaha: exactly 2 of the hole cards + exactly 3 board cards. Best of C(4,2) x C(5,3).
function omaha(hole, board) {
  if (!hole || hole.length < 2 || !board || board.length < 3) return null;
  let top = null;
  for (let a = 0; a < hole.length; a++) for (let b = a + 1; b < hole.length; b++)
    for (let c = 0; c < board.length; c++) for (let d = c + 1; d < board.length; d++) for (let e = d + 1; e < board.length; e++) {
      const r = best([hole[a], hole[b], board[c], board[d], board[e]]);
      if (!top || cmp(r.score, top.score) > 0) top = r;
    }
  return top;
}

module.exports = { omaha, RANKS, NAMES, eval5, best, cmp, quick, describe, rv };
