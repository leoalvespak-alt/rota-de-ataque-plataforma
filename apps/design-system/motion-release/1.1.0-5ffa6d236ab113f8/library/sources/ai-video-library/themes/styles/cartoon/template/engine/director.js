// The director: turns SCENE (scene.js) + ART (art.js) + WORDS (words.js, optional word times) into frames.
// It adds the cartoon timing (dip, snap, overshoot, settle), walking, lip-sync, blinks, laughing, motion lines and captions by itself.
const FPS = 24;
const MIRROR = 711; // people are drawn around x = 178 (facing right) or 533 (facing left), feet at 1118, then moved to their place
const HOME = { A: 178, B: MIRROR - 178 }, FLOOR = 1118;
const FRAMES = { tall: [720, 1280, FLOOR], wide: [1280, 720, 690], square: [960, 960, 890] };
let W = 720, H = 1280, GROUND = FLOOR;

/* ---------- poses for both directions ---------- */
const mx = p => [MIRROR - p[0], p[1]];
const flipHand = h => [h[0], 180 - h[1], -h[2]];
function mirrorPose(p) {
  const t = p.torso;
  return { ...p, head: [MIRROR - p.head[0], p.head[1], -p.head[2]], torso: { nl: mx(t.nl), c: mx(t.c), hl: mx(t.hl), hr: mx(t.hr), nr: mx(t.nr), cr: mx(t.cr) },
    nearS: p.nearS.map(mx), farS: p.farS.map(mx), near: p.near.map(mx), far: p.far.map(mx), nh: flipHand(p.nh), fh: flipHand(p.fh),
    legs: p.legs.map(l => [mx(l[0]), mx(l[1]), mx(l[2]), l[3]]) };
}
const normal = p => ({ ...p, farS: p.farS[4] ? p.farS : [...p.farS, p.torso.nr], y: p.y || 0, nearBack: !!p.nearBack, farFront: !!p.farFront, farTop: !!p.farTop });
const POSES = { A: {}, B: {} };
const addRight = (n, p, rightOnly) => { POSES.A[n] = normal(p); if (!rightOnly) POSES.B[n] = normal(mirrorPose(p)); };
for (const [n, p] of Object.entries(POSES_RIGHT)) addRight(n, p, !!POSES_LEFT[n]);
for (const [n, p] of Object.entries(POSES_LEFT)) { POSES.B[n] = normal(p); if (!POSES_RIGHT[n]) POSES.A[n] = normal(mirrorPose(p)); }
const seated = (p, side) => { // thighs forward, shins down; the seat is 109 above the ground
  const m = side === 'A' ? q => q : mx, h = p.legs.map(l => l[0]), [a, b] = side === 'A' ? [0, 1] : [1, 0], legs = [];
  legs[a] = [h[a], m([236, 906]), m([232, 1008]), 0]; legs[b] = [h[b], m([276, 900]), m([284, 1010]), 0];
  return { ...p, y: 107, legs };
};

