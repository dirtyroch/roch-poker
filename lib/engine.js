'use strict';
// Server-authoritative No-Limit Texas Hold'em table with Bomb Pots. Play money only.
// Pure logic: no timers or sockets here. The server calls act()/timeout() and reads view().
const H = require('./hand');

const MAX_SEATS = 10;
const DEFAULTS = {
  sb: 5, bb: 10, startStack: 1000,
  bombMode: 'off',   // 'off' | 'every' | 'vote'
  bombEvery: 5,      // with 'every': hands 5, 10, 15... are bomb pots
  bombAnte: 5,       // in big blinds
  actionTime: 25,    // seconds per decision
  bombStyle: 'classic', // 'classic' (2 cards, 1 board) | 'double' (2 cards, 2 boards) | 'plo' (4 cards, 2 boards, exactly 2 hole + 3 board)
};
const SUITS = 'shdc';
const STREETS = ['preflop', 'flop', 'turn', 'river'];

function freshDeck() { const d = []; for (const r of H.RANKS) for (const s of SUITS) d.push(r + s); return d; }

class Table {
  constructor(opts = {}) {
    this.cfg = Object.assign({}, DEFAULTS, opts.cfg || {});
    this.rng = opts.rng || Math.random;
    this.seats = Array(MAX_SEATS).fill(null);
    this.button = -1;
    this.handNum = 0;
    this.hand = null;
    this.bombVotes = new Set();
    this.bombNext = false;
    this.nextDeck = null; // tests may stack the deck
    this.events = [];
    this.session = { handsPlayed: 0, biggestPot: null, bestHand: null };
  }

  emit(e) { this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }

  sit(seat, p) {
    if (seat < 0 || seat >= MAX_SEATS || this.seats[seat]) return false;
    this.seats[seat] = { id: p.id, name: p.name, bot: !!p.bot, avatar: p.avatar || null, stack: this.cfg.startStack, sittingOut: false, timeouts: 0, rebuys: 0, leaving: false, won: 0, handsWon: 0, allIns: 0, riverWins: 0, biggestPot: 0, bestHandScore: null, bestHandLabel: '' };
    return true;
  }
  firstEmptySeat() { return this.seats.findIndex(s => !s); }

  leave(seat) {
    const s = this.seats[seat];
    if (!s) return;
    const p = this.hand && !this.hand.done && this.hand.ps[seat];
    if (p && !p.folded) {
      if (this.hand.toAct === seat) { this.act(seat, 'fold'); }
      else { p.folded = true; p.last = 'fold'; this.emit({ type: 'act', seat, action: 'fold' }); if (this.live().length === 1) this.finish(); }
    }
    if (this.hand && !this.hand.done && this.hand.ps[seat]) s.leaving = true;
    else this.seats[seat] = null;
    this.bombVotes.delete(seat);
  }

  eligible() { return this.seats.map((s, i) => (s && s.stack > 0 && !s.sittingOut && !s.leaving ? i : -1)).filter(i => i >= 0); }
  canStart() { return this.eligible().length >= 2 && (!this.hand || this.hand.done); }

  nextFrom(from, pred) {
    for (let k = 1; k <= MAX_SEATS; k++) { const i = (from + k + MAX_SEATS) % MAX_SEATS; if (pred(i)) return i; }
    return -1;
  }

  voteBomb(seat) {
    if (this.cfg.bombMode !== 'vote' || !this.seats[seat]) return false;
    if (this.bombVotes.has(seat)) this.bombVotes.delete(seat); else this.bombVotes.add(seat);
    return true;
  }
  bombVotesNeeded() { return Math.floor(this.eligible().length / 2) + 1; }

  isBombNext() {
    if (this.bombNext) return true;
    const c = this.cfg;
    if (c.bombMode === 'every' && c.bombEvery > 0 && (this.handNum + 1) % c.bombEvery === 0) return true;
    if (c.bombMode === 'vote' && this.bombVotes.size >= this.bombVotesNeeded()) return true;
    return false;
  }

