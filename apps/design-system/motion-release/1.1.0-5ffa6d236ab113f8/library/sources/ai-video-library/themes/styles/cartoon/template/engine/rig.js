// The puppet rig: draws one person in one pose with one face. director.js decides which. 'A' = faces right, 'B' = faces left.
const INK = '#120b06';
let SKIN = '#e5dfd2', SHADE = '#c5beb4', WHITE = SKIN; // set for each character from its look
const SHIRTS = { yellow: ['#ecc643', '#e0ab2f'], orange: ['#ec8216', '#d16b16'], teal: ['#2fa39a', '#238279'], blue: ['#4a86d8', '#386bb3'], purple: ['#8d6bd1', '#7151b3'], red: ['#d9503f', '#b53c2d'], green: ['#6fae4e', '#568d3a'], pink: ['#ee8fae', '#d87294'], white: ['#f4f0e8', '#d8d2c6'], black: ['#3a3430', '#28231f'] };
const SKINS = { paper: ['#e5dfd2', '#c5beb4', '#e5dfd2'], light: ['#f3cfae', '#dcb08b', '#fbf8f2'], tan: ['#d9a273', '#bd8557', '#fbf8f2'], brown: ['#a56c43', '#885432', '#fbf8f2'], dark: ['#6f4529', '#57341d', '#fbf8f2'] };
const LIMB = 10.5, BODY = 9, HEAD = 9.5;

/* ---------- helpers ---------- */
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const r = v => Math.round(v * 100) / 100;
const P = p => `${r(p[0])},${r(p[1])}`;
const mix = (a, b, t) => {
  if (typeof a === 'number') return lerp(a, b, t);
  if (Array.isArray(a)) return a.map((v, i) => mix(v, b[i], t));
  if (a && typeof a === 'object') { const o = {}; for (const k in a) o[k] = mix(a[k], b[k], t); return o; }
  return a; // hand shapes and flags switch on the key
};
const step = (keys, f) => { let v = keys[0][1]; for (const [k, x] of keys) { if (k > f) break; v = x; } return v; };
function at(keys, f) {
  let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= f) i++;
  const a = keys[i], b = keys[i + 1]; if (!b) return a[1];
  const t = (f - a[0]) / (b[0] - a[0]); return mix(a[1], b[1], b[0] - a[0] > 2 ? smooth(t) : t);
}
const line = (d, w = 4.5) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}"/>`;
const blob = (x, y, q, s = q) => `<ellipse cx="${x}" cy="${y}" rx="${q}" ry="${s}" fill="${INK}"/>`;
// pen stroke: thick in the middle, thin at the ends
function pen(a, c, b, w = 5) {
  const L = [], R = [], N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1];
    const dx = 2 * u * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), dy = 2 * u * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
    const l = Math.hypot(dx, dy) || 1, h = w / 2 * (.32 + .68 * Math.sin(Math.PI * t));
    L.push([x - dy / l * h, y + dx / l * h]); R.unshift([x + dy / l * h, y - dx / l * h]);
  }
  return `<path d="M${L.concat(R).map(P).join('L')}Z" fill="${INK}" stroke="${INK}" stroke-width=".8"/>`;
}