/* ---------- moods: eyes [kind, upper lid, lower lid, look sideways, look up or down], brows, the silent mouth, which mouths talk ---------- */
const MOODS = {
  neutral: { eyes: ['dots'], brow: 'soft', rest: 'smile' },
  happy: { eyes: ['dots'], brow: 'soft', rest: 'ee' },
  wild: { eyes: ['big', 0, 0], brow: 'high', rest: 'ee', open: 'big' },
  curious: { eyes: ['big', 0, 0], brow: 'high', rest: 'smile' },
  thinking: { eyes: ['big', 0, 0, -8, -22], brow: 'high', rest: 'flat' },
  sly: { eyes: ['big', 0, .62], brow: 'low', rest: 'smile' },
  smug: { eyes: ['big', .64, .64], brow: 'low', rest: 'smile', open: 'big' },
  waiting: { eyes: ['U'], brow: 'none', rest: 'smile' },
  proud: { eyes: ['squint'], brow: 'soft', rest: 'ee' },
  shock: { eyes: ['big', 0, 0], brow: 'high', rest: 'yell', upset: true },
  worried: { eyes: ['big', 0, 0], brow: 'worry', rest: 'grit', upset: true },
  annoyed: { eyes: ['big', .5, .6], brow: 'worry', rest: 'flat', upset: true },
  angry: { eyes: ['big', .36, .2], brow: 'low', rest: 'grit', upset: true },
  suspicious: { eyes: ['big', .8, .8], brow: 'worry', rest: 'flat' },
  tired: { eyes: ['big', .74, 0, 0, 12], brow: 'none', rest: 'flat', upset: true },
  asleep: { eyes: ['U'], brow: 'none', rest: 'flat' },
  sad: { eyes: ['dots'], brow: 'sad', rest: 'flat', upset: true },
  laugh: { eyes: ['laugh'], brow: 'laugh', rest: 'laugh', always: true },
};
const LOOK = { up: [0, -22], down: [0, 22], back: [-46, 0], viewer: [-22, 2], ahead: [0, 0] };

/* ---------- time: 1.2 | '@2' line 2 starts | '@2:word' | '@2:word+0.2' | '@2.end' | 'end' ---------- */
const clean = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function when(v) {
  if (typeof v === 'number') return v;
  const m = /^(end|@(\d+)(\.end)?(?::(.+?))?)([+-]\d*\.?\d+)?$/.exec(String(v).trim());
  if (!m) throw new Error(`Bad time "${v}". Use seconds, '@2', '@2:word', '@2.end' or 'end', plus an optional +0.2`);
  const off = m[5] ? +m[5] : 0;
  if (m[1] === 'end') return WORDS.end + off;
  const l = WORDS.lines[+m[2] - 1]; if (!l) throw new Error(`"${v}": there is no line ${m[2]}`);
  if (m[3]) return l.end + off;
  if (!m[4]) return l.start + off;
  const w = l.words.find(x => clean(x[0]) === clean(m[4])); if (!w) throw new Error(`"${v}": line ${m[2]} has no word "${m[4]}"`);
  return w[1] + off;
}
const frame = v => Math.max(0, Math.round(when(v) * FPS));
function timing(lines, duration) { // words with no recording: [[who, starts, ends, 'words'], ...]
  return { duration, lines: lines.map(([who, start, end, text]) => {
    const w = text.split(' '), size = w.map(x => clean(x).length + 1.5), all = size.reduce((a, b) => a + b); let t = start;
    return { who, text, start, end, words: w.map((x, i) => [x, t, t += (end - start) * size[i] / all]) };
  }) };
}

