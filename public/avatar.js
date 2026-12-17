// Vector avatars for seats and the character maker. AV.svg(avatar, size) returns an SVG string.
(function () {
  const OPTS = {
    body: [['m', 'Male'], ['f', 'Female']],
    hair: [['short', 'Short'], ['buzz', 'Buzz'], ['curly', 'Curly'], ['long', 'Long'], ['bun', 'Bun'], ['pony', 'Ponytail'], ['none', 'Bald']],
    hat: [['none', 'None'], ['cap', 'Cap'], ['cowboy', 'Cowboy'], ['fedora', 'Fedora'], ['beanie', 'Beanie'], ['top', 'Top Hat'], ['visor', 'Dealer Visor'], ['crown', 'Crown']],
    shirt: [['tee', 'T-Shirt'], ['hoodie', 'Hoodie'], ['polo', 'Polo'], ['suit', 'Suit'], ['tux', 'Tuxedo'], ['vest', 'Dealer Vest'], ['hawaii', 'Hawaiian']],
    face: [['smile', 'Smile'], ['grin', 'Big Grin'], ['smirk', 'Smirk'], ['poker', 'Poker Face'], ['wink', 'Wink'], ['shock', 'Shocked']],
    glasses: [['none', 'None'], ['round', 'Round'], ['square', 'Square'], ['shades', 'Shades'], ['aviator', 'Aviators'], ['star', 'Star Party'], ['pixel', 'Deal With It']],
  };
  const SKIN = ['#fbe0c8', '#f1c7a5', '#e0ac85', '#c68e64', '#a86b45', '#8a5535', '#6e4329', '#4a2c1b'];
  const COLORS = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2b59c3', '#7d3c98', '#e84393', '#17202a', '#ecf0f1', '#7f8c8d', '#6d4c41'];
  const HAIR = ['#111111', '#2c1b10', '#6b3e1f', '#a0522d', '#d4a54a', '#f3e2a9', '#b0b0b0', '#c0392b', '#2b59c3', '#e84393'];
  const DEF = { body: 'm', skin: '#e0ac85', hair: 'short', hairColor: '#2c1b10', hat: 'none', hatColor: '#17202a', shirt: 'suit', shirtColor: '#2b59c3', face: 'smile', glasses: 'none' };

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.max(0, Math.min(255, Math.round(c + amt * 255)));
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
  }

  function body(a) {
    const c = a.shirtColor, d = shade(c, -0.15), sk = a.skin;
    const shoulders = a.body === 'f' ? 'M16 100 C18 80 30 73 50 73 C70 73 82 80 84 100 Z' : 'M10 100 C12 78 28 71 50 71 C72 71 88 78 90 100 Z';
    let s = '<path d="' + shoulders + '" fill="' + c + '"/>';
    s += '<path d="M43 64 h14 v11 c-4 4 -10 4 -14 0z" fill="' + shade(sk, -0.08) + '"/>';
    switch (a.shirt) {
      case 'tee': s += '<path d="M40 72 Q50 80 60 72" fill="none" stroke="' + d + '" stroke-width="3"/>'; break;
      case 'hoodie': s += '<path d="M30 76 Q50 90 70 76 L66 72 Q50 82 34 72Z" fill="' + d + '"/><path d="M46 82 v12 M54 82 v12" stroke="#fff" stroke-width="1.5"/>'; break;
      case 'polo': s += '<path d="M40 72 L50 82 L60 72 L56 70 L50 76 L44 70Z" fill="#fff"/><circle cx="50" cy="86" r="1.3" fill="' + d + '"/><circle cx="50" cy="92" r="1.3" fill="' + d + '"/>'; break;
      case 'suit': s += '<path d="M42 72 L50 100 L58 72 Z" fill="#fff"/><path d="M48.5 76 L51.5 76 L53 92 L50 96 L47 92Z" fill="#b71c1c"/><path d="M42 72 L36 86 L46 84 L50 100 Z M58 72 L64 86 L54 84 L50 100Z" fill="' + d + '"/>'; break;
      case 'tux': s = s.replace('fill="' + c + '"', 'fill="#1b1b1f"') + '<path d="M42 72 L50 100 L58 72 Z" fill="#fff"/><path d="M44 76 l6 3 l6 -3 v6 l-6 -3 l-6 3z" fill="' + c + '"/><path d="M42 72 L36 86 L46 84 L50 100 Z M58 72 L64 86 L54 84 L50 100Z" fill="#000"/>'; break;
      case 'vest': s = s.replace('fill="' + c + '"', 'fill="#fff"') + '<path d="M30 78 L44 74 L50 100 L24 100Z M70 78 L56 74 L50 100 L76 100Z" fill="' + c + '"/><path d="M45 74 l5 3 l5 -3 v5 l-5 -3 l-5 3z" fill="#111"/>'; break;
      case 'hawaii': s += '<path d="M40 72 L50 82 L60 72" fill="none" stroke="#fff" stroke-width="2"/>' + [[28, 86], [40, 94], [62, 88], [72, 96], [52, 92]].map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="#fff8" /><circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.2" fill="#f1c40f"/>').join(''); break;
    }
    return s;
  }

  function hairBack(a) {
    const h = a.hairColor;
    if (a.hair === 'long') return '<path d="M26 40 C24 70 30 78 38 76 L62 76 C70 78 76 70 74 40 Z" fill="' + h + '"/>';
    if (a.hair === 'pony') return '<path d="M70 34 C84 40 82 64 74 70 C78 58 76 46 68 40Z" fill="' + h + '"/>';
    return '';
  }
  function hairFront(a) {
    const h = a.hairColor;
    switch (a.hair) {
      case 'short': return '<path d="M30 40 C30 22 44 17 52 18 C64 18 71 26 70 40 C66 30 58 28 50 29 C42 29 34 31 30 40Z" fill="' + h + '"/>';
      case 'buzz': return '<path d="M31 38 C32 24 42 20 50 20 C60 20 68 25 69 38 C62 30 38 30 31 38Z" fill="' + h + '" opacity=".85"/>';
      case 'curly': return '<g fill="' + h + '">' + [[32, 34], [37, 25], [45, 20], [54, 20], [62, 24], [68, 33], [41, 29], [57, 28], [50, 26]].map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7"/>').join('') + '</g>';
      case 'long': return '<path d="M28 44 C27 22 42 16 50 17 C60 17 73 23 72 44 C68 32 60 27 47 30 C38 32 31 38 28 44Z" fill="' + h + '"/>';
      case 'bun': return (a.hat && a.hat !== 'none' ? '' : '<circle cx="50" cy="14" r="8" fill="' + h + '"/>') + '<path d="M30 40 C30 22 44 18 50 18 C58 18 70 22 70 40 C64 30 36 30 30 40Z" fill="' + h + '"/>';
      case 'pony': return '<path d="M30 40 C30 22 44 18 50 18 C58 18 70 22 70 40 C64 30 36 30 30 40Z" fill="' + h + '"/>';
      default: return '';
    }
  }

  function face(a) {
    const sk = a.skin, ink = '#2a1a12', f = a.body === 'f';
    let s = '<ellipse cx="31" cy="45" rx="4" ry="5.5" fill="' + shade(sk, -0.06) + '"/><ellipse cx="69" cy="45" rx="4" ry="5.5" fill="' + shade(sk, -0.06) + '"/>';
    s += '<ellipse cx="50" cy="44" rx="19" ry="23" fill="' + sk + '"/>';
    if (f) s += '<circle cx="38" cy="52" r="3.6" fill="#ff7f7f" opacity=".3"/><circle cx="62" cy="52" r="3.6" fill="#ff7f7f" opacity=".3"/>';
    const wink = a.face === 'wink';
    s += '<path d="M37 37 q5 -3 9 0 M54 37 q5 -3 9 0" stroke="' + shade(a.hairColor || ink, 0) + '" stroke-width="' + (f ? 1.4 : 2.2) + '" fill="none" stroke-linecap="round"/>';
    if (a.face === 'shock') s += '<circle cx="42" cy="44" r="3.2" fill="#fff" stroke="' + ink + '"/><circle cx="58" cy="44" r="3.2" fill="#fff" stroke="' + ink + '"/><circle cx="42" cy="44" r="1.4" fill="' + ink + '"/><circle cx="58" cy="44" r="1.4" fill="' + ink + '"/>';
    else {
      s += '<ellipse cx="42" cy="44" rx="2.2" ry="2.6" fill="' + ink + '"/>';
      s += wink ? '<path d="M55 44 q3 2 6 0" stroke="' + ink + '" stroke-width="1.8" fill="none" stroke-linecap="round"/>' : '<ellipse cx="58" cy="44" rx="2.2" ry="2.6" fill="' + ink + '"/>';
      if (f) s += '<path d="M39 41.5 l-1.5 -1.5 M41 40.8 l-.6 -1.8 M61 41.5 l1.5 -1.5 M59 40.8 l.6 -1.8" stroke="' + ink + '" stroke-width="1"/>';
    }
    s += '<path d="M50 46 q-2 5 1 6" stroke="' + shade(sk, -0.2) + '" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
    const lip = f ? '#c2185b' : shade(sk, -0.35);
    switch (a.face) {
      case 'grin': s += '<path d="M41 56 q9 9 18 0 z" fill="#fff" stroke="' + lip + '" stroke-width="1.6"/>'; break;
      case 'smirk': s += '<path d="M43 58 q6 2 13 -3" stroke="' + lip + '" stroke-width="2" fill="none" stroke-linecap="round"/>'; break;
      case 'poker': s += '<path d="M44 58 h12" stroke="' + lip + '" stroke-width="2" stroke-linecap="round"/>'; break;
      case 'shock': s += '<ellipse cx="50" cy="59" rx="3.5" ry="4.5" fill="#5a1d1d"/>'; break;
      default: s += '<path d="M43 56 q7 6 14 0" stroke="' + lip + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    }
    return s;
  }

  function glasses(a) {
    const g = a.glasses;
    if (!g || g === 'none') return '';
    const bridge = '<path d="M46 44 q4 -2 8 0" stroke="#222" stroke-width="1.6" fill="none"/>';
    switch (g) {
      case 'round': return '<circle cx="41" cy="44" r="6" fill="#bde3ff33" stroke="#7a5230" stroke-width="1.8"/><circle cx="59" cy="44" r="6" fill="#bde3ff33" stroke="#7a5230" stroke-width="1.8"/>' + bridge;
      case 'square': return '<rect x="34" y="39" width="12.5" height="10" rx="2" fill="#bde3ff33" stroke="#111" stroke-width="2"/><rect x="53.5" y="39" width="12.5" height="10" rx="2" fill="#bde3ff33" stroke="#111" stroke-width="2"/>' + bridge;
      case 'shades': return '<path d="M32 40 h16 v5 c0 5 -3 7 -8 7 c-5 0 -8 -2 -8 -7z M52 40 h16 v5 c0 5 -3 7 -8 7 c-5 0 -8 -2 -8 -7z" fill="#111"/><path d="M48 41 h4" stroke="#111" stroke-width="2"/><path d="M35 42 l4 0" stroke="#fff6" stroke-width="1.5"/>';
      case 'aviator': return '<path d="M33 40 h14 c0 8 -2 11 -7 11 c-5 0 -7 -4 -7 -11z M53 40 h14 c0 7 -2 11 -7 11 c-5 0 -7 -3 -7 -11z" fill="#c9a227aa" stroke="#d4af37" stroke-width="1.3"/><path d="M47 41 h6" stroke="#d4af37" stroke-width="1.3"/>';
      case 'star': return '<g fill="#ff4fa3" stroke="#fff" stroke-width="1">' + [41, 59].map(x => '<path d="M' + x + ' 36 l2.4 5 5.4 .6 -4 3.7 1.1 5.4 -4.9 -2.7 -4.9 2.7 1.1 -5.4 -4 -3.7 5.4 -.6z"/>').join('') + '</g>';
      case 'pixel': return '<g fill="#111"><rect x="32" y="40" width="36" height="3"/><rect x="34" y="43" width="12" height="3"/><rect x="54" y="43" width="12" height="3"/><rect x="36" y="46" width="8" height="3"/><rect x="56" y="46" width="8" height="3"/></g><g fill="#fff"><rect x="36" y="43" width="3" height="3"/><rect x="56" y="43" width="3" height="3"/></g>';
    }
    return '';
  }

  function hat(a) {
    const c = a.hatColor || '#17202a', d = shade(c, -0.18);
    switch (a.hat) {
      case 'cap': return '<path d="M29 34 C29 16 71 16 71 34 Z" fill="' + c + '"/><path d="M50 33 C62 31 80 31 84 36 C76 38 60 37 50 36Z" fill="' + d + '"/><circle cx="50" cy="18" r="2" fill="' + d + '"/>';
      case 'cowboy': return '<path d="M14 32 C24 38 76 38 86 32 C82 40 18 40 14 32Z" fill="' + d + '"/><path d="M32 33 C30 14 40 10 50 16 C60 10 70 14 68 33Z" fill="' + c + '"/><path d="M32 30 h36" stroke="#5d3a1a" stroke-width="3"/>';
      case 'fedora': return '<path d="M20 32 C30 36 70 36 80 32 C78 38 22 38 20 32Z" fill="' + d + '"/><path d="M33 33 L36 16 C44 12 56 12 64 16 L67 33Z" fill="' + c + '"/><path d="M34 28 h32 v4 h-32z" fill="#111"/>';
      case 'beanie': return '<path d="M28 36 C28 12 72 12 72 36Z" fill="' + c + '"/><rect x="27" y="30" width="46" height="8" rx="3" fill="' + d + '"/><circle cx="50" cy="11" r="5" fill="#fff"/>';
      case 'top': return '<rect x="22" y="30" width="56" height="5" rx="2" fill="#111"/><rect x="34" y="4" width="32" height="28" rx="2" fill="#111"/><rect x="34" y="24" width="32" height="5" fill="' + c + '"/>';
      case 'visor': return '<path d="M30 30 C40 26 60 26 70 30 L70 34 C60 31 40 31 30 34Z" fill="' + c + '"/><path d="M30 33 C44 30 56 30 70 33 C74 40 26 40 30 33Z" fill="#2ecc7188" stroke="#1e8449"/>';
      case 'crown': return '<path d="M32 32 L30 14 L40 24 L50 10 L60 24 L70 14 L68 32Z" fill="#f4c430" stroke="#b8860b" stroke-width="1.5"/><circle cx="50" cy="24" r="2.5" fill="#c0392b"/><circle cx="39" cy="28" r="1.8" fill="#2b59c3"/><circle cx="61" cy="28" r="1.8" fill="#27ae60"/>';
    }
    return '';
  }

  // Hat fit: every hat is anchored on the forehead and scaled about that anchor so its crown
  // clears the top of whichever hair is worn (big hair like Curly gets a bigger, higher hat;
  // Bald/Buzz get the hat sitting lower and closer to the skull). The dealer visor stays on the forehead.
  const HAIR_TOP = { none: 21, buzz: 20, pony: 18, short: 17.8, long: 16.9, curly: 13, bun: 18 };
  const HAT_FIT = {
    cap: { top: 20.5, anchor: 34, clear: 3.5, wide: 0.35 },
    fedora: { top: 13, anchor: 33, clear: 3, wide: 0.3 },
    beanie: { top: 12, anchor: 34, clear: 3, wide: 0.3 },
    cowboy: { top: 11.5, anchor: 34, clear: 3, wide: 0.25 },
    crown: { top: 10, anchor: 32, clear: 3, wide: 0.3 },
    top: { top: 4, anchor: 33, clear: 2, wide: 0.2 },
  };
  function fitHat(a) {
    const h = hat(a); if (!h) return '';
    const f = HAT_FIT[a.hat]; if (!f) return h;
    const hairTop = HAIR_TOP[a.hair] == null ? 18 : HAIR_TOP[a.hair];
    const want = hairTop - f.clear;
    let sy = (f.anchor - want) / (f.anchor - f.top);
    sy = Math.max(0.9, Math.min(1.75, sy));
    const sx = 1 + (sy - 1) * f.wide + (a.hair === 'curly' ? 0.06 : 0);
    // Lower-volume hair: let the hat settle down onto the skull a touch.
    const dy = hairTop >= 20 ? 1.2 : 0;
    const r = n => Math.round(n * 1000) / 1000;
    return '<g class="hatfit" transform="translate(50 ' + r(f.anchor + dy) + ') scale(' + r(sx) + ' ' + r(sy) + ') translate(-50 ' + (-f.anchor) + ')">' + h + '</g>';
  }

  function svg(a, size, bg) {
    a = Object.assign({}, DEF, a || {});
    const id = 'c' + Math.random().toString(36).slice(2, 8);
    return '<svg class="avatar" viewBox="0 0 100 100" width="' + (size || 64) + '" height="' + (size || 64) + '" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="' + id + '"><circle cx="50" cy="50" r="50"/></clipPath></defs>' +
      '<g clip-path="url(#' + id + ')"><rect width="100" height="100" fill="' + (bg || '#2d3e50') + '"/>' + hairBack(a) + body(a) + face(a) + hairFront(a) + glasses(a) + fitHat(a) + '</g></svg>';
  }

  function random() {
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    const f = Math.random() < 0.5;
    return { body: f ? 'f' : 'm', skin: pick(SKIN), hair: f ? pick(['long', 'bun', 'pony', 'curly']) : pick(['short', 'buzz', 'curly']), hairColor: pick(HAIR),
      hat: pick(['none', 'none', 'cap', 'cowboy', 'fedora', 'beanie']), hatColor: pick(COLORS), shirt: pick(['tee', 'hoodie', 'suit', 'polo', 'tux', 'hawaii']), shirtColor: pick(COLORS),
      face: pick(['smile', 'grin', 'smirk', 'poker', 'wink']), glasses: pick(['none', 'none', 'round', 'shades', 'aviator', 'square']) };
  }

  window.AV = { OPTS, SKIN, COLORS, HAIR, DEF, svg, random, shade };
})();
