(function () {
  'use strict';
  const G = window.GAME || { GAME_NAME: 'Poker', TAGLINE: '' };
  const $ = (s, root) => (root || document).querySelector(s);
  const LS = { get: (k, d) => { try { const v = localStorage.getItem('rp_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('rp_' + k, JSON.stringify(v)); } catch (e) {} } };
  const fmt = CHIPS.fmt;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const BASE_TITLE = G.GAME_NAME + " — Free Texas Hold'em Poker with Friends | Roch Games";
  document.title = BASE_TITLE;
  document.querySelectorAll('.game-name').forEach(e => (e.textContent = G.GAME_NAME));
  document.querySelectorAll('.tagline').forEach(e => (e.textContent = G.TAGLINE));

  // ---------- Sound: real recorded card and chip foley (Kenney CC0) ----------
  const SND = { shuffle: ['shuffle'], deal: ['deal1', 'deal2'], flick: ['flick'], flip: ['flip'], fold: ['fold'], check: ['check'], bet: ['bet1', 'bet2', 'chip'], allin: ['allin'], win: ['win'], tap: ['tap'], boom: ['boom'] };
  // Separate sound-effects and music volume, like Roch Island. Master mute = the top-bar speaker. All saved per device.
  let muted = LS.get('mute', false);
  let sfxOn = LS.get('sfx', true), sfxVol = LS.get('sfxVol', 0.8);
  // Sound effects play through ONE shared Web Audio context from buffers decoded once up front.
  // (Before, every effect cloned an <audio> element, and each new media element made the Tesla
  // browser's audio output hiccup, so the music stuttered on every tab tap and on busy deals.)
  const SFX_FILES = Object.values(SND).flat().map(n => 'audio/' + n + '.mp3');
  let actx = null, master = null;
  const buffers = {}, loading = {}, recent = {};
  function ctx() {
    if (actx) { if (actx.state === 'suspended') actx.resume().catch(() => {}); return actx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { actx = new AC({ latencyHint: 'playback' }); } catch (e) { actx = new AC(); }
    master = actx.createGain(); master.connect(actx.destination);
    return actx;
  }
  function loadBuf(path) {
    if (buffers[path] || loading[path]) return;
    const c = ctx(); if (!c) return;
    loading[path] = true;
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 15000);
    fetch(path, { signal: ac.signal }).finally(() => clearTimeout(tm)).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(buf => { buf.__path = path; buffers[path] = buf; }).catch(() => { loading[path] = false; });
  }
  function warmSfx() { if (!ctx()) return; SFX_FILES.forEach(loadBuf); if (!warmSfx.emotes) { warmSfx.emotes = true; setTimeout(() => ['angry', 'clap', 'cool', 'cry', 'fire', 'gg', 'laugh', 'money', 'pibble', 'shocked', 'think', 'thumbs'].forEach(n => loadBuf('audio/emotes/' + n + '.mp3')), 1500); } }
  function playFile(path, vol) {
    if (muted || !sfxOn || sfxVol <= 0) return;
    const c = ctx();
    if (!c) return;
    const buf = buffers[path];
    if (!buf) { loadBuf(path); return; } // not decoded yet: skip rather than stall the main thread
    const now = performance.now();
    if (recent[path] && now - recent[path] < 45) return; // same sound twice in one frame: play it once
    recent[path] = now;
    const src = c.createBufferSource(); src.buffer = buf; src.__path = path;
    const g = c.createGain(); g.gain.value = Math.max(0, Math.min(1, vol * sfxVol));
    src.connect(g).connect(master); src.start();
    if (Array.isArray(window.__sfxLog)) window.__sfxLog.push({ src: path.slice(path.indexOf('audio/') + 6), vol: g.gain.value, t: Date.now() }); // test hook
  }
  function play(name, vol = 0.8) {
    if (!SND[name]) return;
    playFile('audio/' + SND[name][Math.floor(Math.random() * SND[name].length)] + '.mp3', vol);
  }
  function setMute(m) { muted = m; LS.set('mute', m); $('#soundBtn').textContent = m ? '🔇' : '🔊'; $('#soundBtn').setAttribute('aria-label', m ? 'Unmute all sound' : 'Mute all sound'); musicSync(); syncAudioUI(); }

  // ---------- Music: public-domain ragtime piano loop (see CREDITS.md). On by default, low volume, starts after the first tap ----------
  let musicOn = LS.get('music', true), musicVol = LS.get('musicVol', 0.36), mus = null, gesture = false;
  function musicSync() {
    const want = musicOn && musicVol > 0 && !muted && gesture && !document.hidden;
    if (want && !mus) { mus = new Audio('audio/music/maple-leaf-rag.mp3'); mus.loop = true; mus.preload = 'auto'; mus.setAttribute('playsinline', ''); mus.setAttribute('webkit-playsinline', ''); }
    if (!mus) return;
    mus.volume = Math.max(0, Math.min(1, musicVol));
    if (want) mus.play().catch(() => {}); else mus.pause();
  }
  // iOS Safari only grants playback on touchend/click; if an earlier gesture was refused, every later tap retries.
  const firstGesture = () => { gesture = true; if (!mus || mus.paused) musicSync(); };
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, firstGesture, { capture: true, passive: true }));
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (_) {}
  document.addEventListener('visibilitychange', musicSync);
  warmSfx(); // decode every effect once, up front

  // ---------- View options (per player) ----------
  const FELTS = { green: ['#13804a', '#0a4a2b'], blue: ['#1f5fa3', '#0e2c55'], red: ['#9b1f2a', '#560f15'], purple: ['#6a3197', '#351550'], black: ['#34343a', '#111114'], teal: ['#138a83', '#0a4a46'] };
  const BACKS = { red: ['#b71c1c', '#e53935', ''], blue: ['#0d47a1', '#1e88e5', 'pat-diamond'], black: ['#111', '#444', 'pat-dots'], gold: ['#8a6d1d', '#f4c430', 'pat-gold'] };
  let felt = LS.get('felt', 'green'), back = LS.get('back', 'red'), four = LS.get('four', false), bg = LS.get('bg', BG.DEFAULT), bgColor = LS.get('bgColor', '#2b59c3');
  const bgKeys = () => Object.keys(BG.COLORS).concat(['custom'], Object.keys(BG.THEMES));
  const bgName = k => k === 'custom' ? 'Custom' : (BG.COLORS[k] || BG.THEMES[k])[0];
  function applyView() {
    const f = FELTS[felt] || FELTS.green, b = BACKS[back] || BACKS.red, r = document.documentElement.style;
    r.setProperty('--felt', f[0]); r.setProperty('--felt2', f[1]); r.setProperty('--back1', b[0]); r.setProperty('--back2', b[1]);
    document.body.classList.toggle('four', !!four);
    $('#feltSw').innerHTML = Object.entries(FELTS).map(([k, v]) => '<button data-felt="' + k + '" class="' + (k === felt ? 'on' : '') + '" title="' + k + '" style="background:radial-gradient(' + v[0] + ',' + v[1] + ')"></button>').join('');
    $('#backSw').innerHTML = Object.keys(BACKS).map(k => '<button data-back="' + k + '" class="card back ' + BACKS[k][2] + (k === back ? ' on' : '') + '" title="' + k + '" style="--back1:' + BACKS[k][0] + ';--back2:' + BACKS[k][1] + ';width:40px;height:56px"></button>').join('');
    $('#fourColor').checked = !!four;
    if (!bgKeys().includes(bg)) bg = BG.DEFAULT;
    const R = BG.resolve(bg, bgColor);
    r.setProperty('--bg-base', R.base); r.setProperty('--bg-img', R.img); r.setProperty('--bg-size', R.size); r.setProperty('--bg-dim', R.dim);
    $('#bgSw').innerHTML = bgKeys().map(k => '<button data-bg="' + k + '" class="' + (k === bg ? 'on' : '') + '" title="' + bgName(k) + '"><span>' + bgName(k) + '</span></button>').join('');
    const PV = { casino: '130px', suits: '80px', eighties: '100px', franklin: '620px' };
    $('#bgSw').querySelectorAll('[data-bg]').forEach(b => { const q = BG.resolve(b.dataset.bg, bgColor); b.style.backgroundColor = q.base; b.style.backgroundImage = q.img; b.style.backgroundSize = PV[b.dataset.bg] || 'auto'; });
    $('#bgColor').value = bgColor;
    syncAudioUI();
  }
  function syncAudioUI() {
    const sw = (id, on) => { const b = $(id); b.classList.toggle('on', !!on); b.setAttribute('aria-checked', on ? 'true' : 'false'); };
    sw('#swMute', muted); sw('#swSfx', sfxOn); sw('#swMusic', musicOn);
    $('#sfxVol').value = Math.round(sfxVol * 100); $('#musicVol').value = Math.round(musicVol * 100);
    $('#sfxPct').textContent = Math.round(sfxVol * 100) + '%'; $('#musicPct').textContent = Math.round(musicVol * 100) + '%';
  }
  document.addEventListener('click', e => {
    const fb = e.target.closest('[data-felt]'); if (fb) { felt = fb.dataset.felt; LS.set('felt', felt); applyView(); }
    const bb = e.target.closest('[data-back]'); if (bb) { back = bb.dataset.back; LS.set('back', back); applyView(); if (S) render(S); }
    const bs = e.target.closest('[data-bg]'); if (bs) { bg = bs.dataset.bg; LS.set('bg', bg); applyView(); }
    const op = e.target.closest('[data-open]'); if (op) $('#' + op.dataset.open).classList.remove('hidden');
    if (e.target.matches('[data-close]') || e.target.classList.contains('modal')) e.target.closest('.modal').classList.add('hidden');
  });
  $('#fourColor').onchange = e => { four = e.target.checked; LS.set('four', four); applyView(); };
  $('#bgColor').oninput = e => { bgColor = e.target.value; bg = 'custom'; LS.set('bgColor', bgColor); LS.set('bg', bg); applyView(); };
  $('#swMute').onclick = () => setMute(!muted);
  $('#swSfx').onclick = () => { sfxOn = !sfxOn; LS.set('sfx', sfxOn); syncAudioUI(); if (sfxOn) play('chip', 0.7); };
  $('#swMusic').onclick = () => { musicOn = !musicOn; LS.set('music', musicOn); musicSync(); syncAudioUI(); };
  $('#sfxVol').oninput = e => { sfxVol = e.target.value / 100; LS.set('sfxVol', sfxVol); if (sfxVol > 0 && !sfxOn) { sfxOn = true; LS.set('sfx', true); } syncAudioUI(); };
  $('#sfxVol').onchange = () => play('chip', 0.8);
  $('#musicVol').oninput = e => { musicVol = e.target.value / 100; LS.set('musicVol', musicVol); if (musicVol > 0 && !musicOn) { musicOn = true; LS.set('music', true); } musicSync(); syncAudioUI(); };
  applyView(); setMute(muted);

  // ---------- Cards ----------
  const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
  function cardHTML(c, cls = '') {
    if (!c || c === '??') return '<div class="card back ' + (BACKS[back] || BACKS.red)[2] + ' ' + cls + '"></div>';
    const r = c[0] === 'T' ? '10' : c[0], s = c[1];
    return '<div class="card ' + s + ' ' + (s === 'h' || s === 'd' ? 'red ' : '') + cls + '"><span>' + r + '</span><span class="s">' + SUIT[s] + '</span></div>';
  }

  // ---------- Character maker ----------
  let avatar = Object.assign({}, AV.DEF, LS.get('avatar', null) || AV.random());
  LS.set('avatar', avatar);
  const TABS = [['body', 'Body'], ['skin', 'Skin'], ['hair', 'Hair'], ['face', 'Face'], ['glasses', 'Glasses'], ['hat', 'Hat'], ['shirt', 'Outfit']];
  let tab = 'body';
  function homeAvatar() { $('#avatarBtn').innerHTML = AV.svg(avatar, 120, '#1c5e3b'); }
  function saveAvatar() { LS.set('avatar', avatar); homeAvatar(); $('#crPreview').innerHTML = AV.svg(avatar, 150, '#1c5e3b'); if (sock && S) sock.emit('avatar', avatar); }
  function openCreator() { $('#home').classList.add('hidden'); $('#table').classList.add('hidden'); $('#menu').classList.add('hidden'); $('#creator').classList.remove('hidden'); saveAvatar(); drawTab(); }
  function closeCreator() { $('#creator').classList.add('hidden'); (S ? $('#table') : $('#home')).classList.remove('hidden'); if (S) render(S); }
  $('#customize').onclick = $('#avatarBtn').onclick = openCreator;
  $('#crBack').onclick = closeCreator;
  $('#crRandom').onclick = () => { avatar = Object.assign({}, AV.DEF, AV.random()); saveAvatar(); drawTab(); };
  $('#editChar').onclick = openCreator;

  function optionGrid(key) {
    return '<div class="opts">' + AV.OPTS[key].map(([v, label]) => {
      const a = Object.assign({}, avatar, { [key]: v });
      return '<button class="opt ' + (avatar[key] === v ? 'on' : '') + '" data-k="' + key + '" data-v="' + v + '">' + AV.svg(a, 64, '#24313f') + '<span>' + label + '</span></button>';
    }).join('') + '</div>';
  }
  function presets(key, list) { return '<div class="presets">' + list.map(c => '<button class="sw ' + (avatar[key] === c ? 'on' : '') + '" data-ck="' + key + '" data-c="' + c + '" style="background:' + c + '"></button>').join('') + '</div>'; }
  // One cached panel per tab. Switching tabs only swaps which panel is shown (no innerHTML rebuild),
  // and panels are rebuilt only when the avatar changes (item taps), so tab taps stay cheap.
  const panels = {};
  let panelsFor = null;
  $('#crTabs').innerHTML = TABS.map(([k, l]) => '<button data-tab="' + k + '">' + l + '</button>').join('');
  function buildPanel(t) {
    const p = document.createElement('div');
    p.className = 'cr-panel'; p.dataset.panel = t;
    if (t === 'skin') p.innerHTML = '<div class="wheel-wrap" id="wheelSkin"></div><div class="section-title">Presets</div>' + presets('skin', AV.SKIN);
    else if (t === 'hair') p.innerHTML = optionGrid('hair') + '<div class="section-title">Hair color</div>' + presets('hairColor', AV.HAIR) + '<div class="wheel-wrap" id="wheelHair"></div>';
    else if (t === 'hat') p.innerHTML = optionGrid('hat') + '<div class="section-title">Hat color</div>' + presets('hatColor', AV.COLORS);
    else if (t === 'shirt') p.innerHTML = optionGrid('shirt') + '<div class="section-title">Outfit color</div>' + presets('shirtColor', AV.COLORS) + '<div class="wheel-wrap" id="wheelShirt"></div>';
    else p.innerHTML = optionGrid(t);
    if (t === 'skin') makeWheel($('#wheelSkin', p), 'skin');
    if (t === 'hair') makeWheel($('#wheelHair', p), 'hairColor');
    if (t === 'shirt') makeWheel($('#wheelShirt', p), 'shirtColor');
    return p;
  }
  function drawTab() {
    $('#crTabs').querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const body = $('#crBody'), sig = JSON.stringify(avatar);
    if (sig !== panelsFor) { for (const k in panels) delete panels[k]; body.textContent = ''; panelsFor = sig; }
    let p = panels[tab];
    if (!p) { p = panels[tab] = buildPanel(tab); body.appendChild(p); }
    for (const k in panels) panels[k].hidden = k !== tab;
    // Pre-build the other panels one at a time while idle, so the first tap on each tab is cheap too.
    if (!drawTab.idle && TABS.some(([k]) => !panels[k])) { drawTab.idle = true; idle(() => { drawTab.idle = false; prebuildNext(); }); }
  }
  function prebuildNext() {
    if (JSON.stringify(avatar) !== panelsFor) return;
    const k = (TABS.find(([k]) => !panels[k]) || [])[0]; if (!k) return;
    const q = panels[k] = buildPanel(k); q.hidden = true; $('#crBody').appendChild(q);
    if (TABS.some(([k]) => !panels[k])) idle(prebuildNext);
  }
  const idle = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 400 }) : f => setTimeout(f, 60);
  $('#crTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; drawTab(); play('tap', 0.4); } };
  $('#crBody').onclick = e => {
    const o = e.target.closest('[data-k]'); if (o) { avatar[o.dataset.k] = o.dataset.v; if (o.dataset.k === 'body' && o.dataset.v === 'f' && ['short', 'buzz'].includes(avatar.hair)) avatar.hair = 'long'; saveAvatar(); drawTab(); }
    const c = e.target.closest('[data-ck]'); if (c) { avatar[c.dataset.ck] = c.dataset.c; saveAvatar(); drawTab(); }
  };

  // A real HSV color wheel: angle = hue, distance from center = saturation, slider = brightness.
  function hexToHsv(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx };
  }
  function hsvToHex(h, s, v) {
    const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }
  let wheelPixels = null;
  function makeWheel(el, key) {
    el.innerHTML = '<div class="section-title">Color wheel</div><div class="wheel"><canvas width="440" height="440"></canvas><div class="knob"></div></div><input type="range" class="bright" min="10" max="100" aria-label="Brightness">';
    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d'), knob = el.querySelector('.knob'), br = el.querySelector('.bright');
    const R = 220;
    // The wheel pixels never change: compute them once and reuse (was ~170-290 ms of main-thread work per tab open).
    if (!wheelPixels) {
      const img = ctx.createImageData(440, 440);
      for (let y = 0; y < 440; y++) for (let x = 0; x < 440; x++) {
        const dx = x - R, dy = y - R, d = Math.hypot(dx, dy) / R;
        if (d > 1) continue;
        const hex = hsvToHex((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, d, 1);
        const n = parseInt(hex.slice(1), 16), i = (y * 440 + x) * 4;
        img.data[i] = n >> 16; img.data[i + 1] = (n >> 8) & 255; img.data[i + 2] = n & 255; img.data[i + 3] = 255;
      }
      wheelPixels = img;
    }
    ctx.putImageData(wheelPixels, 0, 0);
    let hsv = hexToHsv(avatar[key]);
    br.value = Math.round(hsv.v * 100);
    const place = () => { const a = hsv.h * Math.PI / 180; knob.style.left = (110 + Math.cos(a) * hsv.s * 110) + 'px'; knob.style.top = (110 + Math.sin(a) * hsv.s * 110) + 'px'; knob.style.background = avatar[key]; br.style.accentColor = hsvToHex(hsv.h, hsv.s, 1); };
    const set = () => { avatar[key] = hsvToHex(hsv.h, hsv.s, hsv.v); place(); LS.set('avatar', avatar); $('#crPreview').innerHTML = AV.svg(avatar, 150, '#1c5e3b'); el.parentElement.querySelectorAll('[data-ck="' + key + '"]').forEach(b => b.classList.remove('on')); };
    const pick = e => { const r = cv.getBoundingClientRect(); const dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; hsv.h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360; hsv.s = Math.min(1, Math.hypot(dx, dy) / (r.width / 2)); set(); };
    let down = false;
    cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); pick(e); });
    cv.addEventListener('pointermove', e => down && pick(e));
    cv.addEventListener('pointerup', () => { down = false; saveAvatar(); });
    br.oninput = () => { hsv.v = br.value / 100; set(); };
    br.onchange = saveAvatar;
    place();
  }

  // ---------- Home / connect ----------
  homeAvatar();
  $('#name').value = LS.get('name', '');
  const qs = new URLSearchParams(location.search);
  if (qs.get('code')) $('#code').value = qs.get('code').toUpperCase().slice(0, 4);
  let token = LS.get('token', null);
  if (!token) { token = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); LS.set('token', token); }
  let sock = null, S = null, prev = null;
  function needName() { const n = $('#name').value.trim(); if (!n) { $('#homeErr').textContent = 'Type your name first.'; $('#name').focus(); return null; } LS.set('name', n); return n; }
  function connect() {
    if (sock) return sock;
    sock = io({ transports: ['websocket', 'polling'] });
    sock.on('state', onState);
    sock.on('chat', onChat);
    sock.on('chatHistory', h => { $('#chatLog').innerHTML = ''; h.forEach(l => addChatLine(l)); });
    sock.on('emote', onEmote);
    sock.on('connect', () => { const r = LS.get('room', null); if (r && S) sock.emit('join', { code: r, token, name: LS.get('name', 'Player'), avatar }, () => {}); });
    return sock;
  }
  function enter(res) {
    if (!res || !res.ok) { $('#homeErr').textContent = (res && res.error) || 'Could not connect.'; return; }
    LS.set('room', res.code);
    history.replaceState(null, '', '?code=' + res.code);
    document.title = 'Table ' + res.code + ' · ' + G.GAME_NAME + ' | Roch Games';
    $('#home').classList.add('hidden'); $('#table').classList.remove('hidden');
  }
  $('#create').onclick = () => { const n = needName(); if (!n) return; play('tap'); connect().emit('create', { name: n, avatar, token }, enter); };
  $('#quickSolo').onclick = () => { const n = needName(); if (!n) return; play('tap'); connect().emit('quickSolo', { name: n, avatar, token, bots: 3 }, enter); };
  $('#join').onclick = () => { const n = needName(); if (!n) return; const c = $('#code').value.trim().toUpperCase(); if (c.length !== 4) { $('#homeErr').textContent = 'Enter the 4-letter table code.'; return; } play('tap'); connect().emit('join', { code: c, name: n, avatar, token }, enter); };
  // Rejoin after a refresh.
  if (LS.get('room', null) && LS.get('name', '') && (!qs.get('code') || qs.get('code').toUpperCase() === LS.get('room'))) {
    connect().emit('join', { code: LS.get('room'), name: LS.get('name'), avatar, token }, r => (r && r.ok ? enter(r) : LS.set('room', null)));
  }

  const styleName = st => st === 'double' ? 'DOUBLE BOARD ' : st === 'plo' ? 'PLO DOUBLE BOARD ' : '';
  // ---------- Table rendering ----------
  const slot = (seat, my) => {
    const k = ((seat - (my < 0 ? 0 : my)) + 10) % 10;
    const a = (90 + k * 36) * Math.PI / 180;
    return { x: 50 + 50 * Math.cos(a), y: 50 + 50 * Math.sin(a), bx: 50 + 31 * Math.cos(a), by: 50 + 30 * Math.sin(a), a };
  };
  function seatEl(i) { return document.getElementById('seat-' + i); }

  function render(s) {
    const my = s.mySeat, h = s.hand, t = $('#seats');
    $('#roomCode').textContent = s.code;
    $('#blinds').textContent = (innerWidth < 460 ? '' : 'Blinds ') + fmt(s.cfg.sb) + '/' + fmt(s.cfg.bb) + (s.cfg.bombMode === 'every' ? ' · 💣 every ' + s.cfg.bombEvery : s.cfg.bombMode === 'vote' ? ' · 💣 vote' : '');
    const result = h && h.done ? h.result : null;
    const winSeats = new Set(result ? result.pots.filter(p => !p.returned).flatMap(p => p.winners) : []);
    const bestCards = new Set(result ? result.pots.flatMap(p => p.best || []) : []);
    let html = '';
    s.seats.forEach((p, i) => {
      if (!p) return;
      const pos = slot(i, my);
      const turn = h && !h.done && h.toAct === i;
      const shown = p.cards && p.cards[0] !== '??' && i !== my;
      const cls = ['seat', turn ? 'turn' : '', p.folded ? 'folded' : '', p.sittingOut || !s.connected[i] ? 'out' : '', pos.x > 55 ? 'left' : '', shown ? 'show' : '', winSeats.has(i) ? 'winner' : ''].join(' ');
      let cards = '';
      if (p.cards && (i !== my || shown)) cards = '<div class="hole' + (p.cards.length > 2 ? ' four' : '') + '">' + p.cards.map((c, k) => cardHTML(c, unland(h, i, k) + (bestCards.has(c) ? 'win' : (result && !result.byFold && shown ? 'dim' : '')))).join('') + '</div>';
      const last = p.allIn ? 'allin' : p.last;
      const lastTxt = { allin: 'All-in', fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise', SB: 'SB', BB: 'BB' }[last] || '';
      const btnPos = s.button === i ? '<div class="dealer" style="left:calc(50% - 10px + ' + (-40 * Math.cos(pos.a + 0.7)).toFixed(1) + 'px);top:' + (17 - 40 * Math.sin(pos.a + 0.7)).toFixed(1) + 'px">D</div>' : '';
      html += '<div class="' + cls + '" id="seat-' + i + '" style="left:' + pos.x + '%;top:' + pos.y + '%">' +
        (lastTxt && !winSeats.has(i) ? '<div class="last ' + last + '">' + lastTxt + '</div>' : '') +
        (winSeats.has(i) ? '<div class="last allin" style="background:var(--gold);color:#111">Winner</div>' : '') +
        '<div class="ava">' + AV.svg(p.avatar, 54, p.bot ? '#3b2f4a' : '#24313f') + '<div class="ring"></div></div>' + btnPos +
        '<div class="plate"><div class="nm">' + esc(p.name) + (p.bot ? ' 🤖' : '') + '</div><div class="st">' + (p.sittingOut ? 'Away' : p.stack ? fmt(p.stack) : 'Busted') + '</div></div>' + cards + '</div>';
      if (p.bet) html += '<div class="bet" id="bet-' + i + '" style="left:' + pos.bx + '%;top:' + pos.by + '%">' + CHIPS.stackHTML(p.bet, { cols: 3, per: 6 }) + '<div class="amt">' + fmt(p.bet) + '</div></div>';
    });
    t.innerHTML = html;
    // Board
    const boards = h ? (h.boards && h.boards.length ? h.boards : [h.board]) : [[]];
    const dbl = boards.length > 1;
    const hold = !!(deal && deal.bomb && h && deal.num === h.num && Date.now() < deal.boardAt + 500), holdBase = hold ? Math.max(0, (deal.boardAt - Date.now()) / 1000) : 0;
    const samePrev = !!(prev && prev.hand && h && prev.hand.num === h.num);
    const winB = b => new Set(result ? result.pots.filter(p => !p.returned && (!result.double || p.board === b)).flatMap(p => p.best || []) : []);
    const boardWinSeats = b => new Set(result && result.double ? result.boardWinners[b] : []);
    $('#board2Row').classList.toggle('hidden', !dbl);
    $('#boardLab1').classList.toggle('hidden', !dbl);
    $('#ploNote').classList.toggle('hidden', !(h && h.style === 'plo' && !h.done));
    $('#boards').classList.toggle('dbl', dbl);
    let freshAll = [];
    [0, 1].forEach(b => {
      const el = b ? $('#board2') : $('#board'); if (b && !dbl) return;
      const bd = boards[b] || [], wb = winB(b);
      const prevLen = samePrev ? (((prev.hand.boards && prev.hand.boards[b]) || (b ? [] : prev.hand.board) || []).length) : 0;
      el.innerHTML = bd.map((c, k) => cardHTML(c, (k >= prevLen ? 'deal ' : '') + (wb.has(c) ? 'win' : (result && !result.byFold ? 'dim' : '')))).join('');
      const fr = [...el.querySelectorAll('.deal')];
      // double board: board 2's cards of the same street land right after board 1's
      fr.forEach((c, k) => { c.style.animationDelay = (holdBase + (k + (b ? fr.length : 0)) * 0.12 + (b && dbl ? 0.0 : 0)) + 's'; c.dataset.b = b; });
      freshAll = freshAll.concat(fr.map(c => ({ c, b, base: bd.length - fr.length })));
      if (dbl && result) { const lab = b ? $('#boardLab2') : $('#boardLab1'); const ws = [...boardWinSeats(b)]; lab.textContent = 'Board ' + (b + 1) + (ws.length ? ': ' + ws.map(w => s.seats[w] ? s.seats[w].name : '?').join(' & ') : ''); lab.classList.toggle('won', ws.length > 0); }
      else if (!result) { (b ? $('#boardLab2') : $('#boardLab1')).textContent = 'Board ' + (b + 1); }
    });
    // One flick per new board card, when it lands (slide-in is 0.35s). Keyed by hand + board + card index, so re-renders never repeat it.
    freshAll.forEach(({ c, b, base }, k) => { const key = h.num + ':' + b + ':' + (base + [...freshAll].filter(x => x.b === b).indexOf({ c, b, base })); void key; });
    freshAll.forEach(({ c, b }) => { const key = h.num + ':' + b + ':' + c.outerHTML.length + ':' + [...c.parentElement.children].indexOf(c); if (boardHeard.has(key)) return; boardHeard.add(key); const dly = parseFloat(c.style.animationDelay) || 0; setTimeout(() => flick(0.6), (dly + 0.3) * 1000); });
    // Pot
    const behind = h ? (h.done ? 0 : h.potBehind) : 0;
    $('#potChips').innerHTML = CHIPS.stackHTML(behind, { cols: 5, per: 10, max: 40 });
    $('#potAmt').textContent = h && h.pot && !h.done ? 'Pot ' + fmt(h.pot) : '';
    $('#bombBadge').classList.toggle('hidden', !(h && h.bomb && !h.done));
    $('#bombBadge').textContent = '💣 ' + styleName(h && h.style) + 'BOMB POT';
    // Callout
    const co = $('#callout');
    if (result) {
      const nm = i => (s.seats[i] ? s.seats[i].name : '?');
      const real = result.pots.filter(p => !p.returned);
      const lines = result.double ? [0, 1].map(b => { const ps = real.filter(p => p.board === b); const agg = {}; ps.forEach(p => p.winners.forEach(w => (agg[w] = (agg[w] || 0) + (p.pays[w] || 0)))); const ws = Object.keys(agg).map(Number); return '<div>Board ' + (b + 1) + ': ' + ws.map(w => esc(nm(w))).join(' & ') + ' win' + (ws.length > 1 ? '' : 's') + ' ' + fmt(ws.reduce((a, w) => a + agg[w], 0)) + (ps[0] && ps[0].hand ? '<small>' + esc(ps[0].hand) + '</small>' : '') + '</div>'; })
        : real.map((p, k) => '<div>' + (real.length > 1 ? (k ? 'Side pot: ' : 'Main pot: ') : '') + p.winners.map(w => esc(nm(w))).join(' & ') + ' win' + (p.winners.length > 1 ? '' : 's') + ' ' + fmt(p.amount) + (p.hand ? '<small>' + esc(p.hand) + '</small>' : '') + '</div>');
      co.innerHTML = lines.join(''); co.classList.remove('hidden'); co.classList.toggle('dbl', !!result.double);
    } else co.classList.add('hidden');
    // Bomb vote pill
    const bv = $('#bombVote');
    bv.classList.toggle('hidden', s.cfg.bombMode !== 'vote');
    bv.classList.toggle('on', s.bombVotes.includes(my));
    bv.textContent = '💣 ' + (s.bombNext ? 'Bomb next!' : 'Vote ' + s.bombVotes.length + '/' + s.bombVotesNeeded);
    // Host menu
    $('#hostBox').classList.toggle('hidden', !s.isHost);
    $('#startBtn').textContent = s.running ? '⏸ Pause after hand' : '▶ Start game';
    $('#bombBanner').classList.toggle('hidden', !s.bombNext);
    $('#bombBanner').textContent = '💣 ' + styleName(s.cfg.bombStyle) + 'BOMB POT NEXT HAND';
    const sty = s.cfg.bombStyle || 'classic';
    $('#styleHow').textContent = { classic: 'Classic: 2 cards each, one board. The best hand wins the pot.', double: 'Double board: 2 cards each, two boards. Each board wins half the pot.', plo: '4-card double board (PLO): 4 cards each, two boards. Use exactly 2 of your 4 cards + 3 board cards. Each board wins half the pot.' }[sty] || '';
    const arm = $('#bombArm'); arm.classList.toggle('hidden', !s.isHost); arm.classList.toggle('on', !!s.bombArmed); arm.classList.add('arm'); arm.textContent = s.bombArmed ? '💣 ON' : '💣';
    const bn = $('#bombNextBtn'); bn.classList.toggle('on', !!s.bombArmed); bn.textContent = s.bombArmed ? '💣 Bomb next hand: ON · tap to cancel' : '💣 Bomb next hand: OFF · tap to arm';
    syncSettings(s);
    renderDock(s);
    $('#feed').textContent = (s.feed || []).slice(-1)[0] || '';
  }

  function renderDock(s) {
    const me = s.seats[s.mySeat], h = s.hand, L = s.me && s.me.legal;
    const inHand = h && me && me.inHand && !h.done;
    $('#myCards').innerHTML = me && me.inHand && me.cards ? me.cards.map((c, k) => cardHTML(c, unland(h, s.mySeat, k) + (h.done && h.result && new Set(h.result.pots.flatMap(p => p.best || [])).has(c) ? 'win' : ''))).join('') : '';
    const lbl = me && me.inHand && !me.folded && s.me ? s.me.label : (me && me.folded && inHand ? 'Folded' : '');
    const ml = $('#myLabel');
    ml.textContent = lbl ? (lbl === 'Folded' ? 'Folded' : '♠ ' + lbl) : '';
    ml.classList.toggle('strong', !!(lbl && lbl !== 'Folded' && !/High$|Use exactly/.test(lbl)));
    const A = $('#actions');
    if (!raiseOpen || !L) $('#raisePanel').classList.add('hidden'), A.classList.remove('hidden'), (raiseOpen = false);
    if (L) {
      const call = L.canCheck ? '<button class="btn call" data-a="check">Check</button>' : '<button class="btn call" data-a="call">' + (L.toCall >= me.stack ? 'All-in ' : 'Call ') + fmt(L.toCall) + '</button>';
      const raise = L.canRaise ? '<button class="btn raise" data-a="raise">' + (L.isBet ? 'Bet' : 'Raise') + '</button>' : '<button class="btn" disabled style="opacity:.3">Raise</button>';
      A.innerHTML = '<button class="btn fold" data-a="fold">Fold</button>' + call + raise;
      return;
    }
    if (!s.running && s.isHost) { A.innerHTML = '<button class="btn primary wide" data-h="start">▶ Start game (' + s.seats.filter(Boolean).length + ' seated)</button><button class="btn" data-h="addBot">+ Add bot</button><button class="btn" data-h="removeBot">− Bot</button><button class="btn" data-h="invite">Invite</button>'; return; }
    if (me && me.stack === 0 && !inHand) { A.innerHTML = '<button class="btn primary wide" data-h="rebuy">Get ' + fmt(s.cfg.startStack) + ' free chips</button>'; return; }
    if (me && me.sittingOut) { A.innerHTML = '<button class="btn primary wide" data-h="sitBack">I\'m back, deal me in</button>'; return; }
    let msg = 'Waiting for the host to start…';
    if (s.running) {
      if (h && !h.done && h.toAct >= 0) msg = h.toAct === s.mySeat ? '' : 'Waiting for ' + esc(s.seats[h.toAct] ? s.seats[h.toAct].name : '…') + '…';
      else if (s.seats.filter(p => p && p.stack > 0 && !p.sittingOut).length < 2) msg = 'Need 2+ players with chips. Host can add bots.';
      else msg = 'Next hand coming up…';
    }
    A.innerHTML = '<div class="wait">' + msg + '</div>';
  }

  // ---------- Actions ----------
  let raiseOpen = false, raiseTo = 0;
  function openRaise() {
    const L = S.me.legal, h = S.hand; raiseOpen = true;
    $('#actions').classList.add('hidden'); $('#raisePanel').classList.remove('hidden');
    const sl = $('#slider'); sl.min = L.minTo; sl.max = L.maxTo; sl.step = S.cfg.sb;
    const potTo = f => Math.max(L.minTo, Math.min(L.maxTo, Math.round(h.currentBet + f * (h.pot + L.toCall))));
    const q = [['½ Pot', potTo(0.5)], ['¾ Pot', potTo(0.75)], ['Pot', potTo(1)], ['All-in', L.maxTo]];
    if (L.isBet === false && h.street === 'preflop') q[0] = ['3x', Math.max(L.minTo, Math.min(L.maxTo, h.currentBet * 3))];
    $('#quick').innerHTML = q.map(([l, v]) => '<button class="btn" data-q="' + v + '">' + l + '</button>').join('');
    setRaise(L.minTo);
  }
  function setRaise(v) {
    const L = S.me.legal; v = Math.max(L.minTo, Math.min(L.maxTo, Math.round(v)));
    raiseTo = v; $('#slider').value = v;
    $('#raiseGo').textContent = (v === L.maxTo ? 'ALL-IN ' : (L.isBet ? 'Bet ' : 'Raise to ')) + fmt(v);
  }
  $('#slider').oninput = e => setRaise(+e.target.value);
  $('#quick').onclick = e => { const b = e.target.closest('[data-q]'); if (b) setRaise(+b.dataset.q); };
  $('#minus').onclick = () => setRaise(raiseTo - S.cfg.bb);
  $('#plus').onclick = () => setRaise(raiseTo + S.cfg.bb);
  $('#raiseCancel').onclick = () => { raiseOpen = false; render(S); };
  $('#raiseGo').onclick = () => { raiseOpen = false; act('raise', raiseTo); };
  function act(a, amount) { sock.emit('act', { action: a, amount }, r => { if (r && !r.ok) toast('<b>!</b> ' + esc(r.error)); }); $('#raisePanel').classList.add('hidden'); $('#actions').classList.remove('hidden'); }
  $('#actions').onclick = e => {
    const b = e.target.closest('[data-a]');
    if (b) { if (b.dataset.a === 'raise') openRaise(); else act(b.dataset.a); return; }
    const hb = e.target.closest('[data-h]');
    if (hb) { const k = hb.dataset.h; if (k === 'invite') share(); else sock.emit(k); }
  };

  // ---------- Host settings ----------
  const BLINDS = [[1, 2], [5, 10], [10, 20], [25, 50], [50, 100], [100, 200], [500, 1000], [1000, 2000], [5000, 10000]];
  const STACKS = [500, 1000, 2000, 5000, 10000, 25000, 100000, 1000000];
  $('#setBlinds').innerHTML = BLINDS.map(b => '<option value="' + b + '">' + fmt(b[0]) + ' / ' + fmt(b[1]) + '</option>').join('');
  $('#setStack').innerHTML = STACKS.map(v => '<option value="' + v + '">' + fmt(v) + '</option>').join('');
  $('#setEvery').innerHTML = [2, 3, 4, 5, 6, 8, 10, 15, 20].map(v => '<option>' + v + '</option>').join('');
  $('#setAnte').innerHTML = [1, 2, 3, 5, 10].map(v => '<option value="' + v + '">' + v + ' big blind' + (v > 1 ? 's' : '') + '</option>').join('');
  function syncSettings(s) {
    const c = s.cfg;
    $('#setBlinds').value = c.sb + ',' + c.bb; $('#setStack').value = c.startStack; $('#setBomb').value = c.bombMode;
    $('#setEvery').value = c.bombEvery; $('#setBombStyle').value = c.bombStyle || 'classic'; $('#setAnte').value = c.bombAnte; $('#setTimer').value = c.actionTime;
    $('#everyRow').classList.toggle('hidden', c.bombMode !== 'every');
  }
  ['#setBlinds', '#setStack', '#setBomb', '#setEvery', '#setAnte', '#setTimer', '#setBombStyle'].forEach(id => ($(id).onchange = () => {
    const [sb, bb] = $('#setBlinds').value.split(',').map(Number);
    sock.emit('settings', { sb, bb, startStack: +$('#setStack').value, bombMode: $('#setBomb').value, bombEvery: +$('#setEvery').value, bombStyle: $('#setBombStyle').value, bombAnte: +$('#setAnte').value, actionTime: +$('#setTimer').value });
  }));
  $('#startBtn').onclick = () => sock.emit('start');
  $('#addBot').onclick = () => sock.emit('addBot');
  $('#removeBot').onclick = () => sock.emit('removeBot');
  const armBomb = () => sock.emit('bombNext', null, r => { if (r && !r.ok && r.error) toast('<b>!</b> ' + esc(r.error)); });
  $('#bombNextBtn').onclick = () => { armBomb(); $('#menu').classList.add('hidden'); };
  $('#bombArm').onclick = armBomb;
  $('#bombVote').onclick = () => sock.emit('voteBomb');
  $('#rebuyMenu').onclick = () => sock.emit('rebuy');
  // Hand rankings panel: open by default on wide screens (desktop / Tesla), collapsed to a "Hands" pill on phones.
  {
    const hr = $('#handRank'), btn = $('#hrToggle'), mq = matchMedia('(min-width: 760px)');
    const setOpen = on => { hr.classList.toggle('open', on); btn.setAttribute('aria-expanded', on ? 'true' : 'false'); };
    setOpen(mq.matches);
    btn.onclick = () => { setOpen(!hr.classList.contains('open')); play('tap'); };
    mq.addEventListener('change', e => setOpen(e.matches));
  }
  $('#menuBtn').onclick = () => $('#menu').classList.remove('hidden');
  $('#soundBtn').onclick = () => setMute(!muted);
  $('#leaveBtn').onclick = () => { sock.emit('leave'); LS.set('room', null); S = null; document.title = BASE_TITLE; history.replaceState(null, '', location.pathname); $('#menu').classList.add('hidden'); $('#table').classList.add('hidden'); $('#home').classList.remove('hidden'); };
  function copyFallback(text) {
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      toast('<b>🔗</b> Invite link copied (' + S.code + ')');
    } catch (e) { toast('<b>Table code:</b> ' + S.code); }
  }
  function share() {
    if (!S) return;
    const url = location.origin + location.pathname + '?code=' + S.code;
    play('tap');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => toast('<b>🔗</b> Invite link copied (' + S.code + ')')).catch(() => copyFallback(url));
    } else copyFallback(url);
  }
  $('#shareBtn').onclick = share;
  $('#inviteTop').onclick = share;
  $('#roomCopyBtn').onclick = share;
  $('#shareStatsInviteBtn').onclick = share;

  // ---------- State + animations ----------
  function rectOf(el) { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function fly(from, to, amount, delay = 0) {
    if (!from || !to || !amount) return;
    const d = document.createElement('div');
    d.className = 'fly'; d.innerHTML = CHIPS.stackHTML(amount, { cols: 3, per: 5 });
    d.style.left = (from.x - 20) + 'px'; d.style.top = (from.y - 14) + 'px';
    document.body.appendChild(d);
    setTimeout(() => requestAnimationFrame(() => { d.style.transform = 'translate(' + (to.x - from.x) + 'px,' + (to.y - from.y) + 'px)'; }), delay + 20);
    setTimeout(() => { d.style.opacity = '0'; }, delay + 520);
    setTimeout(() => d.remove(), delay + 900);
  }
  // ---- Dealing: cards fly one at a time from the dealer, in real deal order, face down. Overlay only: never blocks taps. ----
  let deal = null; // { num, bomb, landed:Set, until, boardAt }
  const dealing = h => !!(deal && h && deal.num === h.num && Date.now() < deal.until);
  const unland = (h, seat, k) => (dealing(h) && !deal.landed.has(seat + ':' + k) ? 'unland ' : '');
  const FLY_MS = 340;
  function beginDeal(e, s) {
    const order = (e.order || []).filter(i => s.seats[i]), n = order.length * (e.rounds || 2);
    if (!n || !s.hand || s.hand.num !== e.hand) return null;
    const t0 = e.bomb ? 500 : 0, step = Math.min(120, ((e.rounds || 2) > 2 ? 1500 : 1200) / n), total = t0 + (n - 1) * step + FLY_MS, now = Date.now();
    deal = { num: e.hand, bomb: !!e.bomb, landed: new Set(), heard: new Set(), until: now + total + 300, boardAt: now + total - 60, order, n, t0, step };
    return deal;
  }
  // Card sounds: no shuffle. Exactly one short flick as each card lands, synced to the landing.
  // Big tables deal faster, so flicks get a little quieter and never start closer than 70ms apart.
  let lastFlick = 0;
  const boardHeard = new Set();
  function flick(vol) {
    const now = Date.now(); if (now - lastFlick < 70) return; lastFlick = now;
    play('flick', vol);
  }
  function launchDeal(d) {
    const flickVol = d.n > 12 ? 0.42 : d.n > 6 ? 0.5 : 0.58;
    for (let idx = 0; idx < d.n; idx++) {
      const seat = d.order[idx % d.order.length], k = Math.floor(idx / d.order.length);
      setTimeout(() => {
        if (deal !== d || !S) return;
        const key = seat + ':' + k;
        const tgt = () => seat === S.mySeat ? document.querySelectorAll('#myCards .card')[k] : (seatEl(seat) && seatEl(seat).querySelectorAll('.hole .card')[k]);
        const t = tgt(), from = rectOf(seatEl(S.button) && seatEl(S.button).querySelector('.ava')) || rectOf($('#felt')), to = rectOf(t) || rectOf(seatEl(seat) && seatEl(seat).querySelector('.ava'));
        const land = () => { d.landed.add(key); const q = tgt(); if (q) q.classList.remove('unland'); };
        if (!from || !to) return land();
        const tr = t ? t.getBoundingClientRect() : { width: 22, height: 31 }, w = Math.max(18, Math.min(48, tr.width || 22)), hh = w * 1.42;
        const wrap = document.createElement('div'); wrap.innerHTML = cardHTML('??', 'flycard'); const el = wrap.firstChild;
        el.style.width = w + 'px'; el.style.height = hh + 'px'; document.body.appendChild(el);
        const a = 'translate(' + (from.x - w / 2) + 'px,' + (from.y - hh / 2) + 'px)', b = 'translate(' + (to.x - w / 2) + 'px,' + (to.y - hh / 2) + 'px)';
        const rot = (Math.random() * 16 - 8).toFixed(1);
        const an = el.animate ? el.animate([{ transform: a + ' rotate(-25deg) scale(.7)', opacity: 1 }, { transform: b + ' rotate(' + rot + 'deg) scale(1)', opacity: 1 }], { duration: FLY_MS, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'forwards' }) : null;
        const done = () => { if (!d.heard.has(key)) { d.heard.add(key); flick(flickVol); } land(); el.remove(); };
        if (an) an.onfinish = done; else setTimeout(done, FLY_MS);
        setTimeout(() => { if (el.isConnected) done(); }, FLY_MS + 400);
      }, d.t0 + idx * d.step);
    }
  }
  function bombMoment(e) {
    play('boom', 1);
    const sp = $('#bombSplash');
    let sparks = ''; for (let k = 0; k < 14; k++) sparks += '<i style="--a:' + (k * 360 / 14 + Math.random() * 12).toFixed(0) + 'deg;--d:' + (110 + Math.random() * 90).toFixed(0) + 'px">' + (k % 3 ? '💥' : '🔥') + '</i>';
    sp.innerHTML = '<div class="ring"></div><div class="ring r2"></div>' + sparks + '<div class="boom-txt">💣 ' + styleName(S && S.hand && S.hand.style) + 'BOMB POT!</div><div class="ante-txt">Everyone antes ' + fmt(e.ante) + '</div>';
    sp.classList.remove('hidden');
    clearTimeout(sp._t); sp._t = setTimeout(() => sp.classList.add('hidden'), 1800);
    const fw = $('#feltWrap'); fw.classList.remove('quake'); void fw.offsetWidth; fw.classList.add('quake'); setTimeout(() => fw.classList.remove('quake'), 600);
    const pr = rectOf($('#potChips'));
    (e.seats || []).forEach((sd, i) => fly(rectOf(seatEl(sd) && seatEl(sd).querySelector('.ava')), pr, (e.paid || {})[sd] || e.ante, 200 + i * 60));
  }
  function onState(s) {
    const events = s.events || [];
    const before = {};
    if (S) S.seats.forEach((p, i) => { if (p && p.bet) before[i] = { r: rectOf(document.getElementById('bet-' + i)), amt: p.bet }; });
    const potR = rectOf($('#potChips'));
    const prevS = S; prev = S; S = s;
    const dealEv = events.find(e => e.type === 'deal'), dl = dealEv ? beginDeal(dealEv, s) : null;
    if ($('#creator').classList.contains('hidden')) render(s);
    if (dl) launchDeal(dl);
    let runout = 0;
    for (const e of events) {
      if (e.type === 'deal') { /* handled above: dealing animation + sounds */ }
      else if (e.type === 'bombArm') { play('tap', 0.6); toast(e.on ? '💣 <b>Bomb pot armed</b> by ' + esc(e.by) + ': next hand!' : '💣 Bomb pot <b>canceled</b> by ' + esc(e.by)); }
      else if (e.type === 'bomb') { bombMoment(e); toast('💣 <b>Bomb pot!</b> Everyone antes ' + fmt(e.ante)); }
      else if (e.type === 'act') {
        play({ fold: 'fold', check: 'check', allin: 'allin' }[e.action] || 'bet');
        if (['call', 'bet', 'raise', 'allin'].includes(e.action)) { const b = document.getElementById('bet-' + e.seat); fly(rectOf(seatEl(e.seat) && seatEl(e.seat).querySelector('.ava')), rectOf(b), (s.seats[e.seat] || {}).bet || e.amount); }
      } else if (e.type === 'collect') { for (const k of e.seats) if (before[k]) fly(before[k].r, potR || rectOf($('#potChips')), before[k].amt); play('bet', 0.5); }
      else if (e.type === 'street') { if (e.runout) runout++; } // board flicks are played by render(), once per card
      else if (e.type === 'result') {
        const pr = rectOf($('#potChips')) || potR;
        setTimeout(() => {
          const totals = {};
          e.result.pots.forEach(p => {
            p.winners.forEach(w => {
              fly(pr, rectOf(seatEl(w) && seatEl(w).querySelector('.ava')), p.pays[w]);
              if (!p.returned) totals[w] = (totals[w] || 0) + (p.pays[w] || 0);
            });
          });
          Object.entries(totals).forEach(([w, amt]) => {
            const pos = rectOf(seatEl(Number(w)) && seatEl(Number(w)).querySelector('.ava'));
            if (!pos || !amt) return;
            const b = document.createElement('div'); b.className = 'pot-win-pop'; b.textContent = '+' + fmt(amt);
            b.style.left = pos.x + 'px'; b.style.top = (pos.y - 10) + 'px';
            document.body.appendChild(b); setTimeout(() => b.remove(), 1850);
          });
          play('win');
        }, 500 + runout * 700);
      } else if (e.type === 'rebuy') { if (e.seat === s.mySeat) toast('Free chips added. Good luck!'); play('bet'); }
    }
    if (s.hand && !s.hand.done && s.hand.toAct === s.mySeat && !(prevS && prevS.hand && prevS.hand.toAct === s.mySeat && prevS.hand.num === s.hand.num && prevS.hand.street === s.hand.street)) { play('tap', 0.6); if (navigator.vibrate) navigator.vibrate(60); }
    turnClock(s);
  }
  // Turn timer ring
  let clockT = null;
  function turnClock(s) {
    clearInterval(clockT);
    const h = s.hand; if (!h || h.done || h.toAct < 0 || !s.turnMs) return;
    const end = Date.now() + s.turnLeft, total = s.turnMs;
    const tick = () => { const el = seatEl(h.toAct); if (!el) return; el.style.setProperty('--p', Math.max(0, (end - Date.now()) / total * 100).toFixed(1)); };
    tick(); clockT = setInterval(tick, 250);
  }

  // ---------- Chat + emotes ----------
  const EMO = { thumbs: ['👍', 'e-pop'], laugh: ['😂', 'e-shake'], cry: ['😭', 'e-pop', '💧'], angry: ['😡', 'e-shake'], shocked: ['😱', 'e-spin'], fire: ['🔥', 'e-flicker'], money: ['🤑', 'e-pop', '💵'], gg: ['GG', 'e-spin e-gg'], cool: ['😎', 'e-spin'], think: ['🤔', 'e-pop'], clap: ['👏', 'e-shake'], pibble: ['🐶', 'e-pop', '🫧'] };
  $('#emoteGrid').innerHTML = Object.entries(EMO).map(([k, v]) => '<button data-e="' + k + '" class="' + (k === 'gg' ? 'gg' : '') + '" title="' + k + '">' + v[0] + '</button>').join('');
  $('#emoteFab').onclick = () => $('#emoteGrid').classList.toggle('hidden');
  $('#emoteGrid').onclick = e => { const b = e.target.closest('[data-e]'); if (b) { sock.emit('emote', b.dataset.e); $('#emoteGrid').classList.add('hidden'); } };
  // Emotes live in their own overlay layer (#emoteLayer), outside the seats that re-render every action.
  // Per player: queued one after another, each plays for a fixed EMOTE_MS no matter what the table does.
  const EMOTE_MS = 2500, emoQ = {};
  function onEmote({ seat, id }) {
    if (!EMO[id]) return;
    const q = emoQ[seat] || (emoQ[seat] = { list: [], busy: false });
    if (q.list.length < 6) q.list.push(id);
    nextEmote(seat);
  }
  function nextEmote(seat) {
    const q = emoQ[seat]; if (!q || q.busy || !q.list.length) return;
    q.busy = true;
    const id = q.list.shift(), v = EMO[id], pos = slot(seat, S ? S.mySeat : 0);
    playFile('audio/emotes/' + id + '.mp3', 0.75); // once per emote, when it actually starts (queued ones wait their turn)
    const w = document.createElement('div'); w.className = 'emo-w'; w.dataset.seat = seat; w.style.left = pos.x + '%'; w.style.top = pos.y + '%';
    const d = document.createElement('div'); d.className = 'emote ' + v[1]; d.textContent = v[0]; w.appendChild(d);
    if (v[2]) for (let k = 0; k < 6; k++) { const r = document.createElement('span'); r.className = 'rain'; r.textContent = v[2]; r.style.left = (k * 14 - 30) + 'px'; r.style.top = '-30px'; r.style.animationDelay = (k * 0.12) + 's'; w.appendChild(r); }
    $('#emoteLayer').appendChild(w);
    setTimeout(() => { w.remove(); q.busy = false; nextEmote(seat); }, EMOTE_MS);
  }
  let unread = 0;
  function addChatLine(l) {
    const d = document.createElement('div'); d.innerHTML = '<b>' + esc(l.name) + ':</b> ' + esc(l.text);
    const log = $('#chatLog'); log.appendChild(d); log.scrollTop = log.scrollHeight;
  }
  function onChat(l) {
    addChatLine(l);
    if ($('#chat').classList.contains('hidden')) { unread++; $('#unread').textContent = unread; $('#unread').classList.remove('hidden'); toast('<b>' + esc(l.name) + ':</b> ' + esc(l.text)); }
  }
  function toast(h) { const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = h; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 4600); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); }
  $('#chatFab').onclick = () => { $('#chat').classList.toggle('hidden'); unread = 0; $('#unread').classList.add('hidden'); if (!$('#chat').classList.contains('hidden')) $('#chatInput').focus(); };
  $('#chatClose').onclick = () => $('#chat').classList.add('hidden');
  $('#chatForm').onsubmit = e => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) sock.emit('chat', v); $('#chatInput').value = ''; };

  // ---------- How to Play tabs & Escape key ----------
  document.querySelectorAll('[data-htab]').forEach(btn => {
    btn.onclick = () => {
      play('tap');
      const tab = btn.dataset.htab;
      document.querySelectorAll('[data-htab]').forEach(b => { b.classList.toggle('on', b.dataset.htab === tab); b.setAttribute('aria-selected', b.dataset.htab === tab ? 'true' : 'false'); });
      $('#howtoRules').classList.toggle('hidden', tab !== 'rules');
      $('#howtoRanks').classList.toggle('hidden', tab !== 'ranks');
    };
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.modal:not(.hidden)').forEach(m => m.classList.add('hidden'));
  });

  // ---------- Session Scorecard, Superlatives & Winner Card PNG ----------
  function computeSuperlatives(s) {
    const seated = s.seats.map((p, i) => p ? Object.assign({ seat: i }, p) : null).filter(Boolean);
    const ranked = seated.slice().sort((a, b) => b.stack - a.stack || (b.stats ? b.stats.won : 0) - (a.stats ? a.stats.won : 0));
    const awards = [];
    if (ranked.length) {
      const shark = seated.slice().sort((a, b) => ((b.stats && b.stats.netProfit) || 0) - ((a.stats && a.stats.netProfit) || 0) || b.stack - a.stack)[0];
      const np = shark.stats ? shark.stats.netProfit : 0;
      awards.push({ icon: '🦈', title: 'Shark of the Table', who: shark.name, val: (np >= 0 ? '+' : '') + fmt(np) + ' net · ' + fmt(shark.stack) + ' chips' });
    }
    const sess = s.session || {};
    if (sess.biggestPot && sess.biggestPot.amount > 0) {
      awards.push({ icon: '💰', title: 'Biggest Pot', who: sess.biggestPot.winner, val: fmt(sess.biggestPot.amount) + ' chips (Hand #' + sess.biggestPot.handNum + ')' });
    } else {
      awards.push({ icon: '💰', title: 'Biggest Pot', who: '—', val: 'Play a hand to claim' });
    }
    const allInLeader = seated.slice().sort((a, b) => ((b.stats && b.stats.allIns) || 0) - ((a.stats && a.stats.allIns) || 0))[0];
    if (allInLeader && allInLeader.stats && allInLeader.stats.allIns > 0) {
      awards.push({ icon: '🔥', title: 'Most All-Ins', who: allInLeader.name, val: allInLeader.stats.allIns + ' shove' + (allInLeader.stats.allIns === 1 ? '' : 's') });
    } else {
      awards.push({ icon: '🔥', title: 'Most All-Ins', who: '—', val: 'No all-ins yet' });
    }
    const riverLeader = seated.slice().sort((a, b) => ((b.stats && b.stats.riverWins) || 0) - ((a.stats && a.stats.riverWins) || 0))[0];
    if (riverLeader && riverLeader.stats && riverLeader.stats.riverWins > 0) {
      awards.push({ icon: '🌊', title: 'River Rat', who: riverLeader.name, val: riverLeader.stats.riverWins + ' river showdown win' + (riverLeader.stats.riverWins === 1 ? '' : 's') });
    } else if (sess.bestHand && sess.bestHand.label) {
      awards.push({ icon: '🏆', title: 'Best Hand', who: sess.bestHand.winner, val: sess.bestHand.label });
    } else {
      awards.push({ icon: '🌊', title: 'River Rat', who: '—', val: 'Win a river showdown' });
    }
    return { ranked, awards, handsPlayed: sess.handsPlayed || 0 };
  }

  function openStats() {
    if (!S) return;
    play('tap');
    const { ranked, awards, handsPlayed } = computeSuperlatives(S);
    $('#statsMeta').textContent = 'Table ' + S.code + ' · Blinds ' + fmt(S.cfg.sb) + '/' + fmt(S.cfg.bb) + ' · ' + handsPlayed + ' hand' + (handsPlayed === 1 ? '' : 's') + ' played';
    $('#supGrid').innerHTML = awards.map(a => '<div class="sup-card"><span class="sup-title">' + a.icon + ' ' + esc(a.title) + '</span><span class="sup-who">' + esc(a.who) + '</span><span class="sup-val">' + esc(a.val) + '</span></div>').join('');
    $('#standingsList').innerHTML = ranked.map((p, idx) => {
      const st = p.stats || { handsWon: 0, netProfit: 0 };
      const net = st.netProfit || 0;
      return '<div class="st-row' + (idx === 0 ? ' top1' : '') + '"><span class="st-rank">' + (idx === 0 ? '👑' : '#' + (idx + 1)) + '</span>' +
        '<div class="st-name">' + esc(p.name) + (p.bot ? ' 🤖' : '') + '<small>' + (st.handsWon || 0) + ' hand' + ((st.handsWon || 0) === 1 ? '' : 's') + ' won' + (st.bestHandLabel ? ' · Best: ' + esc(st.bestHandLabel) : '') + '</small></div>' +
        '<div class="st-stack">' + fmt(p.stack) + '<span class="st-net ' + (net >= 0 ? 'pos' : 'neg') + '">' + (net >= 0 ? '+' : '') + fmt(net) + '</span></div></div>';
    }).join('');
    $('#newSessionBtn').classList.toggle('hidden', !S.isHost);
    $('#menu').classList.add('hidden');
    $('#statsModal').classList.remove('hidden');
  }

  function downloadScorecardPNG() {
    if (!S) return;
    play('tap');
    const { ranked, awards, handsPlayed } = computeSuperlatives(S);
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 630;
    const g = cv.getContext('2d');
    const bg = g.createRadialGradient(380, 220, 40, 600, 315, 760);
    bg.addColorStop(0, '#145c38'); bg.addColorStop(0.6, '#0a3320'); bg.addColorStop(1, '#04120b');
    g.fillStyle = bg; g.fillRect(0, 0, 1200, 630);
    g.strokeStyle = 'rgba(244,196,48,0.55)'; g.lineWidth = 3;
    g.strokeRect(24, 24, 1152, 582);
    g.fillStyle = '#f4c430'; g.font = '800 20px system-ui, sans-serif';
    g.fillText("♠ ROCH GAMES · SESSION SCORECARD", 56, 72);
    g.fillStyle = '#ffffff'; g.font = '900 54px system-ui, sans-serif';
    g.fillText("ROCH 'EM", 56, 134);
    g.fillStyle = '#cde4d6'; g.font = '600 22px system-ui, sans-serif';
    g.fillText('Table ' + S.code + '  ·  Blinds ' + fmt(S.cfg.sb) + '/' + fmt(S.cfg.bb) + '  ·  ' + handsPlayed + ' Hands Played', 56, 172);
    // Standings (left)
    g.fillStyle = '#f4c430'; g.font = '800 18px system-ui, sans-serif';
    g.fillText('CHIP LEADERS', 56, 224);
    ranked.slice(0, 6).forEach((p, idx) => {
      const y = 246 + idx * 52;
      g.fillStyle = idx === 0 ? 'rgba(244,196,48,0.18)' : 'rgba(0,0,0,0.34)';
      g.fillRect(56, y, 560, 44);
      g.fillStyle = '#f4c430'; g.font = '800 20px system-ui, sans-serif';
      g.fillText(idx === 0 ? '#1' : '#' + (idx + 1), 72, y + 29);
      g.fillStyle = '#ffffff'; g.font = '700 21px system-ui, sans-serif';
      g.fillText((p.name + (p.bot ? ' (Bot)' : '')).slice(0, 22), 120, y + 29);
      g.fillStyle = '#f4c430'; g.textAlign = 'right'; g.font = '800 21px system-ui, sans-serif';
      g.fillText(fmt(p.stack) + ' chips', 600, y + 29);
      g.textAlign = 'left';
    });
    // Superlatives (right)
    g.fillStyle = '#f4c430'; g.font = '800 18px system-ui, sans-serif';
    g.fillText('TABLE AWARDS', 656, 224);
    awards.slice(0, 4).forEach((a, idx) => {
      const y = 246 + idx * 78;
      g.fillStyle = 'rgba(0,0,0,0.36)'; g.fillRect(656, y, 488, 66);
      g.strokeStyle = 'rgba(244,196,48,0.35)'; g.lineWidth = 1.5; g.strokeRect(656, y, 488, 66);
      g.fillStyle = '#f4c430'; g.font = '800 14px system-ui, sans-serif';
      g.fillText(a.title.toUpperCase(), 674, y + 22);
      g.fillStyle = '#ffffff'; g.font = '800 22px system-ui, sans-serif';
      g.fillText(String(a.who).slice(0, 24), 674, y + 48);
      g.fillStyle = '#cde4d6'; g.textAlign = 'right'; g.font = '600 15px system-ui, sans-serif';
      g.fillText(String(a.val).slice(0, 26), 1128, y + 46);
      g.textAlign = 'left';
    });
    // Footer
    g.fillStyle = '#f4c430'; g.font = '800 20px system-ui, sans-serif';
    g.fillText("Roch 'Em · rochgames.com", 56, 586);
    g.fillStyle = '#a8c7b8'; g.textAlign = 'right'; g.font = '600 18px system-ui, sans-serif';
    g.fillText("Free No-Limit Texas Hold'em + Bomb Pots", 1144, 586);
    const a = document.createElement('a');
    a.download = 'roch-em-scorecard-' + S.code + '.png';
    a.href = cv.toDataURL('image/png');
    a.click();
    toast('<b>📸</b> Winner Scorecard PNG saved!');
  }

  $('#statsBtn').onclick = openStats;
  $('#statsMenuBtn').onclick = openStats;
  $('#saveScorecardBtn').onclick = downloadScorecardPNG;
  const triggerNewSession = () => {
    if (!S || !S.isHost) return;
    play('tap');
    sock.emit('newSession', null, r => {
      if (r && r.ok) { $('#statsModal').classList.add('hidden'); $('#menu').classList.add('hidden'); toast('<b>🔄</b> New session started — stacks reset!'); }
    });
  };
  $('#newSessionBtn').onclick = triggerNewSession;
  $('#newSessionMenuBtn').onclick = triggerNewSession;

  window.__rp = { get state() { return S; }, onEmote, openRaise, act, openStats, computeSuperlatives };
})();