/* ---------- where everyone stands ---------- */
function layout(names) { // no place given: spread them out, smaller when there are more
  const n = names.length, slot = W / n, size = Math.min(n === 1 ? 1.08 : 1, (GROUND - H * .17) / 700, Math.pow(slot / 360, .8)), out = {};
  names.forEach((k, i) => { out[k] = { x: n === 2 && W === 720 ? [178, 533][i] : (i + .5) * slot, size }; });
  return out;
}
function shotList() {
  const shots = (SCENE.shots || [{}]).map(s => ({ ...s, f: frame(s.from || 0) })).sort((a, b) => a.f - b.f);
  for (const s of shots) {
    const names = s.show || Object.keys(SCENE.cast || {}), auto = layout(names); s.people = {};
    for (const k of names) {
      const c = (SCENE.cast || {})[k], here = (s.place || {})[k] || {}; if (!c) throw new Error(`shots: "${k}" is not in the cast`);
      const v = here.at ?? c.at ?? auto[k].x, at = Array.isArray(v) ? v : [v, GROUND];
      s.people[k] = { at, size: here.size || c.size || auto[k].size, faces: here.faces || c.faces || (names.length === 1 || at[0] < W / 2 ? 'right' : 'left') };
    }
  }
  return shots;
}
const shotAt = f => { let s = SHOTS[0]; for (const x of SHOTS) if (x.f <= f) s = x; return s; };
function placeAt(name, f) { // position, size, direction, and how far they have walked
  const shot = shotAt(f), base = shot.people[name]; if (!base) return null;
  let { at: [x, y], faces } = base, walk = null;
  for (const b of SHOW[name].beats) {
    if (b.f > f || b.f < shot.f) continue;
    if (b.go === undefined) { faces = b.faces || faces; continue; }
    const to = Array.isArray(b.go) ? b.go : [b.go, y], far = Math.hypot(to[0] - x, to[1] - y), n = Math.max(1, Math.round((b.over || far / 330 / base.size) * FPS)), k = Math.min(1, (f - b.f) / n);
    const ease = k < .1 ? k * k / .18 : k > .9 ? 1 - (1 - k) * (1 - k) / .18 : (k - .05) / .9; // starts and stops softly
    faces = b.faces || (Math.abs(to[0] - x) < 2 ? faces : to[0] > x ? 'right' : 'left');
    walk = k < 1 ? { gone: ease * far / base.size, k, back: !!b.faces && (b.faces === 'right') !== (to[0] > x) } : null;
    x = lerp(x, to[0], ease); y = lerp(y, to[1], ease);
  }
  return { x, y, size: base.size, side: faces === 'left' ? 'B' : 'A', walk };
}
function walking(p, side, w) { // the foot on the ground stays there while the body passes over it
  const face = side === 'A' ? 1 : -1, dir = w.back ? -face : face, reach = 58, cycle = w.gone / (reach * 4), full = Math.min(1, w.k * 9, (1 - w.k) * 9), bob = Math.abs(Math.sin(cycle * 2 * Math.PI)) * 7;
  const swing = Math.cos(cycle * 2 * Math.PI) * 26 * full * dir, sway = (a, s) => [a[0], [a[1][0] + s * .4, a[1][1]], [a[2][0] + s, a[2][1] - Math.abs(s) * .2]];
  const legs = p.legs.map((l, i) => {
    const u = (cycle + i * .5) % 1, down = u < .5, k = down ? u * 2 : u * 2 - 1, x = down ? lerp(reach, -reach, k) : lerp(-reach, reach, smooth(k)), lift = down ? 0 : Math.sin(Math.PI * k) * 34;
    const hip = [l[0][0], l[0][1] - bob * full], end = [lerp(l[2][0], hip[0] + x * dir, full), l[2][1] - lift * full], d = Math.hypot(end[0] - hip[0], end[1] - hip[1]), bend = Math.sqrt(Math.max(0, 113 * 113 - d * d / 4));
    return [hip, mix(l[1], [(hip[0] + end[0]) / 2 + bend * face, (hip[1] + end[1]) / 2], full), end, down ? 0 : lerp(18, -14, k) * full];
  });
  const loose = p.nh[0] === 'rest';
  return { ...p, head: [p.head[0] + 3 * dir * full, p.head[1] - bob * full * .6, p.head[2]], legs, near: loose ? sway(p.near, -swing) : p.near, far: loose ? sway(p.far, swing) : p.far };
}