/* ---------- hands (wrist at 0,0, pointing along +x), arms, legs ---------- */
const HANDS = {
  rest: `<path d="M-2,5.2 C8,7 14,9 20,11 L45,20 C50,24 56,27 59,24 C63,27 69,22 66,17 C71,14 69,6 63,5 C57,0 51,-2 47,-4 L34,-7 C40,-8 45,-13 40,-17 C36,-20 30,-19 26,-17 L12,-13 C6,-10 3,-6 -2,-5.2Z" fill="${INK}"/>`,
  splay: `<path d="M-2,5 C10,8 18,12 28,11 L34,2 L28,-10 C18,-12 8,-7 -2,-5Z" fill="${INK}"/>` + line('M20,6 Q38,11 56,7', 9) + line('M22,0 Q40,1 58,-6', 9) + line('M20,-6 Q34,-9 46,-15', 8.5),
  point: blob(20, 2, 18, 16) + blob(33, 7, 8.5) + blob(27, 14, 9) + blob(16, 13, 8) + line('M14,-6 L58,-6.5', 11),
  open: line('M0,0 L9,3', 12) + line('M5,-1 Q22,-5 33,-17', 11) + `<path d="M0,-4 C12,-4 22,4 32,10 L55,20 C64,23 65,29 61,31 C64,37 58,42 51,39 C32,37 12,26 2,8Z" fill="${INK}"/>`,
  cup: line('M0,-2 Q18,-2 28,10 T44,26', 17) + blob(44, 27, 10, 9),
  flat: `<path d="M-2,5 C10,10 24,14 38,12 C47,11 47,3 42,0 C44,-6 38,-11 30,-10 C18,-11 8,-8 -2,-5Z" fill="${INK}"/>` + line('M28,8 L36,14', 9),
  fist: blob(18, 1, 17, 15) + blob(31, -7, 7.5) + blob(35, 1, 7.5) + blob(31, 9, 7.5) + blob(23, 14, 7.5) + blob(20, -11, 7),
  hip: line('M0,0 Q14,8 26,2', 21) + line('M28,4 Q40,14 32,29', 14) + blob(28, 28, 8.5),
};
const arm = (a, h) => `<g transform="translate(${P(a[2])}) rotate(${r(h[1])}) scale(1,${h[2] < 0 ? -1 : 1})">${HANDS[h[0]]}</g>` + line(`M${a.map(P).join('L')}`, LIMB);
const FOOT = 'M-5,3 L1,-7 C22,-21 48,-20 62,-6 C74,6 71,15 60,14 L0,9 C-5,8 -7,6 -5,3Z';
const leg = (l, dir) => line(`M${l.slice(0, 3).map(P).join('L')}`, LIMB) + `<g transform="translate(${P(l[2])}) scale(${dir},1) rotate(${r(l[3])})"><path d="${FOOT}" fill="${INK}" stroke="${INK}" stroke-width="1.5"/></g>`;

