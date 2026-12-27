// A thing gets every field written on it in scene.js, plus t. when() turns '@2' into seconds.
ART.chart = s => ink('M-330,-430 V0 H350', 7) + s.steps.map(([name, x, at], i) => {
  const k = grow(s.t, when(at) + .1, .5), h = (24 + x / 37 * 350) * k, left = -270 + i * 205;
  return k ? box(left, -h, 130, h, ['sky', 'teal', 'yellow'][i]) + label(name, left + 65, 46, 34) + (k > .5 ? label((x > 2 ? count(1, x, k) : x) + 'x', left + 65, -h - 20, 46) : '') : '';
}).join('');