/* ---------- body: every change of pose dips, snaps, overshoots and settles ---------- */
const blend = (a, b, t) => t < .5 ? mix(a, b, t) : mix(b, a, 1 - t);
function dip(p, dir, k = 1) {
  return { ...p, head: [p.head[0] + dir * 5 * k, p.head[1] + 7 * k, p.head[2] + dir * k],
    legs: p.legs.map(l => [[l[0][0], l[0][1] + 3 * k], [l[1][0] + dir * 6 * k, l[1][1] + 2 * k], l[2], l[3]]) };
}
function shake(p, f, amp) {
  const k = (Math.floor(f / 2) % 2 ? 1 : -1) * amp, s = q => q.map((pt, i) => i ? [pt[0], pt[1] + k * .8] : pt);
  return { ...p, head: [p.head[0] - k * .5, p.head[1] + k, p.head[2] + k * .25], near: s(p.near), far: s(p.far) };
}
const poseOf = (side, b) => b.sit ? seated(POSES[side][b.pose], side) : POSES[side][b.pose];
function acting(beats, side, last) {
  const dir = side === 'A' ? 1 : -1, keys = [[0, poseOf(side, beats[0])]], laughs = [], scolds = [];
  const push = (f, p) => { // keep hand turns under half a circle
    const prev = keys[keys.length - 1]; if (f <= prev[0]) return;
    const near = (h, g) => [h[0], h[1] + 360 * Math.round((g[1] - h[1]) / 360), h[2]];
    keys.push([f, { ...p, nh: near(p.nh, prev[1].nh), fh: near(p.fh, prev[1].fh) }]);
  };
  beats.forEach((b, i) => {
    const next = beats[i + 1] ? beats[i + 1].f : last, to = poseOf(side, b), was = beats[i - 1];
    if (i) {
      const from = poseOf(side, was);
      if (was.pose !== b.pose || was.sit !== b.sit) {
        push(b.f - 6, from); push(b.f - 4, dip(blend(from, to, .15), dir)); push(b.f - 2, dip(blend(from, to, .6), dir, .7));
        const over = mix(to, from, -.09); push(b.f, { ...to, head: [to.head[0], to.head[1] - 5, to.head[2]], near: over.near, far: over.far }); push(b.f + 3, to);
        if (b.pose === 'scold') scolds.push(b.f - 2);
      } else if (was.mood !== b.mood) { push(b.f - 3, to); push(b.f, dip(to, dir, .6)); push(b.f + 4, to); } // same pose, new mood: a small nod
    }
    if (b.pose === 'laugh') { const s = b.f + (i ? 3 : 0); laughs.push([b.f, next]); for (let f = s + (s % 2); f < next - 6; f += 2) push(f, shake(to, f, 2.4)); }
  });
  return { keys, laughs, scolds, dir };
}
function direct(name, index) {
  const last = Math.round(WORDS.duration * FPS), drawn = !!SCENE.cast[name].draw; let sit = !!SCENE.cast[name].sit;
  const beats = (SCENE.beats || []).filter(b => b[0] === name).map(([, t, pose, mood = 'neutral', more = {}]) => {
    if (!drawn && !POSES.A[pose]) throw new Error(`No pose "${pose}". There are: ${Object.keys(POSES.A).join(', ')}. Or add your own under SCENE.poses`);
    if (!MOODS[mood]) throw new Error(`No mood "${mood}". There are: ${Object.keys(MOODS).join(', ')}`);
    if (more.look && !LOOK[more.look]) throw new Error(`No look "${more.look}". There are: ${Object.keys(LOOK).join(', ')}`);
    return { f: frame(t), pose, mood, ...more };
  }).sort((a, b) => a.f - b.f);
  if (!beats.length || beats[0].f > 0) beats.unshift({ f: 0, pose: 'rest', mood: 'neutral' });
  beats.forEach((b, i) => { const was = beats[i - 1]; b.since = was && was.pose === b.pose ? was.since : b.f; if (b.sit === undefined) b.sit = sit; sit = b.sit; }); // sitting lasts until sit: false
  return { index, beats, drawn, mouth: lips(name, beats, last), ...(drawn ? {} : { A: acting(beats, 'A', last), B: acting(beats, 'B', last) }) };
}
const beatAt = (d, f) => { let b = d.beats[0]; for (const x of d.beats) if (x.f - 2 <= f) b = x; return b; };

