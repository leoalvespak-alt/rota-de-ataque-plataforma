// Pens for art.js. Everything drawn with these has the same ink line as the people.
// Angles are in degrees, clockwise. y grows downwards. Each returns a string of SVG; join them with +.
const ART = {};
const HUE = { yellow: '#ecc643', orange: '#ec8216', teal: '#2fa39a', blue: '#4a86d8', purple: '#8d6bd1', red: '#d9503f', green: '#6fae4e', pink: '#ee8fae', white: '#f3efe7', cream: '#e3ddcf', grey: '#b9b2a6', dark: '#3a342e', brown: '#a56c43', wood: '#c99a62', sky: '#bcd9e4', ink: INK };
const hue = c => HUE[c] || c;
const darker = (c, k = .82) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hue(c).slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const wob = (x, y) => Math.sin(x * 12.9 + y * 78.2) * 1.6; // corners are never perfectly straight

const area = (d, color, w = 6.5) => `<path d="${d}" fill="${hue(color)}" stroke="${INK}" stroke-width="${w}"/>`;   // any closed path
const flat = (d, color, o = 1) => `<path d="${d}" fill="${hue(color)}" opacity="${o}"/>`;                           // no outline: shade, light, stains
const poly = (pts, color, w) => area('M' + pts.map(p => P([p[0] + wob(...p), p[1] + wob(p[1], p[0])])).join('L') + 'Z', color, w); // corners
const box = (x, y, w, h, color, line = 6.5) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color, line); // top left corner, size
const round = (x, y, w, h, q, color, line = 6.5) => `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="${q}" fill="${hue(color)}" stroke="${INK}" stroke-width="${line}"/>`;
const oval = (x, y, rx, ry, color, line = 6.5) => `<ellipse cx="${r(x)}" cy="${r(y)}" rx="${r(rx)}" ry="${r(ry)}" fill="${hue(color)}" stroke="${INK}" stroke-width="${line}"/>`;
const ink = (d, w = 5, color = INK) => `<path d="${d}" fill="none" stroke="${hue(color)}" stroke-width="${w}"/>`;   // a line: 'M0,0 L40,10 Q60,20 80,0'
const label = (text, x, y, size = 40, color = INK, anchor = 'middle') => String(text).split('\n').map((q, i) =>
  `<text x="${r(x)}" y="${r(y + i * size * 1.15)}" text-anchor="${anchor}" font-family="Marker" font-size="${size}" fill="${hue(color)}">${q.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('');
const put = (svg, x, y, turn = 0, sx = 1, sy = sx) => `<g transform="translate(${r(x)},${r(y)}) rotate(${r(turn)}) scale(${r(sx)},${r(sy)})">${svg}</g>`;

// parts for creatures
const limb = (pts, w = LIMB) => ink('M' + pts.map(P).join('L'), w);                       // a noodle arm or leg
const hand = (kind, x, y, turn = 0, flip = 1) => put(HANDS[kind], x, y, turn, 1, flip);   // rest splay point open cup flat fist hip
const foot = (x, y, dir = 1) => put(area(FOOT, INK, 1.5), x, y, 0, dir, 1);

// a speech balloon around 0,0; tail = where it points, measured from the bottom edge
const balloon = (text, w, h, tail = [-30, 60], size = 40, color = 'white') => {
  const n = String(text).split('\n').length, a = w / 2, b = h / 2, q = Math.min(26, b), c = Math.max(-a + 50, Math.min(a - 50, tail[0] * .4));
  return area(`M${-a + q},${-b} H${a - q} Q${a},${-b} ${a},${-b + q} V${b - q} Q${a},${b} ${a - q},${b} H${c + 20} L${P([tail[0], b + tail[1]])} L${c - 16},${b} H${-a + q} Q${-a},${b} ${-a},${b - q} V${-b + q} Q${-a},${-b} ${-a + q},${-b}Z`, color)
    + label(text, 0, size * .36 - (n - 1) * size * .575, size);
};
const count = (a, b, k) => Math.round(lerp(a, b, smooth(Math.max(0, Math.min(1, k))))); // a number that runs up
const grow = (t, from = 0, secs = .4) => smooth(Math.max(0, Math.min(1, (t - from) / secs))); // 0 to 1, starting at `from` seconds

function art(name, s = {}) {
  if (!ART[name]) throw new Error(`Nothing called "${name}" is drawn in art.js. There is: ${Object.keys(ART).join(', ') || 'nothing yet'}`);
  return ART[name]({ t: 0, f: 0, ...s });
}
