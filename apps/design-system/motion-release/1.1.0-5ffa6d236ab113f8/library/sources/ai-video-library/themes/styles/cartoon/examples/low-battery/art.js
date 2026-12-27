ART.phone = s => {
  const on = s.pose === 'plugged', level = on ? grow(s.since, .1, 1.1) : .04, a = s.talking || s.mood === 'wild' ? Math.sin(s.t * 22) * 18 : 0;
  return limb([[-50, -40], [-54, -6]]) + limb([[50, -40], [54, -6]]) + foot(-60, -4, s.dir) + foot(48, -4, s.dir)
    + limb([[-128, -250], [-176, -200 + a], [-168, -130 - a]]) + hand('rest', -168, -130 - a, 90) + limb([[128, -250], [186, -230 - a], on ? [196, -258] : [178, -150 + a]]) + hand(on ? 'fist' : 'rest', on ? 196 : 178, on ? -258 : -150 + a, on ? 0 : 90)
    + round(-128, -500, 256, 462, 40, 'dark') + round(-106, -474, 212, 410, 20, s.skin[0], 4)
    + `<rect x="-90" y="${r(-150)}" width="180" height="56" rx="12" fill="${HUE.white}" stroke="${INK}" stroke-width="5"/><rect x="-83" y="-143" width="${r(12 + 154 * level)}" height="42" rx="7" fill="${level > .3 ? HUE.green : HUE.red}"/>`
    + put(s.face, -4, -330, 0, .92);
};
ART.plug = () => ink('M30,0 C120,10 110,200 210,190', 14) + ink('M30,0 C120,10 110,200 210,190', 6, 'white') + box(-34, -34, 68, 68, 'white') + box(-62, -20, 28, 12, 'grey', 5) + box(-62, 8, 28, 12, 'grey', 5) + put(area('M6,-22 L-14,6 H0 L-6,24 L16,-6 H2Z', 'yellow', 3), 0, 0);