/* ---------- lips: letters to mouth shapes, changed every two frames ---------- */
const SOUNDS = [[/^(oo|ou|ow|oa|aw|au|o|u|w)/, 'round'], [/^(ai|ay|igh|a|ah)/, 'open'], [/^(ee|ea|ie|e|i|y)/, 'ee'], [/^(m|b|p)/, 'shut'], [/^(sh|ch|th|ng|ck|[^aeiou])/, 'mid']];
function shapes(word) {
  let s = clean(word), out = []; if (s.length > 3) s = s.replace(/e$/, '');
  if (/^\d+$/.test(s)) return ['open', 'mid', 'ee'];
  while (s) { const [re, v] = SOUNDS.find(([x]) => x.test(s)); if (out[out.length - 1] !== v) out.push(v); s = s.slice(re.exec(s)[0].length); }
  return out.length ? out : ['mid'];
}
function lips(who, beats, last) {
  const track = new Array(last + 1).fill(null), d = { beats };
  for (const l of WORDS.lines) if (l.who === who) l.words.forEach(([w, s, e], i) => {
    const a = Math.round(s * FPS), next = l.words[i + 1], stop = next && next[1] - e < .16 ? next[1] : e;
    const z = Math.max(a + 2, Math.round(stop * FPS)), slots = Math.max(1, Math.round((z - a) / 2));
    let v = shapes(w); while (v.length > slots && v.includes('mid')) v.splice(v.indexOf('mid'), 1); // vowels matter most
    for (let f = a; f < z && f <= last; f++) track[f] = v[Math.min(v.length - 1, Math.floor(Math.floor((f - a) / 2) / slots * v.length))];
  });
  return track.map((v, f) => {
    const m = MOODS[beatAt(d, f).mood]; if (!v || m.always) return m.rest;
    if (v === 'round') return f % 4 < 2 ? 'oh' : 'oo';
    if (v === 'shut') return 'smile';
    return m.upset ? { open: 'yell', mid: 'gritmid', ee: 'grit' }[v] : v === 'open' ? m.open || 'wide' : v;
  });
}

/* ---------- eyes: a blink every few seconds, never two people together ---------- */
const shutEyes = e => e[0] === 'big' ? ['big', 1.02, .9] : e[0] === 'dots' ? ['blink'] : e;
function eyesNow(d, f) {
  const b = beatAt(d, f), own = MOODS[b.mood].eyes, look = b.look && LOOK[b.look], e = look && own[0] !== 'laugh' ? ['big', own[0] === 'big' ? own[1] : 0, own[0] === 'big' ? own[2] : 0, ...look] : own;
  if (b.f > 0 && f >= b.f - 4 && f < b.f - 2) return shutEyes(e); // blink into a new pose
  return (f + 20 + d.index * 32) % (71 + d.index * 12) < 3 ? shutEyes(e) : e;
}

