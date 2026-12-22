'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { io: Client } = require('socket.io-client');
const { Table } = require('../lib/engine');
const CHAT = require('../lib/chat');
const { createGameServer } = require('../server');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');

test('branding & marketability: title, OG/Twitter meta tags, 1200x630 og-card.png, custom SVG favicon', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.ok(html.includes("<title>Roch 'Em — Free Texas Hold'em Poker with Friends | Roch Games</title>"));
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /property="og:image" content="og-card.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /id="quickSolo"/);
  assert.match(html, /id="statsModal"/);
  assert.match(html, /id="saveScorecardBtn"/);

  const og = fs.readFileSync(path.join(PUB, 'og-card.png'));
  assert.equal(og.slice(0, 8).toString('hex'), '89504e470d0a1a0a', 'og-card.png is a valid PNG');
  assert.equal(og.readUInt32BE(16), 1200, 'og-card.png width is 1200');
  assert.equal(og.readUInt32BE(20), 630, 'og-card.png height is 630');

  const fav = fs.readFileSync(path.join(PUB, 'favicon.svg'), 'utf8');
  assert.ok(fav.includes('<svg') && fav.includes('viewBox="0 0 64 64"'));
});

test('audio audit: zero Web Audio oscillators, zero pop/plop audio files, real recorded CC0/PD assets', () => {
  const jsFiles = ['app.js', 'avatar.js', 'bg.js', 'chips.js'];
  for (const f of jsFiles) {
    const src = fs.readFileSync(path.join(PUB, f), 'utf8');
    assert.doesNotMatch(src, /createOscillator|OscillatorNode/i, f + ' must not use Web Audio oscillators');
  }
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]);
  const audioFiles = walk(path.join(PUB, 'audio')).filter(f => f.endsWith('.mp3'));
  assert.ok(audioFiles.length >= 20, 'recorded audio files present');
  for (const f of audioFiles) {
    const base = path.basename(f).toLowerCase();
    assert.doesNotMatch(base, /pop|plop|bubble/, 'no pop/plop/bubble audio file: ' + base);
    assert.ok(fs.statSync(f).size > 500, 'non-empty audio file: ' + base);
  }
  const credits = fs.readFileSync(path.join(ROOT, 'AUDIO-CREDITS.md'), 'utf8');
  assert.doesNotMatch(credits, /click_002/, 'tap.mp3 replaced UI click with soft recorded chip lay');
  assert.match(credits, /chip-lay-1/);
});

test('engine tracks session stats (handsWon, allIns, biggestPot, bestHand, netProfit) and resetSession()', () => {
  const t = new Table({ cfg: { sb: 10, bb: 20, startStack: 1000 } });
  t.sit(0, { id: 'p0', name: 'Alice' });
  t.sit(1, { id: 'p1', name: 'Bob' });
  t.startHand();
  // Heads-up: button (seat 0) is SB and acts first preflop -> shove all-in, seat 1 calls
  const actor1 = t.hand.toAct;
  const L1 = t.legal(actor1);
  assert.equal(t.act(actor1, 'raise', L1.maxTo).ok, true);
  const actor2 = t.hand.toAct;
  assert.equal(t.act(actor2, 'call').ok, true);
  assert.equal(t.hand.done, true);

  const v = t.view(0);
  assert.equal(v.session.handsPlayed, 1);
  assert.ok(v.session.biggestPot && v.session.biggestPot.amount > 0);
  assert.ok(v.session.bestHand && v.session.bestHand.label.length > 0);
  const totalAllIns = v.seats.filter(Boolean).reduce((a, s) => a + s.stats.allIns, 0);
  assert.ok(totalAllIns >= 1, 'all-in counted');
  const totalNet = v.seats.filter(Boolean).reduce((a, s) => a + s.stats.netProfit, 0);
  assert.equal(totalNet, 0, 'zero-sum net profit across table');

  // Reset session keeps players seated and restores startStack & clean stats
  t.resetSession();
  const v2 = t.view(0);
  assert.equal(v2.handNum, 0);
  assert.equal(v2.session.handsPlayed, 0);
  assert.equal(v2.session.biggestPot, null);
  assert.equal(v2.seats[0].stack, 1000);
  assert.equal(v2.seats[1].stack, 1000);
  assert.equal(v2.seats[0].stats.handsWon, 0);
});

test('socket quickSolo and newSession work end-to-end', async () => {
  const g = createGameServer({ fast: true });
  await new Promise(r => g.listen(0, r));
  const url = 'http://localhost:' + g.server.address().port;
  const c = Client(url, { transports: ['websocket'] });
  try {
    let lastState = null;
    c.on('state', s => { lastState = s; });
    const res = await new Promise(r => c.emit('quickSolo', { name: 'Mike', bots: 3 }, r));
    assert.equal(res.ok, true);
    assert.equal(res.code.length, 4);
    await new Promise(r => setTimeout(r, 250));
    assert.ok(lastState, 'received state');
    assert.equal(lastState.seats.filter(Boolean).length, 4, 'host + 3 bots seated');
    assert.equal(lastState.running, true, 'quickSolo starts immediately');

    const ns = await new Promise(r => c.emit('newSession', null, r));
    assert.equal(ns.ok, true);
    await new Promise(r => setTimeout(r, 150));
    assert.equal(lastState.seats.filter(Boolean).length, 4, 'players stay seated after newSession');
  } finally {
    c.close();
    g.close();
  }
});

test('chat has zero word filtering while masking links/emails/phones', () => {
  assert.equal(CHAT.mask('damn nice river bluff hell yeah'), 'damn nice river bluff hell yeah');
  assert.ok(CHAT.mask('check https://evil.example.com').includes('***'));
});
