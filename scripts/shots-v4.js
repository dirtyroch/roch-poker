'use strict';
const path = require('path');
const puppeteer = require('puppeteer-core');
const { createGameServer, botAvatar } = require('../server');
const OUT = '/workspace/roch-poker-shots';
const wait = ms => new Promise(r => setTimeout(r, ms));
const V = { phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desktop: { width: 1366, height: 768 } };
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  for (const view of ['desktop', 'phone']) {
    for (const style of ['classic', 'double', 'plo']) {
      const g = createGameServer(); await new Promise(r => g.listen(0, r));
      const page = await browser.newPage(); await page.setViewport(V[view]);
      page.on('pageerror', e => console.log('PAGEERROR', style, e.message));
      await page.evaluateOnNewDocument(() => { localStorage.setItem('rp_name', '"Mike"'); localStorage.setItem('rp_mute', 'true'); });
      await page.goto('http://localhost:' + g.server.address().port + '/', { waitUntil: 'networkidle0' });
      await page.click('#create'); await wait(300);
      const room = [...g.rooms.values()][0], t = room.table;
      ['Bot Bubba', 'Bot Dottie', 'Bot Earl', 'Bot Lulu', 'Bot Hank'].forEach((n, k) => t.sit(t.firstEmptySeat(), { id: 'b' + k, name: n, bot: true, avatar: botAvatar(k + 2) }));
      Object.assign(t.cfg, { sb: 5, bb: 10, startStack: 1000, bombAnte: 5, bombStyle: style, actionTime: 90 }); t.button = -1;
      t.seats.forEach(s => s && (s.stack = 1000));
      room.running = true; t.bombNext = true; t.startHand(); g.refresh(room);
      await wait(4200);
      // mid-hand: check/call a bit so bets show
      for (let k = 0; k < 3 && t.hand && !t.hand.done && t.hand.toAct !== 0; k++) { t.act(t.hand.toAct, t.legal(t.hand.toAct).canCheck ? 'check' : 'call'); }
      g.refresh(room); await wait(400);
      await page.screenshot({ path: path.join(OUT, 'v4-' + view + '-' + style + '-midhand.png') });
      if (style !== 'classic') {
        let guard = 0;
        while (t.hand && !t.hand.done && guard++ < 60) { const i = t.hand.toAct; t.act(i, t.legal(i).canCheck ? 'check' : 'call'); }
        g.refresh(room); await wait(2600);
        await page.screenshot({ path: path.join(OUT, 'v4-' + view + '-' + style + '-showdown.png') });
      }
      console.log('shot', view, style, 'boards', t.hand && t.hand.boards ? t.hand.boards.map(b => b.length).join('/') : '', 'done', t.hand && t.hand.done);
      await page.close(); g.close();
    }
  }
  await browser.close();
})();