/* ---------- mouths, relative to the head centre, for a character facing right ---------- */
function openMouth(id, d, { top, tongue, low }) {
  const part = (p, fill, w) => p ? `<path d="${p}" fill="${fill}" stroke="${INK}" stroke-width="${w}"/>` : '';
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${INK}"/><g clip-path="url(#${id})">${part(tongue, '#b5aea9', 0)}${part(top, WHITE, 2.5)}${part(low, WHITE, 2.5)}</g>${line(d, 5)}`;
}
const MOUTH = {
  wide: id => openMouth(id, 'M-13,22 C15,30 45,32 74,28 C62,42 62,58 67,69 C52,79 20,83 -8,69 C-30,56 -36,18 -13,22Z', { top: 'M-22,12 L74,20 L66,42 C40,49 6,45 -20,33Z', tongue: 'M-24,62 C-10,50 4,54 9,64 C20,58 34,70 34,90 L-20,90Z' }),
  big: id => openMouth(id, 'M-20,16 C12,27 44,29 76,22 C64,40 65,62 71,76 C56,90 14,90 -12,74 C-36,58 -40,14 -20,16Z', { top: 'M-34,8 L76,14 L66,38 C38,46 4,42 -30,30Z', tongue: 'M-22,66 C-8,54 6,58 10,68 C22,62 38,72 36,96 L-20,96Z', low: 'M-16,64 C10,77 40,78 68,62 L74,96 L-24,96Z' }) + pen([-42, 26], [-40, 12], [-29, 8], 3.5),
  mid: id => openMouth(id, 'M-15,25 C12,35 42,39 74,35 C64,46 64,54 68,65 C48,74 12,70 -10,58 C-30,46 -32,20 -15,25Z', { top: 'M-24,14 L74,28 L66,48 C40,54 8,49 -20,38Z', low: 'M-14,54 C10,63 40,66 66,58 L70,84 L-20,80Z' }),
  ee: id => openMouth(id, 'M-15,25 C12,35 42,41 74,37 C64,46 64,54 69,65 C48,73 12,69 -10,56 C-30,44 -32,20 -15,25Z', { top: 'M-20,18 L62,34 C54,44 54,54 58,74 L-10,70 C-22,58 -26,44 -20,30Z' }) + line('M-14,42 Q-2,47 8,50', 2.6) + line('M34,55 L56,55', 2.6),
  oo: () => pen([49, 45], [56, 42], [57, 36], 4.5) + `<path d="M36,56 C36,47 46,44 53,45 C57,54 54,68 46,69 C39,70 36,64 36,56Z" fill="${INK}"/>` + pen([32, 78], [43, 87], [53, 78], 4),
  oh: () => pen([53, 42], [60, 40], [57, 33], 4.5) + `<path d="M31,58 C31,44 42,40 57,42 C59,56 56,72 46,75 C36,78 31,70 31,58Z" fill="${INK}"/><path d="M38,49 Q45,45 52,47" fill="none" stroke="${WHITE}" stroke-width="3.4"/>` + pen([30, 81], [43, 92], [55, 81], 4),
  smile: () => pen([-19, 39], [-18, 28], [-9, 27], 4.5) + line('M-13,31 Q22,54 76,34', 4.8) + pen([24, 54], [36, 59], [50, 54], 3.6),
  flat: () => `<path d="M-4,50 Q30,34 66,47" fill="none" stroke="${INK}" stroke-width="4.8"/>` + pen([16, 62], [32, 57], [46, 61], 3.4),
  laugh: id => openMouth(id, 'M-43,-7 C-4,2 46,-2 90,-20 C72,8 74,40 86,62 C66,100 8,106 -26,74 C-52,48 -62,-10 -43,-7Z', { top: 'M-60,-20 L92,-34 L76,0 C46,20 -8,24 -50,9Z', tongue: 'M-42,64 C-26,46 0,46 8,64 C22,56 40,68 38,100 L-30,100Z', low: 'M-24,76 C10,94 48,92 80,66 L88,110 L-30,110Z' }) + pen([-60, 14], [-60, -6], [-46, -14], 4) + pen([-55, 8], [-55, -4], [-45, -10], 2.5),
};
// upset mouths, already facing left
const UPSET = {
  yell: id => openMouth(id, 'M-67,42 C-52,28 -30,26 -14,38 C2,50 12,66 10,80 C-4,86 -20,74 -34,76 C-46,76 -54,80 -62,79 C-52,66 -54,52 -67,42Z', { top: 'M-60,30 L-20,24 L-6,48 C-22,46 -40,50 -56,47Z', tongue: 'M-36,82 C-34,66 -20,64 -14,70 C-8,62 6,66 10,86Z' }),
  grit: id => openMouth(id, 'M-67,37 C-48,28 -20,30 0,37 C18,45 18,64 4,67 C-16,60 -42,61 -63,64 C-54,54 -55,46 -67,37Z', { top: 'M-57,30 L6,34 C16,48 10,60 6,70 L-58,70 C-52,56 -52,46 -57,30Z' }) + line('M-52,50 C-30,46 -8,50 10,54', 2.6),
  gritmid: id => openMouth(id, 'M-67,37 C-48,27 -20,29 0,37 C18,46 18,66 4,69 C-16,62 -42,63 -63,67 C-54,55 -55,46 -67,37Z', { top: 'M-57,26 L6,30 L10,50 C-10,43 -34,43 -54,46Z', low: 'M-58,58 C-34,54 -10,56 6,61 L6,74 L-60,74Z' }),
};
const FOLDS = pen([16, 58], [27, 78], [4, 84], 4) + pen([-56, 87], [-42, 80], [-26, 87], 4) + pen([24, 68], [26, 80], [16, 88], 2.6);

/* ---------- eyes and brows ---------- */
function bigEye(id, [x, y, rx, ry], [px, py], up, low, w = 4.8) {
  const uy = y - ry * (1 - up), ly = y + ry * (1 - low), e = rx + 6;
  let g = `<clipPath id="${id}"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/></clipPath><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${WHITE}"/><g clip-path="url(#${id})">${blob(px, py, 8, 10.8)}`;
  if (up) g += `<path d="M${x - e},${uy + 7} Q${x},${uy - 7} ${x + e},${uy + 7} V${y - ry - 9} H${x - e}Z" fill="${SHADE}" stroke="${INK}" stroke-width="${w}"/>`;
  if (low) g += `<path d="M${x - e},${ly + 2} Q${x},${ly - 6} ${x + e},${ly + 4} V${y + ry + 9} H${x - e}Z" fill="${SHADE}" stroke="${INK}" stroke-width="${w - .8}"/>`;
  return g + `</g><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${INK}" stroke-width="${w}"/>`;
}
const laughEyes = (x1, x2, y) => pen([x1 - 38, y - 17], [x1 - 20, y - 14], [x1, y], 5.5) + pen([x1 - 62, y + 1], [x1 - 34, y - 14], [x1, y], 5) + pen([x1 - 40, y + 9], [x1 - 22, y - 1], [x1, y], 5)
  + pen([x2, y], [x2 + 14, y - 13], [x2 + 32, y - 17], 5.5) + pen([x2, y], [x2 + 28, y - 15], [x2 + 50, y + 1], 5) + pen([x2, y], [x2 + 18, y - 2], [x2 + 32, y + 9], 5);
function eyesOfA([k, up, low, dx = 0, dy = 0]) {
  if (k === 'dots') return blob(31, -20, 8.4, 12.6) + blob(88, -23, 7.8, 12.2);
  if (k === 'blink') return pen([17, -21], [30, -18], [44, -20], 4) + pen([76, -23], [88, -21], [100, -24], 4);
  if (k === 'U') return line('M-19,-30 C-17,14 27,14 29,-33', 5.6) + line('M49,-32 C52,8 88,8 93,-36', 5.6);
  if (k === 'squint') return pen([-10, -14], [18, -30], [52, -11], 5) + pen([12, -13], [30, -22], [52, -11], 4.5) + pen([64, -11], [86, -30], [108, -16], 5) + pen([64, -11], [80, -18], [94, -12], 4);
  if (k === 'laugh') return laughEyes(29, 47, -29);
  return bigEye('ae2', [76, -34, 36, 43], [94 + dx * .7, -31 + dy], up, low) + bigEye('ae1', [5, -32, 43, 47], [31 + dx, -29 + dy], up, low);
}
function eyesOfB([k, up, low, dx = 0, dy = 0]) {
  if (k === 'dots') return blob(-83, -14, 8.4, 12.6) + blob(-29, -12, 8.4, 12.6);
  if (k === 'U' || k === 'squint') return `<g transform="scale(-.93,1)">${eyesOfA([k])}</g>`;
  if (k === 'blink') return pen([-95, -16], [-83, -14], [-70, -14], 3.8) + pen([-42, -12], [-28, -10], [-14, -9], 3.8);
  if (k === 'laugh') return laughEyes(-36, -22, -28);
  const s = up ? .86 : 1;
  return bigEye('be2', [-67, -27, 31, 43 * s], [-87 - dx * .7, -28 + dy], up, low) + bigEye('be1', [-4, -24, 36, 47 * s], [-28 - dx, -26 + dy], up, low)
    + (up > .8 ? '' : pen([-96, 8], [-90, 20], [-74, 22], 3.6) + pen([33, 7], [26, 22], [5, 27], 3.6) + pen([-90, 6], [-84, 13], [-76, 15], 2.4));
}
const BROW = {
  none: '',
  A: {
    soft: pen([-11, -57], [2, -78], [25, -73], 5.2) + pen([64, -76], [88, -82], [103, -60], 5.2),
    low: pen([-22, -76], [-10, -100], [22, -91], 6.5) + pen([52, -90], [78, -100], [98, -76], 6.5),
    high: pen([-28, -84], [-14, -106], [14, -101], 5) + pen([64, -100], [88, -106], [94, -84], 5),
    sad: pen([-25, -43], [6, -44], [21, -64], 5.5) + pen([54, -60], [62, -41], [92, -41], 5.5),
    laugh: pen([-34, -66], [-2, -66], [10, -88], 5.5) + pen([40, -92], [52, -73], [84, -74], 5.5),
  },
  B: {
    soft: pen([-96, -52], [-88, -66], [-65, -62], 4.6) + pen([-30, -61], [-12, -66], [-1, -47], 5),
    high: pen([-85, -88], [-76, -112], [-53, -107], 5) + pen([-8, -103], [14, -108], [25, -83], 5),
    worry: pen([-82, -76], [-72, -98], [-46, -87], 5) + pen([-16, -81], [-10, -64], [30, -67], 6) + pen([-22, -84], [-22, -78], [-19, -73], 3),
    sad: pen([-94, -54], [-70, -58], [-62, -72], 5) + pen([-30, -74], [-22, -57], [10, -60], 6) + pen([-36, -76], [-36, -70], [-33, -66], 3),
    laugh: pen([-60, -78], [-36, -80], [-24, -94], 5) + pen([-3, -90], [6, -70], [38, -64], 6) + pen([-14, -92], [-14, -84], [-9, -78], 3) + pen([-18, -94], [-15, -88], [-17, -82], 3),
  },
};

const over = d => `<g transform="scale(-.93,1)">${d}</g>`;
BROW.A.worry = BROW.A.laugh; BROW.B.low = over(BROW.A.low);

/* ---------- hats, hair, glasses: [behind the head, on the head], drawn facing right ---------- */
const DOME = 'M-107,-46 C-114,-78 -108,-108 -84,-130 C-52,-158 -10,-162 16,-157 C52,-150 72,-118 81,-82 C52,-94 14,-92 -14,-85 C-48,-77 -78,-62 -107,-46Z';
const shape = (d, fill, w = 6.5) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}"/>`;
const TOPS = {
  none: () => ['', ''],
  beanie: c => ['', `<circle cx="-14" cy="-160" r="17" fill="${c[1]}" stroke="${INK}" stroke-width="6"/>` + shape('M-104,-56 C-112,-112 -66,-152 -6,-153 C56,-154 98,-120 95,-74 C40,-100 -56,-92 -104,-56Z', c[0])
    + shape('M-113,-38 C-119,-52 -118,-62 -109,-70 C-58,-108 48,-116 97,-86 C105,-80 106,-68 101,-57 C46,-84 -58,-74 -113,-38Z', c[1]) + [[-78, -84, -80, -62], [-44, -98, -45, -76], [-8, -104, -8, -82], [28, -104, 29, -81], [62, -98, 64, -76]].map(q => line(`M${q[0]},${q[1]} L${q[2]},${q[3]}`, 2.6)).join('')],
  tuft: c => ['', shape('M-108,-30 C-126,-74 -108,-122 -70,-122 C-66,-150 -30,-160 -14,-138 C2,-162 42,-158 44,-132 C74,-138 98,-104 88,-72 C70,-94 48,-82 34,-98 C16,-78 -10,-98 -26,-80 C-46,-92 -60,-62 -78,-68 C-82,-50 -96,-40 -108,-30Z', c[0]) + line('M-52,-118 C-62,-106 -66,-96 -66,-86', 2.6) + line('M-2,-126 C-10,-116 -12,-108 -12,-100', 2.6) + line('M48,-122 C46,-112 48,-104 52,-98', 2.6)],
  bun: c => [`<circle cx="-78" cy="-122" r="34" fill="${c[0]}" stroke="${INK}" stroke-width="6.5"/>` + line('M-98,-128 C-88,-142 -68,-140 -62,-128', 2.6), shape('M-109,-14 C-122,-92 -62,-136 4,-131 C62,-127 98,-92 100,-48 C72,-84 34,-98 -2,-92 C-34,-60 -84,-58 -109,-14Z', c[0]) + line('M-2,-92 C-30,-104 -62,-96 -82,-74', 2.6)],
  bob: c => [shape('M-20,-128 C-128,-130 -150,-20 -134,78 C-128,104 -84,112 -58,96 L-20,0Z', c[0]) + line('M-118,-10 C-122,24 -120,54 -112,80', 2.6), shape('M-110,-4 C-124,-88 -66,-136 2,-133 C62,-130 98,-94 101,-50 C62,-66 34,-84 20,-102 C-4,-66 -70,-60 -92,14 C-102,14 -108,8 -110,-4Z', c[0]) + line('M-8,-112 C-40,-104 -72,-76 -84,-44', 2.6)],
};
const TOP_COLOR = { beanie: ['#4a86d8', '#386bb3'], tuft: ['#4a2c1a', '#33200f'], bun: ['#4a2c1a', '#33200f'], bob: ['#4a2c1a', '#33200f'], none: ['#000', '#000'] };
const glasses = big => line('M-104,-34 L-14,-25', 4.6) + (big ? '' : `<ellipse cx="31" cy="-20" rx="31" ry="30" fill="none" stroke="${INK}" stroke-width="5.4"/><ellipse cx="88" cy="-23" rx="21" ry="28" fill="none" stroke="${INK}" stroke-width="5.4"/>`);

