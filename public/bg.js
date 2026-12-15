// Table backgrounds: lightweight SVG/CSS only. Each is chosen per player and saved on the device.
(function (root) {
  'use strict';
  const uri = svg => 'url("data:image/svg+xml,' + encodeURIComponent(svg.replace(/\s+/g, ' ').trim()) + '")';
  const grad = (a, b, c) => 'radial-gradient(ellipse at 50% 35%,' + a + ' 0%,' + b + ' 60%,' + c + ' 100%)';

  // ---- colors ----
  const COLORS = {
    velvet: ['Velvet', ['#5a1a33', '#2a0d1c', '#12050c']],
    midnight: ['Midnight', ['#233a6e', '#101c3a', '#070c1c']],
    forest: ['Forest', ['#1f5a3a', '#0f3322', '#06160e']],
    royal: ['Royal', ['#512a86', '#2a1448', '#120720']],
    sunset: ['Sunset', ['#d9552f', '#7b1f55', '#1c0f3d']],
    ocean: ['Ocean', ['#17808f', '#0b3f5a', '#061a2a']],
    mahogany: ['Mahogany', ['#7a3b1c', '#3d1a0a', '#190a04']],
    rose: ['Rose', ['#b5476d', '#6a1f3c', '#2a0b18']],
    aurora: ['Aurora', ['#1c9c7a', '#1c4f7d', '#0a1631']],
    cherry: ['Cherry', ['#a8202c', '#591018', '#220609']],
    slate: ['Slate', ['#4a5565', '#262d38', '#0f1319']],
    charcoal: ['Charcoal', ['#2b2f36', '#14171b', '#06070a']],
  };

  // ---- themed patterns ----
  const slot = (x, y, r) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')">' +
    '<rect x="-26" y="-34" width="52" height="64" rx="7" fill="#b3202e" stroke="#ffd36a" stroke-width="3"/>' +
    '<rect x="-20" y="-26" width="40" height="22" rx="3" fill="#fdf3d2"/>' +
    '<text x="-13" y="-10" font-size="15" font-weight="900" fill="#d41f2c" font-family="Georgia,serif" text-anchor="middle">7</text>' +
    '<text x="0" y="-10" font-size="15" font-weight="900" fill="#1b1b1b" font-family="Georgia,serif" text-anchor="middle">7</text>' +
    '<text x="13" y="-10" font-size="15" font-weight="900" fill="#d41f2c" font-family="Georgia,serif" text-anchor="middle">7</text>' +
    '<rect x="-20" y="2" width="40" height="8" rx="3" fill="#ffd36a"/><circle cx="-10" cy="19" r="4" fill="#ffd36a"/><circle cx="2" cy="19" r="4" fill="#ffd36a"/>' +
    '<rect x="26" y="-22" width="5" height="26" rx="2" fill="#ddd"/><circle cx="28.5" cy="-25" r="6" fill="#ff4b4b"/></g>';
  const roulette = (x, y, r) => {
    let w = '';
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 2 * Math.PI, a1 = (i + 1) / n * 2 * Math.PI, R = 34, r0 = 15;
      const p = (rr, a) => (rr * Math.cos(a)).toFixed(1) + ',' + (rr * Math.sin(a)).toFixed(1);
      w += '<path d="M' + p(r0, a0) + ' L' + p(R, a0) + ' A' + R + ',' + R + ' 0 0 1 ' + p(R, a1) + ' L' + p(r0, a1) + ' A' + r0 + ',' + r0 + ' 0 0 0 ' + p(r0, a0) + 'Z" fill="' + (i % 2 ? '#141414' : '#c4202e') + '"/>';
    }
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')"><circle r="40" fill="#5a3a1a" stroke="#ffd36a" stroke-width="3"/>' + w +
      '<circle r="14" fill="#ffd36a"/><circle r="5" fill="#8a5a1a"/><circle cx="26" cy="-4" r="3" fill="#fff"/></g>';
  };
  const casino = uri('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">' +
    '<rect width="300" height="300" fill="#0c3a26"/>' + slot(70, 78, -6) + roulette(220, 76, 14) + roulette(70, 230, -20) + slot(222, 226, 8) +
    '<g fill="#ffd36a" opacity=".7"><circle cx="150" cy="150" r="4"/><circle cx="0" cy="0" r="4"/><circle cx="300" cy="0" r="4"/><circle cx="0" cy="300" r="4"/><circle cx="300" cy="300" r="4"/><circle cx="150" cy="10" r="3"/><circle cx="150" cy="290" r="3"/><circle cx="10" cy="150" r="3"/><circle cx="290" cy="150" r="3"/></g></svg>');

  const suit = (ch, x, y, col, rot) => '<text x="' + x + '" y="' + y + '" font-size="56" fill="' + col + '" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" transform="rotate(' + rot + ' ' + x + ' ' + y + ')">' + ch + '</text>';
  const suits = uri('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#0f2a44"/>' +
    suit('♠', 50, 70, '#c9d6e8', -8) + suit('♥', 150, 70, '#e5485a', 8) + suit('♦', 50, 170, '#e5485a', 8) + suit('♣', 150, 170, '#c9d6e8', -8) +
    '<g fill="#ffffff" opacity=".18"><text x="100" y="108" font-size="26" text-anchor="middle" font-family="Arial,sans-serif">♠</text><text x="0" y="28" font-size="26" text-anchor="middle" font-family="Arial,sans-serif">♥</text><text x="200" y="28" font-size="26" text-anchor="middle" font-family="Arial,sans-serif">♥</text><text x="0" y="208" font-size="26" text-anchor="middle" font-family="Arial,sans-serif">♥</text><text x="200" y="208" font-size="26" text-anchor="middle" font-family="Arial,sans-serif">♥</text></g></svg>');

  const eighties = uri('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" fill="#1b0b3b"/>' +
    '<polyline points="14,40 34,18 54,40 74,18 94,40" fill="none" stroke="#19e3d0" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<polygon points="160,24 206,24 183,64" fill="#ff3ea5"/>' +
    '<circle cx="48" cy="132" r="24" fill="none" stroke="#ffe44d" stroke-width="7"/>' +
    '<rect x="132" y="104" width="50" height="50" fill="none" stroke="#19e3d0" stroke-width="6" transform="rotate(18 157 129)"/>' +
    '<g fill="#ff3ea5"><circle cx="104" cy="96" r="4"/><circle cx="116" cy="96" r="4"/><circle cx="128" cy="96" r="4"/><circle cx="104" cy="108" r="4"/><circle cx="116" cy="108" r="4"/><circle cx="128" cy="108" r="4"/></g>' +
    '<path d="M18 200 q14 -22 28 0 t28 0 t28 0" fill="none" stroke="#ff3ea5" stroke-width="6" stroke-linecap="round"/>' +
    '<polygon points="170,190 196,230 144,230" fill="none" stroke="#ffe44d" stroke-width="6" stroke-linejoin="round"/>' +
    '<g stroke="#8a5cff" stroke-width="3" stroke-linecap="round"><path d="M210 88 l14 0 M217 81 l0 14"/><path d="M92 176 l14 0 M99 169 l0 14"/><path d="M6 100 l14 0 M13 93 l0 14"/></g></svg>');

  // Ben Franklin: stylized cartoon medallions + play-money bills. Tilted, teal-tinted, marked PLAY MONEY: not a bill reproduction.
  const ben = (x, y, s, r) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(' + s + ')">' +
    '<ellipse rx="44" ry="54" fill="#0e4f4a" stroke="#e8d79a" stroke-width="4"/><ellipse rx="37" ry="47" fill="#bfe3d2"/>' +
    '<path d="M-26 6 C-34 24 -30 40 -20 46 L-22 20Z M26 6 C34 24 30 40 20 46 L22 20Z" fill="#f4f1e6" stroke="#6b7f7a" stroke-width="1.5"/>' +
    '<path d="M-24 -4 C-26 -30 -12 -40 0 -40 C12 -40 26 -30 24 -4 C22 18 12 28 0 28 C-12 28 -22 18 -24 -4Z" fill="#f6dcc0" stroke="#4d6a64" stroke-width="2"/>' +
    '<path d="M-26 -6 C-30 -30 -10 -46 0 -44 C10 -46 30 -30 26 -6 C22 -26 10 -34 0 -34 C-10 -34 -22 -26 -26 -6Z" fill="#f4f1e6" stroke="#6b7f7a" stroke-width="1.5"/>' +
    '<circle cx="-9" cy="-4" r="7" fill="#fff" fill-opacity=".6" stroke="#333" stroke-width="2"/><circle cx="9" cy="-4" r="7" fill="#fff" fill-opacity=".6" stroke="#333" stroke-width="2"/><path d="M-2 -4h4" stroke="#333" stroke-width="2"/>' +
    '<circle cx="-9" cy="-4" r="2" fill="#222"/><circle cx="9" cy="-4" r="2" fill="#222"/><path d="M-8 14 Q0 20 8 14" fill="none" stroke="#a3524a" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M-18 40 L0 52 L18 40 L24 54 L-24 54Z" fill="#f4f1e6" stroke="#6b7f7a" stroke-width="1.5"/></g>';
  const bill = (x, y, r) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')"><rect x="-44" y="-22" width="88" height="44" rx="6" fill="#2f8a6a" stroke="#d7f0d0" stroke-width="3"/>' +
    '<rect x="-38" y="-16" width="76" height="32" rx="3" fill="none" stroke="#d7f0d0" stroke-width="1.5" stroke-dasharray="4 3"/>' +
    '<circle cx="0" cy="0" r="12" fill="#d7f0d0" fill-opacity=".85"/><text x="0" y="6" font-size="16" font-weight="900" text-anchor="middle" fill="#1d5a45" font-family="Georgia,serif">$</text>' +
    '<text x="-27" y="4" font-size="9" font-weight="900" text-anchor="middle" fill="#d7f0d0" font-family="Arial,sans-serif">PLAY</text><text x="27" y="4" font-size="9" font-weight="900" text-anchor="middle" fill="#d7f0d0" font-family="Arial,sans-serif">PLAY</text></g>';
  const franklin = uri('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">' +
    '<defs><pattern id="p" width="260" height="260" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">' +
    '<rect width="260" height="260" fill="#0b3a36"/>' + ben(66, 70, .8, 0) + bill(190, 62, 10) + bill(60, 190, -8) + ben(196, 190, .55, 0) +
    '<text x="130" y="146" font-size="22" fill="#d7f0d0" fill-opacity=".5" text-anchor="middle" font-family="Georgia,serif" font-weight="900">$ $ $</text></pattern></defs>' +
    '<rect width="1200" height="800" fill="url(#p)"/></svg>');

  const THEMES = {
    casino: ['Casino', { base: '#0c3a26', img: casino, size: '300px 300px' }],
    suits: ['Suits', { base: '#0f2a44', img: suits, size: '200px 200px' }],
    eighties: ['80s Neon', { base: '#1b0b3b', img: eighties, size: '240px 240px' }],
    franklin: ['Franklins', { base: '#0b3a36', img: franklin, size: 'cover' }],
  };

  function colorFromHex(hex) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const m = (k) => '#' + [r, g, b].map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('');
    return [m(0.9), m(0.45), m(0.18)];
  }
  // Returns {base, img, size, theme}. Themed patterns get dimmed more than colors (see CSS --bg-dim).
  function resolve(key, custom) {
    if (key === 'custom') { const c = colorFromHex(/^#[0-9a-f]{6}$/i.test(custom) ? custom : '#2b59c3'); return { base: c[2], img: grad(c[0], c[1], c[2]), size: 'auto', dim: 0.05, theme: false }; }
    if (THEMES[key]) { const t = THEMES[key][1]; return { base: t.base, img: t.img, size: t.size, dim: key === 'franklin' ? 0.42 : 0.38, theme: true }; }
    const c = (COLORS[key] || COLORS.velvet)[1];
    return { base: c[2], img: grad(c[0], c[1], c[2]), size: 'auto', dim: 0.05, theme: false };
  }
  root.BG = { COLORS, THEMES, resolve, DEFAULT: 'velvet' };
})(window);