  shuffle() {
    if (this.nextDeck) { const d = this.nextDeck.slice(); this.nextDeck = null; return d; }
    const d = freshDeck();
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  startHand() {
    if (!this.canStart()) return false;
    const elig = this.eligible();
    const bomb = this.isBombNext();
    this.bombNext = false;
    if (bomb) this.bombVotes.clear();
    this.handNum++;
    this.button = this.nextFrom(this.button, i => elig.includes(i));
    const h = this.hand = {
      num: this.handNum, bomb, deck: this.shuffle(), board: [], ps: {}, street: 'preflop',
      currentBet: 0, minRaise: this.cfg.bb, fullRaises: 0, toAct: -1, lastAggressor: -1,
      sb: -1, bb: -1, done: false, result: null, actionStart: 0, bombAnte: 0,
    };
    for (const i of elig) h.ps[i] = { cards: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, raiseSeen: 0, last: '' };
    for (const s of this.seats) if (s) s.timeouts = s.sittingOut ? s.timeouts : s.timeouts;
    // Deal two cards each, one at a time, starting left of the button.
    const order = []; let i = this.button;
    for (let k = 0; k < elig.length; k++) { i = this.nextFrom(i, x => elig.includes(x)); order.push(i); }
    h.style = bomb ? (['double', 'plo'].includes(this.cfg.bombStyle) ? this.cfg.bombStyle : 'classic') : 'classic';
    h.boards = [h.board];
    const rounds = h.style === 'plo' ? 4 : 2;
    for (let r = 0; r < rounds; r++) for (const s of order) h.ps[s].cards.push(h.deck.shift());
    this.emit({ type: 'deal', bomb, button: this.button, hand: h.num, order, rounds, style: h.style });

    if (bomb) {
      const ante = this.cfg.bombAnte * this.cfg.bb;
      h.bombAnte = ante;
      const paid = {};
      for (const s of elig) paid[s] = this.put(s, Math.min(ante, this.seats[s].stack), true);
      this.emit({ type: 'bomb', ante, seats: elig.slice(), paid });
      this.nextStreet(); // straight to the flop, no preflop betting
      return true;
    }
    if (elig.length === 2) { h.sb = this.button; h.bb = this.nextFrom(this.button, x => elig.includes(x)); }
    else { h.sb = this.nextFrom(this.button, x => elig.includes(x)); h.bb = this.nextFrom(h.sb, x => elig.includes(x)); }
    this.put(h.sb, Math.min(this.cfg.sb, this.seats[h.sb].stack));
    this.put(h.bb, Math.min(this.cfg.bb, this.seats[h.bb].stack));
    h.currentBet = this.cfg.bb; h.minRaise = this.cfg.bb;
    h.ps[h.sb].last = 'SB'; h.ps[h.bb].last = 'BB';
    h.toAct = h.bb; // advance() finds the first player who needs to act after the big blind
    this.advance(true);
    return true;
  }

  // Move chips from a stack into the pot. Antes go straight to total (dead money), bets sit in front until the street ends.
  put(seat, amt, ante = false) {
    const s = this.seats[seat], p = this.hand.ps[seat];
    amt = Math.max(0, Math.min(amt, s.stack));
    s.stack -= amt; p.total += amt;
    if (!ante) p.bet += amt;
    if (s.stack === 0) p.allIn = true;
    return amt;
  }

  canAct(seat) { const p = this.hand && this.hand.ps[seat]; return !!p && !p.folded && !p.allIn; }
  live() { return Object.keys(this.hand.ps).map(Number).filter(i => !this.hand.ps[i].folded); }

  legal(seat) {
    const h = this.hand;
    if (!h || h.done || h.toAct !== seat) return null;
    const p = h.ps[seat], s = this.seats[seat];
    const owe = Math.max(0, h.currentBet - p.bet);
    const toCall = Math.min(owe, s.stack);
    const maxTo = p.bet + s.stack;
    const minTo = Math.min(h.currentBet + h.minRaise, maxTo);
    const others = Object.keys(h.ps).map(Number).some(i => i !== seat && this.canAct(i));
    const reopened = !p.acted || p.raiseSeen < h.fullRaises;
    const canRaise = s.stack > owe && reopened && others;
    return { toCall, canCheck: owe === 0, canCall: owe > 0, canRaise, minTo, maxTo, isBet: h.currentBet === 0, pot: this.potTotal() };
  }

  potTotal() { const h = this.hand; if (!h) return 0; return Object.values(h.ps).reduce((a, p) => a + p.total, 0); }

  act(seat, action, amount) {
    const h = this.hand;
    const L = this.legal(seat);
    if (!L) return { ok: false, error: 'Not your turn' };
    const p = h.ps[seat], s = this.seats[seat];
    if (action === 'allin') action = L.canRaise ? 'raise' : (L.canCall ? 'call' : 'check'), amount = L.maxTo;
    if (action === 'bet') action = 'raise';
    if (action === 'check' && !L.canCheck) return { ok: false, error: 'You have to call or fold' };
    if (action === 'call' && !L.canCall) action = 'check';
    let shown = action;
    if (action === 'fold') { p.folded = true; }
    else if (action === 'check') { /* nothing */ }
    else if (action === 'call') { this.put(seat, L.toCall); amount = p.bet; if (p.allIn) shown = 'allin'; }
    else if (action === 'raise') {
      if (!L.canRaise) return { ok: false, error: 'You cannot raise now' };
      let to = Math.floor(Number(amount));
      if (!Number.isFinite(to)) return { ok: false, error: 'Bad amount' };
      to = Math.min(to, L.maxTo);
      if (to < L.minTo) return { ok: false, error: 'Minimum raise is to ' + L.minTo };
      if (to <= h.currentBet) return { ok: false, error: 'Raise must be more than the current bet' };
      const size = to - h.currentBet;
      this.put(seat, to - p.bet);
      if (size >= h.minRaise) { h.minRaise = size; h.fullRaises++; }
      shown = L.isBet ? 'bet' : 'raise';
      if (p.allIn) shown = 'allin';
      h.currentBet = to; h.lastAggressor = seat; amount = to;
    } else return { ok: false, error: 'Unknown action' };
    if (shown === 'allin') s.allIns = (s.allIns || 0) + 1;
    p.acted = true; p.raiseSeen = h.fullRaises; p.last = shown;
    if (!s.timeoutFold) s.timeouts = 0;
    this.emit({ type: 'act', seat, action: shown, amount: amount || 0 });
    this.advance();
    return { ok: true };
  }

  timeout(seat) {
    const L = this.legal(seat);
    if (!L) return false;
    const s = this.seats[seat];
    s.timeouts++;
    s.timeoutFold = true;
    this.act(seat, L.canCheck ? 'check' : 'fold');
    s.timeoutFold = false;
    if (s.timeouts >= 2 && !s.bot) s.sittingOut = true;
    return true;
  }

  needsAct(i) { const h = this.hand, p = h.ps[i]; return this.canAct(i) && (!p.acted || p.bet < h.currentBet); }

  roundComplete() {
    const h = this.hand;
    const actors = Object.keys(h.ps).map(Number).filter(i => this.canAct(i));
    if (actors.length === 0) return true;
    if (actors.length === 1) return h.ps[actors[0]].bet >= h.currentBet; // nobody left to respond
    return actors.every(i => h.ps[i].acted && h.ps[i].bet === h.currentBet);
  }

  advance(fromStart = false) {
    const h = this.hand;
    if (h.done) return;
    if (this.live().length === 1) return this.finish();
    if (this.roundComplete()) {
      const actors = Object.keys(h.ps).map(Number).filter(i => this.canAct(i));
      this.collect();
      if (h.street === 'river') return this.finish();
      if (actors.length <= 1) { // everyone else is all-in: run it out
        while (h.street !== 'river') this.nextStreet(true);
        return this.finish();
      }
      return this.nextStreet();
    }
    h.toAct = this.nextFrom(h.toAct, i => this.needsAct(i));
    h.actionStart = Date.now();
  }

  collect() {
    const h = this.hand;
    const moved = Object.keys(h.ps).filter(i => h.ps[i].bet > 0).map(Number);
    if (moved.length) this.emit({ type: 'collect', seats: moved });
    for (const p of Object.values(h.ps)) p.bet = 0;
  }

  nextStreet(runout = false) {
    const h = this.hand;
    const idx = STREETS.indexOf(h.street);
    h.street = STREETS[idx + 1];
    if (h.boards && h.boards.length === 1 && h.style && h.style !== 'classic') h.boards.push([]);
    const dbl = !!(h.boards && h.boards.length > 1);
    const n = h.street === 'flop' ? 3 : 1;
    if (!dbl) h.deck.shift(); // burn (skipped on double boards so the 52-card deck is enough)
    for (let k = 0; k < n; k++) h.board.push(h.deck.shift());
    if (dbl) for (let k = 0; k < n; k++) h.boards[1].push(h.deck.shift());
    this.emit({ type: 'street', street: h.street, board: h.board.slice(), boards: (h.boards || [h.board]).map(b => b.slice()), runout });
    if (runout) return;
    h.currentBet = 0; h.minRaise = this.cfg.bb; h.fullRaises = 0;
    for (const p of Object.values(h.ps)) { p.acted = false; p.raiseSeen = 0; if (!p.folded && !p.allIn) p.last = ''; }
    const actors = Object.keys(h.ps).map(Number).filter(i => this.canAct(i));
    if (actors.length <= 1) { // bomb pot where antes put players all-in, etc.
      this.collect();
      while (h.street !== 'river') this.nextStreet(true);
      return this.finish();
    }
    h.toAct = this.nextFrom(this.button, i => this.canAct(i));
    h.actionStart = Date.now();
  }

  // Main pot and side pots from everyone's total contribution. Folded chips stay in, folded players can't win.
  pots() {
    const h = this.hand;
    const all = Object.keys(h.ps).map(Number);
    const live = this.live();
    const levels = [...new Set(live.map(i => h.ps[i].total))].filter(x => x > 0).sort((a, b) => a - b);
    const out = []; let prev = 0;
    levels.forEach((L, k) => {
      let amount = 0;
      for (const i of all) amount += Math.max(0, Math.min(h.ps[i].total, L) - prev);
      if (k === levels.length - 1) for (const i of all) amount += Math.max(0, h.ps[i].total - L); // folded chips above the top live level
      const eligible = live.filter(i => h.ps[i].total >= L);
      const last = out[out.length - 1];
      if (last && last.eligible.length === eligible.length) last.amount += amount;
      else if (amount > 0) out.push({ amount, eligible });
      prev = L;
    });
    return out;
  }

  finish() {
    const h = this.hand;
    if (!(h.boards && h.boards.length > 1) || this.live().length === 1) return this.finishSingle();
    return this.finishDouble();
  }

  // Double-board bomb pot: every pot (main and side pots) is split in half, one half per board, odd chip to board 1.
  finishDouble() {
    const h = this.hand;
    this.collect();
    h.toAct = -1;
    const live = this.live();
    const plo = h.style === 'plo';
    const result = { pots: [], shown: {}, byFold: false, hands: {}, double: true, style: h.style, boards: h.boards.map(b => b.slice()), boardWinners: [[], []] };
    const leftOfButton = s => (s - this.button + MAX_SEATS - 1) % MAX_SEATS;
    const ev = [[], []];
    for (const i of live) for (let b = 0; b < 2; b++) ev[b][i] = plo ? H.omaha(h.ps[i].cards, h.boards[b]) : H.best(h.ps[i].cards.concat(h.boards[b]));
    for (const i of live) result.hands[i] = ev[0][i].label + ' / ' + ev[1][i].label;
    for (const pot of this.pots()) {
      const half1 = Math.ceil(pot.amount / 2), halves = [half1, pot.amount - half1];
      const returned = pot.eligible.length === 1;
      for (let b = 0; b < 2; b++) {
        let winners;
        if (returned) winners = pot.eligible.slice();
        else {
          let top = null; winners = [];
          for (const i of pot.eligible) { const c = top ? H.cmp(ev[b][i].score, top) : 1; if (c > 0) { top = ev[b][i].score; winners = [i]; } else if (c === 0) winners.push(i); }
        }
        winners.sort((x, y) => leftOfButton(x) - leftOfButton(y));
        const share = Math.floor(halves[b] / winners.length);
        let odd = halves[b] - share * winners.length;
        const pays = {};
        for (const w of winners) { pays[w] = share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; this.seats[w].stack += pays[w]; this.seats[w].won += pays[w]; if (!returned && !result.boardWinners[b].includes(w)) result.boardWinners[b].push(w); }
        result.pots.push({ amount: halves[b], winners, pays, returned, board: b, potAmount: pot.amount, hand: returned ? '' : ev[b][winners[0]].label, best: returned ? [] : ev[b][winners[0]].cards });
      }
    }
    const bestEv = {};
    for (const i of live) bestEv[i] = H.cmp(ev[0][i].score, ev[1][i].score) >= 0 ? ev[0][i] : ev[1][i];
    this.recordSessionResult(result, bestEv);
    for (const i of live) result.shown[i] = h.ps[i].cards.slice(); // double-board showdown: everyone still in shows
    h.done = true; h.result = result;
    this.emit({ type: 'result', result });
    for (let s = 0; s < MAX_SEATS; s++) {
      const st = this.seats[s];
      if (!st) continue;
      if (st.leaving) this.seats[s] = null;
      else if (st.bot && st.stack === 0) this.rebuy(s);
    }
    return result;
  }

  finishSingle() {
    const h = this.hand;
    this.collect();
    h.toAct = -1;
    const live = this.live();
    const pots = this.pots();
    const result = { pots: [], shown: {}, byFold: live.length === 1, hands: {} };
    const leftOfButton = s => (s - this.button + MAX_SEATS - 1) % MAX_SEATS; // 0 = first seat left of button
    const evals = {};
    if (!result.byFold) for (const i of live) { evals[i] = H.best(h.ps[i].cards.concat(h.board)); result.hands[i] = evals[i].label; }
    for (const pot of pots) {
      let winners;
      if (pot.eligible.length === 1) winners = pot.eligible.slice();
      else {
        let top = null; winners = [];
        for (const i of pot.eligible) {
          const c = top ? H.cmp(evals[i].score, top) : 1;
          if (c > 0) { top = evals[i].score; winners = [i]; } else if (c === 0) winners.push(i);
        }
      }
      winners.sort((a, b) => leftOfButton(a) - leftOfButton(b));
      const share = Math.floor(pot.amount / winners.length);
      let odd = pot.amount - share * winners.length;
      const pays = {};
      for (const w of winners) { pays[w] = share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; this.seats[w].stack += pays[w]; this.seats[w].won += pays[w]; }
      const returned = pot.eligible.length === 1 && !result.byFold; // uncalled chips go back
      result.pots.push({ amount: pot.amount, winners, pays, returned, hand: result.byFold || pot.eligible.length === 1 ? '' : evals[winners[0]].label, best: result.byFold || pot.eligible.length === 1 ? [] : evals[winners[0]].cards });
    }
    // Who shows: if anyone is all-in at showdown every live hand is tabled. Otherwise players show in order
    // (last river aggressor first, else first left of the button) and anyone who can't beat what's shown mucks. Winners always show.
    if (!result.byFold) {
      const anyAllIn = live.some(i => h.ps[i].allIn);
      const start = h.lastAggressor >= 0 && live.includes(h.lastAggressor) ? h.lastAggressor : this.nextFrom(this.button, i => live.includes(i));
      const order = [start]; let i = start;
      for (let k = 1; k < live.length; k++) { i = this.nextFrom(i, x => live.includes(x)); order.push(i); }
      let bestShown = null;
      const winnersAll = new Set(result.pots.flatMap(p => p.winners));
      for (const s of order) {
        const show = anyAllIn || winnersAll.has(s) || !bestShown || H.cmp(evals[s].score, bestShown) >= 0;
        if (show) { result.shown[s] = h.ps[s].cards.slice(); if (!bestShown || H.cmp(evals[s].score, bestShown) > 0) bestShown = evals[s].score; }
        else h.ps[s].mucked = true;
      }
    }
    this.recordSessionResult(result, evals);
    h.done = true; h.result = result;
    this.emit({ type: 'result', result });
    for (let s = 0; s < MAX_SEATS; s++) {
      const st = this.seats[s];
      if (!st) continue;
      if (st.leaving) this.seats[s] = null;
      else if (st.bot && st.stack === 0) this.rebuy(s);
    }
    return result;
  }

  recordSessionResult(result, evalsBySeat) {
    const h = this.hand;
    this.session.handsPlayed = (this.session.handsPlayed || 0) + 1;
    const wonThisHand = {};
    for (const pot of result.pots) {
      if (pot.returned) continue;
      for (const w of pot.winners) wonThisHand[w] = (wonThisHand[w] || 0) + (pot.pays[w] || 0);
    }
    const isRiverShowdown = !result.byFold && h.street === 'river';
    for (const [seatStr, amt] of Object.entries(wonThisHand)) {
      const i = Number(seatStr), st = this.seats[i];
      if (!st || amt <= 0) continue;
      st.handsWon = (st.handsWon || 0) + 1;
      if (isRiverShowdown) st.riverWins = (st.riverWins || 0) + 1;
      if (amt > (st.biggestPot || 0)) st.biggestPot = amt;
      if (!this.session.biggestPot || amt > this.session.biggestPot.amount) {
        this.session.biggestPot = { amount: amt, winner: st.name, seat: i, handNum: h.num };
      }
      const ev = evalsBySeat && evalsBySeat[i];
      if (ev && ev.score) {
        if (!st.bestHandScore || H.cmp(ev.score, st.bestHandScore) > 0) {
          st.bestHandScore = ev.score; st.bestHandLabel = ev.label;
        }
        if (!this.session.bestHand || H.cmp(ev.score, this.session.bestHand.score) > 0) {
          this.session.bestHand = { score: ev.score, label: ev.label, winner: st.name, seat: i, handNum: h.num };
        }
      }
    }
  }

  resetSession() {
    this.handNum = 0;
    this.hand = null;
    this.bombVotes.clear();
    this.bombNext = false;
    this.session = { handsPlayed: 0, biggestPot: null, bestHand: null };
    for (const s of this.seats) {
      if (!s) continue;
      s.stack = this.cfg.startStack;
      s.rebuys = 0;
      s.won = 0;
      s.sittingOut = false;
      s.timeouts = 0;
      s.handsWon = 0;
      s.allIns = 0;
      s.riverWins = 0;
      s.biggestPot = 0;
      s.bestHandScore = null;
      s.bestHandLabel = '';
    }
  }

  isUncalled(pot) { return pot.eligible.length === 1; }

  rebuy(seat) {
    const s = this.seats[seat];
    if (!s) return false;
    const inHand = this.hand && !this.hand.done && this.hand.ps[seat] && !this.hand.ps[seat].folded;
    if (inHand || s.stack >= this.cfg.startStack) return false;
    s.stack = this.cfg.startStack; s.rebuys++; s.sittingOut = false; s.timeouts = 0;
    this.emit({ type: 'rebuy', seat });
    return true;
  }

  // What one player is allowed to see. Hole cards are hidden except your own and those shown at showdown.
  view(forSeat = -1) {
    const h = this.hand;
    const seats = this.seats.map((s, i) => {
      if (!s) return null;
      const p = h && h.ps[i];
      let cards = null;
      if (p) {
        if (i === forSeat || (h.done && h.result && h.result.shown[i])) cards = p.cards;
        else if (!p.folded) cards = p.cards.map(() => '??');
      }
      return { name: s.name, bot: s.bot, avatar: s.avatar, stack: s.stack, sittingOut: s.sittingOut, rebuys: s.rebuys,
        stats: { won: s.won || 0, handsWon: s.handsWon || 0, allIns: s.allIns || 0, riverWins: s.riverWins || 0, biggestPot: s.biggestPot || 0, bestHandLabel: s.bestHandLabel || '', netProfit: s.stack - this.cfg.startStack * (1 + (s.rebuys || 0)) },
        inHand: !!p, folded: p ? p.folded : false, allIn: p ? p.allIn : false, bet: p ? p.bet : 0, last: p ? p.last : '', cards, mucked: p ? !!p.mucked : false };
    });
    const out = { cfg: this.cfg, seats, button: this.button, handNum: this.handNum, bombVotes: [...this.bombVotes], bombVotesNeeded: this.bombVotesNeeded(), bombNext: this.isBombNext(), bombArmed: !!this.bombNext, session: this.session };
    if (h) {
      out.hand = { num: h.num, bomb: h.bomb, style: h.style || 'classic', boards: (h.boards || [h.board]).map(b => b.slice()), board: h.board, street: h.street, pot: this.potTotal(), potBehind: this.potTotal() - Object.values(h.ps).reduce((a, p) => a + p.bet, 0),
        currentBet: h.currentBet, toAct: h.toAct, sb: h.sb, bb: h.bb, done: h.done, result: h.result, actionStart: h.actionStart };
      if (forSeat >= 0 && h.ps[forSeat]) {
        const hc = h.ps[forSeat].cards;
        out.me = { legal: this.legal(forSeat), label: h.style === 'plo' ? (h.board.length >= 3 ? 'Board 1: ' + H.omaha(hc, h.board).label : 'Use exactly 2 of your 4 cards') : H.quick(hc.concat(h.board)) };
      }
    }
    return out;
  }
}

module.exports = { Table, DEFAULTS, MAX_SEATS, freshDeck };