/* ---------- head ---------- */
// A's mouths are mirrored and slightly shrunk for B
const FLIP = { laugh: 'translate(4,0) scale(-.93,.94)', smile: 'translate(-6,5) scale(-.8,.9)', oo: 'translate(-14,-2) scale(-1,.95)', oh: 'translate(-14,-2) scale(-1,.95)' };
// eyes, brows and mouth around 0,0, about 200 wide: goes on a head, or on anything drawn in art.js
function faceOnly(who, { mouth, eyes, brow }) {
  const isA = who === 'A', m = `m${who}`;
  const mouthSvg = UPSET[mouth] ? (isA ? `<g transform="translate(-4,0) scale(-1.04,1)">${UPSET[mouth](m) + FOLDS}</g>` : UPSET[mouth](m) + FOLDS)
    : isA ? MOUTH[mouth](m) : `<g transform="${FLIP[mouth] || 'translate(-10,1) scale(-.87,.94)'}">${MOUTH[mouth](m)}</g>`;
  return mouthSvg + (isA ? eyesOfA(eyes) : eyesOfB(eyes)) + (BROW[who][brow] || '');
}
const setSkin = skin => { [SKIN, SHADE, WHITE] = SKINS[skin || 'paper'] || skin; };
function head(who, [x, y, rot], face, look) {
  const isA = who === 'A', rx = isA ? 107.5 : 105.5, ry = 107, s = isA ? 1 : -1, top = look.top || 'none', own = !TOPS[top]; // a hat drawn in art.js
  const [back, front] = own ? ['', art(top, { side: who, color: look.topColor })] : TOPS[top](look.topColor || TOP_COLOR[top], who), side = d => isA || !d ? d : `<g transform="scale(-.98,1)">${d}</g>`;
  return `<g transform="translate(${r(x)},${r(y)}) rotate(${r(rot)})">${side(back)}
  <clipPath id="h${who}"><ellipse rx="${rx}" ry="${ry}"/></clipPath><g clip-path="url(#h${who})"><rect x="-115" y="-115" width="230" height="230" fill="${SHADE}"/><ellipse cx="${s * 27}" cy="-12" rx="108" ry="122" fill="${SKIN}"/></g>
  <ellipse rx="${rx}" ry="${ry}" fill="none" stroke="${INK}" stroke-width="${HEAD}"/>${side(front)}${faceOnly(who, face)}${look.glasses && face.eyes[0] !== 'laugh' ? side(glasses(!['dots', 'blink'].includes(face.eyes[0]))) : ''}${look.face ? side(art(look.face, { side: who })) : ''}</g>`;
}

