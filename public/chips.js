// Casino chips: denominations, colors and edge stripes. Bigger pots upgrade to fancier chips.
(function () {
  const D = [
    { v: 100000, label: '100K', base: 'conic-gradient(from 0deg,#ff6b6b,#ffd93d,#6bff95,#4dd2ff,#b26bff,#ff6bd6,#ff6b6b)', stripe: '#ffffff', ring: '#ffffffcc', fancy: 'holo' },
    { v: 25000, label: '25K', base: 'conic-gradient(from 20deg,#8a6d1d,#f9e27a,#b8902c,#fff1b0,#9c7a22,#f5d76e,#8a6d1d)', stripe: '#1b1b1b', ring: '#1b1b1b', fancy: 'gold' },
    { v: 5000, label: '5K', base: '#c2185b', stripe: '#f4c430', ring: '#f4c430', stripe2: '#111' },
    { v: 1000, label: '1K', base: '#f39c12', stripe: '#1a1a1a', ring: '#fff' },
    { v: 500, label: '500', base: '#6c2bb3', stripe: '#f2f2f2', ring: '#f2f2f2' },
    { v: 100, label: '100', base: '#1c1c1c', stripe: '#e8e8e8', ring: '#e8e8e8' },
    { v: 25, label: '25', base: '#138a43', stripe: '#ffffff', ring: '#ffffff' },
    { v: 5, label: '5', base: '#c62828', stripe: '#ffffff', ring: '#ffffff' },
    { v: 1, label: '1', base: '#f4f4f4', stripe: '#2b59c3', ring: '#2b59c3' },
  ];

  // Greedy breakdown, capped so huge amounts still draw a tidy stack.
  function breakdown(amount, maxChips = 24) {
    const out = [];
    let left = Math.max(0, Math.floor(amount));
    for (const d of D) {
      const n = Math.floor(left / d.v);
      if (n) { out.push({ d, n }); left -= n * d.v; }
    }
    let total = out.reduce((a, x) => a + x.n, 0);
    while (total > maxChips) { const big = out.reduce((a, x) => (x.n > a.n ? x : a)); big.n = Math.max(1, Math.ceil(big.n * 0.6)); total = out.reduce((a, x) => a + x.n, 0); if (out.every(x => x.n <= 2)) break; }
    return out;
  }

  function chipStyle(d) {
    const edge = d.stripe2
      ? 'repeating-conic-gradient(from 0deg,' + d.stripe + ' 0 12deg,' + d.stripe2 + ' 12deg 18deg,' + d.base + ' 18deg 45deg)'
      : 'repeating-conic-gradient(from 0deg,' + d.stripe + ' 0 15deg,transparent 15deg 45deg)';
    const center = d.base.startsWith('#') ? d.base : '#00000000';
    return 'background:radial-gradient(circle,' + center + ' 0 44%,' + d.ring + ' 45% 49%,transparent 50%),' + edge + ',' + d.base + ';';
  }

  function chipHTML(d, i) { return '<i class="chip' + (d.fancy ? ' chip-' + d.fancy : '') + '" style="--i:' + (i || 0) + ';' + chipStyle(d) + '" title="' + d.label + '"></i>'; }

  // A row of columns, one per denomination, biggest first. Each column stacks up to opts.per chips.
  function stackHTML(amount, opts = {}) {
    if (!amount) return '';
    const cols = breakdown(amount, opts.max || 24).slice(0, opts.cols || 4);
    return '<span class="stacks">' + cols.map(({ d, n }) => {
      const k = Math.min(n, opts.per || 8);
      let s = '<span class="col" style="--n:' + k + '">';
      for (let i = 0; i < k; i++) s += chipHTML(d, i);
      return s + '</span>';
    }).join('') + '</span>';
  }

  function fmt(n) {
    n = Math.round(n || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 ? 2 : 0).replace(/\.?0+$/, '') + 'M';
    if (n >= 1e5) return Math.round(n / 1e3) + 'K';
    return n.toLocaleString('en-US');
  }

  window.CHIPS = { D, breakdown, stackHTML, chipHTML, chipStyle, fmt };
})();
