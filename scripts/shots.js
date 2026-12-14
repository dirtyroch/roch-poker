'use strict';
// Headless screenshots of the real game: node scripts/shots.js [outDir]
const path = require('path');
const puppeteer = require('puppeteer-core');
const { createGameServer, botAvatar } = require('../server');
const OUT = process.argv[2] || path.join(__dirname, '..', '..', 'roch-poker-shots');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const g = createGameServer();
  await new Promise(r => g.listen(0, r));
  const url = 'http://localhost:' + g.server.address().port + '/';
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const VIEWS = { phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desktop: { width: 1366, height: 768 } };
  const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('shot', name); };
  async function newPage(view, name, avatar) {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport(VIEWS[view]);
    await p.evaluateOnNewDocument((n, a) => { localStorage.setItem('rp_name', JSON.stringify(n)); if (a) localStorage.setItem('rp_avatar', JSON.stringify(a)); localStorage.setItem('rp_mute', 'true'); }, name, avatar);
    p.on('pageerror', e => console.log('PAGEERROR', view, e.message));
    await p.goto(url, { waitUntil: 'networkidle0' });
    return p;
  }
  const mike = { body: 'm', skin: '#c68e64', hair: 'short', hairColor: '#111111', hat: 'cowboy', hatColor: '#6d4c41', shirt: 'suit', shirtColor: '#17202a', face: 'smirk', glasses: 'aviator' };

  // 1. Character maker
  for (const v of ['phone', 'desktop']) {
    const p = await newPage(v, 'Mike', mike);
    await shot(p, v + '-1-home');
    await p.click('#customize'); await wait(200);
    await p.click('[data-tab="skin"]'); await wait(300);
    await shot(p, v + '-2-creator-skin-wheel');
    await p.click('[data-tab="hat"]'); await wait(200);
    await shot(p, v + '-2b-creator-hats');
    await p.close();
  }

  // 2. A table: Mike on phone hosts, Sis on desktop, 5 bots.
  const A = await newPage('phone', 'Mike', mike);
  await A.click('#create'); await wait(500);
  const code = [...g.rooms.keys()][0];
  const room = g.rooms.get(code);
  const D = await newPage('desktop', 'Sis', { body: 'f', skin: '#f1c7a5', hair: 'long', hairColor: '#d4a54a', hat: 'none', shirt: 'hawaii', shirtColor: '#e84393', face: 'grin', glasses: 'star' });
  await D.type('#code', code); await D.click('#join'); await wait(500);
  const t = room.table;
  ['Bot Bubba', 'Bot Dottie', 'Bot Earl', 'Bot Lulu', 'Bot Hank'].forEach((n, k) => t.sit(t.firstEmptySeat(), { id: 'b' + k, name: n, bot: true, avatar: botAvatar(k + 2) }));
  Object.assign(t.cfg, { sb: 500, bb: 1000, startStack: 250000, bombMode: 'vote', actionTime: 90 });
  t.seats.forEach(s => s && (s.stack = 250000));
  t.seats[4].stack = 60000; // a short stack for a side pot
  // Seats: 0 Mike, 1 Sis, 2-6 bots. Button will be 0 -> sb 1, bb 2, utg 3.
  t.nextDeck = null;
  const H = require('../test/helpers');
  H.stack(t, { 0: ['Ah', 'Kh'], 1: ['Qs', 'Qd'], 2: ['7c', '2d'], 3: ['Js', 'Td'], 4: ['9s', '9c'], 5: ['5c', '4c'], 6: ['8d', '3s'] }, ['Qh', 'Th', '2h', 'Jh', '9h']);
  room.running = true;
  t.startHand();
  t.act(3, 'raise', 6000); t.act(4, 'allin'); t.act(5, 'call'); t.act(6, 'fold'); t.act(0, 'raise', 150000); t.act(1, 'call'); t.act(2, 'fold'); t.act(3, 'fold'); t.act(5, 'fold');
  // Flop: Sis bets, Mike to act
  t.act(1, 'bet', 40000);
  g.refresh(room); await wait(900);
  await shot(A, 'phone-3-table-big-pot');
  await shot(D, 'desktop-3-table-big-pot');
  // Chat + emotes
  await D.click('#chatFab'); await D.type('#chatInput', 'you are NOT calling that 😤 text me 555-867-5309'); await D.click('#chatForm button'); await wait(150);
  await D.click('#emoteFab'); await D.click('[data-e="fire"]'); await wait(200);
  await A.click('#emoteFab'); await A.click('[data-e="laugh"]'); await wait(450);
  await shot(A, 'phone-4-chat-emote');
  await shot(D, 'desktop-4-chat-emote');
  await D.click('#chatClose');
  // Mike opens the raise panel
  await wait(1800);
  await A.click('[data-a="raise"]'); await wait(200);
  await shot(A, 'phone-5-raise-panel');
  await A.click('#raiseCancel');
  // Mike goes all-in, Sis calls: showdown with a side pot
  t.act(0, 'allin'); t.act(1, 'call');
  g.refresh(room); await wait(1500);
  await shot(A, 'phone-6-showdown');
  await shot(D, 'desktop-6-showdown');
  // Bomb pot
  for (let i = 0; i < 10; i++) if (t.seats[i] && t.seats[i].stack === 0) t.rebuy(i);
  t.bombNext = true; t.cfg.bombAnte = 5;
  t.startHand(); g.refresh(room); await wait(1200);
  await shot(A, 'phone-7-bomb-pot');
  await shot(D, 'desktop-7-bomb-pot');
  const r = t.hand;
  console.log('bomb', r.bomb, 'street', r.street, 'pot', t.potTotal());
  await browser.close(); g.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