/* ---------- whole character ---------- */
// when the head pops up, the shoulders and collar go with it
function rise(p) {
  const dy = Math.min(0, p.head[1] - 529), up = q => [q[0], q[1] + dy], top = s => s.map((q, i) => i < 2 || (i === 4 && s === p.farS) ? up(q) : q);
  return dy ? { ...p, torso: { ...p.torso, nl: up(p.torso.nl), nr: up(p.torso.nr) }, nearS: top(p.nearS), farS: top(p.farS) } : p;
}
function character(who, pose, face, look) {
  const p = rise(pose), t = p.torso, [fill, shade] = SHIRTS[look.shirt] || look.shirt, dir = who === 'A' ? 1 : -1;
  setSkin(look.skin);
  const hemMid = [(t.hl[0] + t.hr[0]) / 2, Math.max(t.hl[1], t.hr[1]) + 9 - Math.abs(t.hl[1] - t.hr[1]) * .2];
  const up = q => [q[0] + 14 * Math.sign(p.head[0] - q[0]), q[1] - 16]; // the shirt runs up behind the head
  const body = `M${P(t.nl)} Q${P(t.c)} ${P(t.hl)} Q${P(hemMid)} ${P(t.hr)} Q${P(t.cr)} ${P(t.nr)} L${P(up(t.nr))} L${P(up(t.nl))}Z`;
  const [s0, sb, so, si, sk] = p.nearS, fs = p.farS, cx = t.nr[0] - 31, cy = Math.min(640, p.head[1] + 111);
  const cuff = [(so[0] + si[0]) / 2 - dir * 2, (so[1] + si[1]) / 2 + 4];
  const sleeve = `M${P(s0)} Q${P(sb)} ${P(so)} Q${P(cuff)} ${P(si)}`;
  const near = arm(p.near, p.nh), far = arm(p.far, p.fh);
  const sides = `M${P(up(t.nl))} L${P(t.nl)} Q${P(t.c)} ${P(t.hl)} Q${P(hemMid)} ${P(t.hr)} Q${P(t.cr)} ${P(t.nr)} L${P(up(t.nr))}`;
  return `<g>${leg(p.legs[0], dir)}${leg(p.legs[1], dir)}
  ${p.farFront || p.farTop ? '' : far}<path d="M${P(fs[0])} Q${P(fs[1])} ${P(fs[2])} L${P(fs[3])} L${P(fs[4])} L${P(t.nr)}Z" fill="${fill}" stroke="${INK}" stroke-width="7.5"/>
  ${p.nearBack ? near : ''}<clipPath id="t${who}"><path d="${body}"/></clipPath><path d="${body}" fill="${fill}"/>
  <g clip-path="url(#t${who})"><path d="M${P(t.nl)} Q${P(t.c)} ${P(t.hl)}" fill="none" stroke="${shade}" stroke-width="${who === 'A' ? 46 : 54}" stroke-linecap="butt"/>${who === 'B' ? `<ellipse cx="${r(p.head[0])}" cy="${r(p.head[1] + 5)}" rx="106" ry="113" fill="${shade}"/>` : ''}</g>
  ${line(sides, BODY)}${look.chest ? `<g transform="translate(${r((t.c[0] + t.cr[0]) / 2)},${r((t.c[1] + t.cr[1]) / 2)}) rotate(${r((t.hl[0] + t.hr[0] - t.nl[0] - t.nr[0]) / -9)})">${art(look.chest, { side: who })}</g>` : ''}${p.nearBack ? '' : near}${p.farFront ? far : ''}
  <path d="${sleeve} L${P(sk)} L${P([sk[0] + dir * 6, s0[1] + 8])}Z" fill="${fill}"/>${line(sleeve, 7.5)}
  ${pen(si, [lerp(si[0], sk[0], .4), lerp(si[1], sk[1], .55)], sk, 8)}${blob(r(si[0]), r(si[1]), 3.7)}${pen(s0, [s0[0] + dir * 9, s0[1] - 1], [s0[0] + dir * 14, s0[1] + 11], 5)}
  ${who === 'A' ? `<path d="M${r(cx - 33)},${r(cy)} Q${r(cx - 14)},${r(cy + 32)} ${r(cx + 12)},${r(cy + 21)}" fill="none" stroke="${shade}" stroke-width="2.6"/><ellipse cx="${r(cx)}" cy="${r(cy)}" rx="18" ry="13" fill="${SHADE}" stroke="${INK}" stroke-width="6"/>` : ''}
  </g>${head(who, p.head, face, look)}${p.farTop ? far : ''}`;
}

