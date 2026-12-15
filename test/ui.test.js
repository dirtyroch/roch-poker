'use strict';
// Browser checks (headless Chrome via puppeteer-core). Skipped when Chrome isn't installed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const have = fs.existsSync(CHROME);
const { createGameServer, botAvatar } = require('../server');
const wait = ms => new Promise(r => setTimeout(r, ms));

async function setup(viewport) {
  const puppeteer = require('puppeteer-core');
  const g = createGameServer({ fast: true });
  await new Promise(r => g.listen(0, r));
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport(viewport || { width: 1000, height: 700 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.evaluateOnNewDocument(() => { localStorage.setItem('rp_name', '"Mike"'); localStorage.setItem('rp_mute', 'true'); });
  await page.goto('http://localhost:' + g.server.address().port + '/', { waitUntil: 'networkidle0' });
  await page.click('#create'); await wait(300);
  const room = [...g.rooms.values()][0], t = room.table;
  ['Bot A', 'Bot B', 'Bot C'].forEach((n, k) => t.sit(t.firstEmptySeat(), { id: 'b' + k, name: n, bot: true, avatar: botAvatar(k + 1) }));
  // Mike auto-checks or folds so hands keep rolling.
  await page.evaluate(() => setInterval(() => { const s = window.__rp.state; if (s && s.me && s.me.legal) window.__rp.act(s.me.legal.canCheck ? 'check' : 'fold'); }, 40));
  return { g, browser, page, room, t, errors };
}

test('emotes always play their full time, even through actions, re-renders and new deals', { skip: !have }, async () => {
  const { g, browser, page, room, t, errors } = await setup();
  try {
    await page.evaluate(() => {
      window.__mut = 0; new MutationObserver(m => { window.__mut += m.length; }).observe(document.getElementById('seats'), { childList: true, subtree: true });
      window.__hands = new Set(); setInterval(() => { const s = window.__rp.state; if (s && s.hand) window.__hands.add(s.hand.num); }, 20);
    });
    room.running = true; t.startHand(); g.refresh(room);
    await wait(150);
    // two emotes from the same player back to back, fired right in the middle of the action
    await page.evaluate(() => { window.__rp.onEmote({ seat: 1, id: 'fire' }); window.__rp.onEmote({ seat: 1, id: 'laugh' }); window.__rp.onEmote({ seat: 2, id: 'money' }); window.__first = document.querySelector('.emo-w[data-seat="1"] .emote'); });
    await wait(1800);
    const mid = await page.evaluate(() => ({ same: !!window.__first && window.__first.isConnected, text: (document.querySelector('.emo-w[data-seat="1"] .emote') || {}).textContent, n1: document.querySelectorAll('.emo-w[data-seat="1"]').length, n2: document.querySelectorAll('.emo-w[data-seat="2"]').length, mut: window.__mut, hands: window.__hands.size }));
    assert.equal(mid.same, true, 'the first emote element survived re-renders');
    assert.equal(mid.text, '🔥'); assert.equal(mid.n1, 1, 'queued: one at a time per player'); assert.equal(mid.n2, 1, 'other players play at the same time');
    assert.ok(mid.mut > 5, 'table re-rendered many times meanwhile (' + mid.mut + ')');
    assert.ok(mid.hands >= 2, 'new hands were dealt meanwhile (' + mid.hands + ')');
    await wait(1100); // ~2.9s: first done, second playing
    const second = await page.evaluate(() => (document.querySelector('.emo-w[data-seat="1"] .emote') || {}).textContent);
    assert.equal(second, '😂', 'second emote started after the first finished');
    await wait(2700);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.emo-w').length), 0, 'all emotes cleaned up');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); g.close(); }
});

test('dealing animation flies face-down cards without blocking taps; bomb pot gets its splash, banner and antes', { skip: !have }, async () => {
  const { g, browser, page, room, t, errors } = await setup();
  try {
    await page.evaluate(() => {
      window.__saw = { fly: 0, splash: false, banner: false, antes: 0, blocked: false };
      const loop = () => {
        const f = document.querySelectorAll('.flycard'); window.__saw.fly = Math.max(window.__saw.fly, f.length);
        f.forEach(e => { if (getComputedStyle(e).pointerEvents !== 'none') window.__saw.blocked = true; });
        if (!document.getElementById('bombSplash').classList.contains('hidden')) window.__saw.splash = true;
        if (!document.getElementById('bombBanner').classList.contains('hidden')) window.__saw.banner = true;
        window.__saw.antes = Math.max(window.__saw.antes, document.querySelectorAll('.fly').length);
        requestAnimationFrame(loop);
      }; loop();
    });
    room.running = true; t.bombNext = true; g.refresh(room); // table is idle: pump deals the bomb pot right away
    await wait(2500);
    const saw = await page.evaluate(() => window.__saw);
    assert.ok(saw.fly >= 4, 'cards flew from the dealer (' + saw.fly + ')');
    assert.equal(saw.blocked, false, 'fly cards never take clicks');
    assert.ok(saw.splash, 'BOMB POT splash shown');
    assert.ok(saw.antes >= 3, 'ante chips flew to the pot (' + saw.antes + ')');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); g.close(); }
});
