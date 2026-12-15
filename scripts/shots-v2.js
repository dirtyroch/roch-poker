'use strict';
// Screenshots for music/emotes/backgrounds/deal/bomb: node scripts/shots-v2.js [outDir]
const path = require('path');
const puppeteer = require('puppeteer-core');
const { createGameServer, botAvatar } = require('../server');
const OUT = process.argv[2] || path.join(__dirname, '..', '..', 'roch-poker-shots');
const wait = ms => new Promise(r => setTimeout(r, ms));
const VIEWS = { phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desktop: { width: 1366, height: 768 } };
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  for (const view of ['desktop', 'phone']) {
    const g = createGameServer();
    await new Promise(r => g.listen(0, r));
    const page = await browser.newPage();
    await page.setViewport(VIEWS[view]);
    page.on('pageerror', e => console.log('PAGEERROR', e.message));
    await page.evaluateOnNewDocument(() => { localStorage.setItem('rp_name', '"Mike"'); localStorage.setItem('rp_mute', 'true'); });
    await page.goto('http://localhost:' + g.server.address().port + '/', { waitUntil: 'networkidle0' });
    await page.click('#create'); await wait(300);
    const room = [...g.rooms.values()][0], t = room.table;
    ['Bot Bubba', 'Bot Dottie', 'Bot Earl', 'Bot Lulu', 'Bot Hank', 'Bot Pearl', 'Bot Vinnie'].forEach((n, k) => t.sit(t.firstEmptySeat(), { id: 'b' + k, name: n, bot: true, avatar: botAvatar(k + 2) }));
    Object.assign(t.cfg, { sb: 500, bb: 1000, startStack: 250000, bombAnte: 5, actionTime: 90 });
    t.seats.forEach(s => s && (s.stack = 250000));
    const shot = async n => { await page.screenshot({ path: path.join(OUT, 'v2-' + view + '-' + n + '.png') }); console.log('shot', view, n); };
    // Host arms a bomb pot from the real button, then the table deals it.
    await page.click('#bombArm'); await wait(250);
    room.running = true; g.refresh(room); // armed + idle table: pump deals the bomb pot right away
    await wait(750); await shot('bomb-splash-deal');
    await wait(2600);
    t.act(t.hand.toAct, 'bet', 4000); g.refresh(room); await wait(300);
    await page.click('#bombArm'); await wait(350); await shot('bomb-armed-banner'); // armed again mid-hand: banner for everyone
    await page.click('#bombArm'); await wait(250);
    // one emote mid-hand
    await page.evaluate(() => { window.__rp.onEmote({ seat: 2, id: 'fire' }); window.__rp.onEmote({ seat: 3, id: 'money' }); });
    await wait(500);
    const open = async key => { await page.click('#menuBtn'); await wait(120); await page.click('[data-bg="' + key + '"]'); await page.click('#menu [data-close]'); await wait(250); };
    for (const k of ['casino', 'suits', 'eighties', 'franklin', 'ocean']) { await open(k); await shot('table-bg-' + k); }
    await page.click('#menuBtn'); await wait(150);
    await page.evaluate(() => document.querySelector('#bgSw').scrollIntoView({ block: 'start' }));
    await wait(150); await shot('settings-backgrounds-music');
    await page.evaluate(() => document.querySelector('#musicVol').scrollIntoView({ block: 'end' })); await wait(100); await shot('settings-music');
    await page.click('#menu [data-close]'); await open('velvet');
    // a normal (non-bomb) deal in flight
    while (t.hand && !t.hand.done) t.act(t.hand.toAct, 'fold');
    g.refresh(room); await wait(100);
    t.startHand(); g.refresh(room); await wait(380); await shot('deal-in-flight');
    await page.close(); g.close();
  }
  await browser.close();
})();