/* ---------- tears and motion lines ---------- */
const drop = (x, y, ang, s, o = 1) => `<g transform="translate(${r(x)},${r(y)}) rotate(${r(ang)}) scale(${r(s)})" opacity="${r(o)}"><path d="M0,0 C10,-3 20,-11 31,-11 C44,-11 48,8 35,11 C24,13 12,4 0,0Z" fill="#cfe5ec" stroke="#93bfce" stroke-width="2.6"/><path d="M22,-4 Q30,-8 36,-4" fill="none" stroke="#f6fbfc" stroke-width="3.4"/></g>`;
function tears(f, from, to, hx, hy, seed) {
  if (f < from || f > to) return '';
  const g = Math.min(1, (f - from + 1) / 5), j = (Math.floor(f / 2) % 2) * 3;
  // two drops welling at the corners of the eyes, plus drops that fly off in arcs
  let s = drop(hx + 80, hy - 50 + j, -6 + j, g * 1.12) + drop(hx - 40, hy - 34 - j, 178 - j, g * 1.05);
  for (let i = 0; i < 14; i++) for (const d of [1, -1]) {
    const born = from + 2 + i * 6 + (d < 0 ? 3 : 0), a = f - born; if (a < 0 || a > 15 || born > to - 3) continue;
    const k = Math.sin((i + 1) * 12.9898 * d + seed) * .5 + .5, vx = d * (3.4 + 2.4 * k), vy = -3.6 - 2.6 * k;
    s += drop(hx + (d > 0 ? 104 : -78) + vx * a, hy - (d > 0 ? 56 : 34) + vy * a + .46 * a * a, Math.atan2(vy + .92 * a, vx) * 57.3, .9 * (1 - a / 50), a > 11 ? (16 - a) / 5 : 1);
  }
  return s;
}
const L = (a, c, b) => pen(a, c, b, 3.6);
const T = (dx, dy, x) => `<g transform="translate(${dx},${dy})">${x}</g>`;
const scoldLines = n => n < 2 ? L([347, 690], [330, 740], [348, 790]) + L([372, 690], [354, 720], [356, 750]) + L([388, 694], [374, 712], [372, 738]) + L([590, 722], [614, 688], [632, 652]) + L([576, 704], [598, 678], [620, 654])
  : L([388, 672], [396, 690], [394, 706]) + L([360, 680], [350, 692], [352, 706]) + L([686, 660], [668, 652], [640, 660]) + L([690, 668], [672, 662], [652, 668]);
function laughLines(who, f) {
  const k = Math.floor(f / 2) % 2 ? 2.5 : -2.5;
  return who === 'A' ? T(k, 0, L([32, 760], [22, 790], [56, 804]) + L([22, 782], [22, 802], [40, 812])) + T(-k, 0, L([292, 748], [310, 768], [306, 798]) + L([282, 750], [296, 756], [298, 764]) + L([306, 750], [320, 764], [318, 780]))
    + T(0, k, L([80, 858], [80, 900], [104, 930]) + L([70, 890], [72, 912], [84, 926])) + T(k, 0, L([288, 936], [306, 958], [292, 988]) + L([302, 944], [314, 960], [306, 980]))
    : T(k, 0, L([446, 744], [420, 766], [440, 794]) + L([432, 750], [414, 768], [424, 788])) + T(0, k, L([560, 802], [580, 818], [606, 804]) + L([566, 822], [582, 828], [600, 822]))
    + T(-k, 0, L([638, 836], [646, 880], [622, 912]) + L([652, 862], [654, 884], [644, 900])) + T(k, 0, L([434, 934], [408, 958], [426, 986]) + L([422, 942], [404, 960], [412, 982]));
}