/* ---------- people and creatures ---------- */
let copies = 0; // every drawing gets its own ids, so any number can stand in one frame
const alone = svg => { const k = 'c' + copies++ + '-'; return svg.replace(/(id="|url\(#)/g, '$1' + k); };
function person(name, f) {
  const pl = placeAt(name, f), d = SHOW[name]; if (!pl) return null;
  const look = SCENE.cast[name], b = beatAt(d, f), talking = d.mouth[f] !== MOODS[b.mood].rest, { x, y, size, side } = pl;
  const face = { mouth: d.mouth[f], eyes: eyesNow(d, f), brow: MOODS[b.mood].brow };
  if (d.drawn) { // a creature from art.js: 0,0 is where it touches the ground
    const a = f - b.f + 2, tall = b.f && a >= 0 && a < 6 ? [.95, .9, 1.08, 1.1, 1.04, .98][a] : 1, step = pl.walk ? pl.walk.gone / 40 : 0, shiver = b.mood === 'laugh' ? (Math.floor(f / 2) % 2 ? 3 : -3) : 0;
    setSkin(look.skin || 'light');
    const s = { ...look, name, t: f / FPS, f, side, dir: side === 'A' ? 1 : -1, pose: b.pose, mood: b.mood, talking, since: Math.max(0, f - b.since) / FPS, walking: !!pl.walk, face: faceOnly(side, face) };
    return { svg: `<g transform="translate(${r(x)},${r(y - Math.abs(Math.sin(step)) * 16 * size + shiver)}) rotate(${r(Math.sin(step) * 4)}) scale(${r(size * (2 - tall))},${r(size * tall)})">${alone(art(look.draw, s))}</g>`, hands: {}, size };
  }
  const act = d[side]; let p = at(act.keys, f), top = '';
  if (pl.walk) p = walking(p, side, pl.walk);
  p = { ...p, head: [p.head[0], p.head[1] + (talking && Math.floor(f / 4) % 2 ? 1.6 : 0), p.head[2]] }; // the head nods a little while talking
  for (const [a, z] of act.laughs) if (f >= a && f < z)
    top += `<g transform="translate(${r(p.head[0])},0) scale(${act.dir},1)">${tears(f, a + 2, z, 0, p.head[1], 1 + d.index * 3)}</g>${f > a + 4 && f < a + 28 ? laughLines(side, f) : ''}`;
  for (const a of act.scolds) if (f >= a && f < a + 4) top += side === 'A' ? `<g transform="translate(${MIRROR},0) scale(-1,1)">${scoldLines(f - a)}</g>` : scoldLines(f - a);
  const spot = q => [x + (q[0] - HOME[side]) * size, y + (q[1] + p.y - FLOOR) * size], palm = (a, h) => spot([a[2][0] + 34 * Math.cos(h[1] / 57.3), a[2][1] + 34 * Math.sin(h[1] / 57.3)]);
  return { svg: `<g transform="translate(${r(x)},${r(y)}) scale(${r(size)}) translate(${-HOME[side]},${r(p.y - FLOOR)})">${alone(character(side, p, face, look))}${top}</g>`,
    hands: { front: palm(p.far, p.fh), back: palm(p.near, p.nh), head: spot([p.head[0], p.head[1] - 120]) }, size, dir: act.dir };
}

/* ---------- things: props, signs, charts, anything drawn in art.js ---------- */
function thing(o, f, who) {
  if (f < o.a || f >= o.z) return null;
  const a = f - o.a, left = o.z - f, st = o.from ? a : 99, come = o.in || 'pop'; let [x, y] = o.at || [W / 2, H / 2], turn = o.turn || 0, size = o.size || 1, sx = 1, sy = 1, dir = 1;
  if (o.hold) { // sits in someone's hand and goes where it goes; at = nudge
    const [k, h = 'front'] = o.hold.split('.'), q = who[k]; if (!SCENE.cast[k]) throw new Error(`things: hold "${o.hold}", but "${k}" is not in the cast`);
    if (!q || !q.hands[h]) return null; const [dx, dy] = o.at || [0, 0];
    dir = q.dir; x = q.hands[h][0] + dx * q.size * dir; y = q.hands[h][1] + dy * q.size; size *= q.size; turn *= dir;
  }
  if (o.path) { // [[when, x, y, turn, size], ...]
    let q = [o.a, x, y, turn, size];
    for (const [t, ...v] of o.path) { const g = [frame(t), v[0], v[1], v[2] ?? q[3], v[3] ?? q[4]]; if (g[0] <= f) { q = g; continue; } q = mix(q, g, smooth(Math.max(0, (f - q[0]) / Math.max(1, g[0] - q[0])))); break; }
    [, x, y, turn, size] = q;
  }
  if (come === 'pop' && st < 7) sx = sy = [.3, .75, 1.14, 1.08, .97, 1.01, 1][st];
  if (come === 'drop' && st < 5) y -= [620, 430, 250, 100, 0][st];
  if (come === 'drop' && st > 4 && st < 10) [sx, sy] = [[1.16, .8], [1.06, .94], [.95, 1.07], [.98, 1.03], [1.01, .99]][st - 5];
  if ((come === 'left' || come === 'right') && st < 6) x += [1, .55, .22, -.03, -.05, -.02][st] * W * (come === 'left' ? -1 : 1);
  if (left <= 3 && o.out !== 'none' && o.z < Math.round(WORDS.duration * FPS)) sx = sy = [.3, .75, 1.08][left - 1];
  return `<g transform="translate(${r(x)},${r(y)}) rotate(${r(turn)}) scale(${r(size * sx)},${r(size * sy)})">${alone(art(o.art, { ...o, t: a / FPS, f: a, left: left / FPS, dir, W, H }))}</g>`;
}

/* ---------- words on screen ---------- */
const letters = words => words.map(w => w[0]).join(' ').length;
function groupsOf(words, max) { // even groups, no word left alone
  const all = letters(words), room = Math.min(max, all / Math.ceil(all / max) + 4), out = [[]]; let n = 0;
  for (const w of words) { if (n && n + w[0].length > room) { out.push([]); n = 0; } out[out.length - 1].push(w); n += w[0].length + 1; }
  return out;
}
function captions(f) { // hand-lettered, above whoever speaks
  if (SCENE.captions === false) return '';
  const wide = W > 1000, { size = wide ? 50 : 60, y = H * (wide ? .12 : .195), color = INK } = SCENE.captions || {}, t = f / FPS;
  for (const l of WORDS.lines) {
    if (t < l.start - .05 || t > l.end + .45) continue;
    const groups = groupsOf(l.words, wide ? 34 : 26); let g = groups[0]; for (const x of groups) if (x[0][1] - .05 <= t) g = x;
    const rows = wide ? [g] : groupsOf(g, 16);
    const pl = SHOW[l.who] && placeAt(l.who, f), v = viewAt(f), half = Math.max(...rows.map(letters)) * size * .31 + 24, over = pl ? (pl.x - v[0]) * v[2] + W / 2 : W / 2;
    const x = Math.max(half, Math.min(W - half, wide ? over : lerp(W / 2, over, .33))), pop = Math.min(1, .9 + (f - Math.round((g[0][1] - .05) * FPS)) * .05);
    const head = pl ? (pl.y - (SCENE.cast[l.who].tall || 700) * pl.size - v[1]) * v[2] + H / 2 - 30 : H, low = Math.max(size * 1.2 * rows.length + 30, Math.min(y + (rows.length - 1) * size * .6, head)); // never on the speaker's hair
    // words not said yet hold their place but stay hidden, so a punchline is never spoiled
    return put(rows.map((q, i) => `<text y="${i * size * 1.2}" text-anchor="middle" font-family="Marker" font-size="${size}" fill="${hue(color)}">${q.map(w => `<tspan fill-opacity="${w[1] - .05 <= t ? 1 : 0}">${w[0].replace(/&/g, '&amp;').replace(/</g, '&lt;')}</tspan>`).join(' ')}</text>`).join(''), x, low - (rows.length - 1) * size * 1.2, 0, pop);
  }
  return '';
}
const titles = f => TITLES.filter(o => f >= o.a && f < o.z).map(o => put(label(o.text, 0, 0, o.size || 80, o.color || INK), ...(o.at || [W / 2, H * .16]), o.turn || 0, o.from ? [.6, .9, 1.08, 1.03, 1][Math.min(4, f - o.a)] : 1)).join('');

/* ---------- one frame ---------- */
let SHOW = null, SHOTS, THINGS, TITLES;
function prepare() {
  [W, H, GROUND] = FRAMES[SCENE.frame || 'tall']; if (SCENE.ground) GROUND = SCENE.ground;
  if (typeof WORDS === 'undefined' || SCENE.lines) window.WORDS = timing(SCENE.lines || [], SCENE.seconds || 4); // no recording: the lines in the scene, or none
  WORDS.end = WORDS.lines.length ? WORDS.lines[WORDS.lines.length - 1].end : 0;
  if (SCENE.seconds) WORDS.duration = SCENE.seconds;
  for (const [n, p] of Object.entries(SCENE.poses || {})) { // your own poses, drawn facing right
    const base = POSES.A[p.like || 'rest']; if (!base) throw new Error(`poses.${n}: no pose "${p.like}" to start from`);
    addRight(n, { ...base, ...p, torso: { ...base.torso, ...(p.torso || {}) } });
  }
  const last = Math.round(WORDS.duration * FPS), names = Object.keys(SCENE.cast || {}), span = o => ({ ...o, a: frame(o.from || 0), z: o.to === undefined ? last + 9 : frame(o.to) });
  for (const b of SCENE.beats || []) if (!names.includes(b[0])) throw new Error(`beats: "${b[0]}" is not in the cast`);
  SHOTS = shotList(); THINGS = (SCENE.things || []).map(span); TITLES = (SCENE.words || []).map(span);
  SHOW = {}; names.forEach((n, i) => { SHOW[n] = direct(n, i); });
  const marks = [0, last - 1]; // the frames worth looking at
  for (const d of Object.values(SHOW)) for (const b of d.beats) marks.push(b.f - 2, b.f + 6, ...(b.go === undefined ? [] : [b.f + 14]));
  for (const l of WORDS.lines) marks.push(Math.round((l.start + l.end) / 2 * FPS));
  for (const o of [...THINGS, ...TITLES]) marks.push(o.a + 8); for (const s of SHOTS) marks.push(s.f + 1);
  return { W, H, frames: last, marks: [...new Set(marks)].filter(f => f >= 0 && f < last).sort((a, b) => a - b), sounds: (SCENE.sounds || []).map(s => ({ ...s, at: when(s.at || 0) })) };
}
function viewAt(f) { // what the camera frames: [centre x, centre y, zoom], optionally drifting to another over the shot
  const s = shotAt(f), a = s.view || [W / 2, H / 2, 1]; if (!s.to) return a;
  const next = SHOTS[SHOTS.indexOf(s) + 1], n = s.over ? s.over * FPS : (next ? next.f : Math.round(WORDS.duration * FPS)) - s.f;
  return mix(a, s.to, smooth(Math.min(1, (f - s.f) / Math.max(1, n))));
}
function drawFrame(n) {
  if (!SHOW) prepare();
  const f = Math.max(0, Math.min(Math.round(WORDS.duration * FPS) - 1, n)), shot = shotAt(f), v = viewAt(f), who = {}, layers = []; copies = 0;
  if (shot.back) layers.push([-99, alone(art(shot.back, { t: (f - shot.f) / FPS, f: f - shot.f, W, H, ground: GROUND }))]);
  for (const k of Object.keys(SHOW)) { const q = person(k, f); if (q) { who[k] = q; layers.push([SCENE.cast[k].layer || 0, q.svg]); } }
  for (const o of THINGS) { const q = thing(o, f, who); if (q) layers.push([o.layer ?? (o.behind ? -10 : 10), q]); }
  const world = layers.map((q, i) => [...q, i]).sort((a, b) => a[0] - b[0] || a[2] - b[2]).map(q => q[1]).join('');
  return `<g stroke-linecap="round" stroke-linejoin="round"><g transform="translate(${W / 2},${H / 2}) scale(${r(v[2])}) translate(${r(-v[0])},${r(-v[1])})">${world}</g></g>${titles(f)}${captions(f)}`;
}

/* ---------- the paper behind everything ---------- */
const paperOf = n => hue((SHOW && shotAt(n).paper) || SCENE.paper || 'cream');
const paper = (n = 0) => `<defs><filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".011 .016" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .5  0 0 0 0 .4  .5 .3 0 0 -.33"/></filter></defs><rect width="${W}" height="${H}" fill="${paperOf(n)}"/><rect width="${W}" height="${H}" filter="url(#paper)" opacity=".5"/>`;

/* ---------- put it on a page: stage(paperSvg, drawingSvg) gives show(n) ---------- */
function stage(back, front) {
  const info = prepare(); let now = null;
  for (const s of [back, front]) s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  return { info, show(n) { if (paperOf(n) !== now) { now = paperOf(n); back.innerHTML = paper(n); } front.innerHTML = drawFrame(n); } };
}
