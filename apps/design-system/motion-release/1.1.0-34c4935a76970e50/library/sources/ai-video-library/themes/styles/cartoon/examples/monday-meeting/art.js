// s has: t (seconds), side, dir (1 right, -1 left), pose, mood, talking, since (seconds in this pose), face (ready to place)
ART.wall = s => flat(`M-400,${s.ground - 26} H1120 V1700 H-400Z`, '#cfc6b4') + ink(`M-400,${s.ground - 26} H1120`, 5, 'dark');
ART.office = s => ART.wall(s)
  + round(285, 440, 390, 235, 10, 'white', 6) + label('URGENT', 480, 545, 74, 'red') + label('(not really)', 480, 610, 34, 'grey')
  + oval(140, 430, 46, 46, 'white', 6) + ink('M140,430 V400 M140,430 H118', 6);
ART.table = () => box(-235, 34, 24, 110, darker('wood')) + box(211, 34, 24, 110, darker('wood')) + box(-255, 0, 510, 36, 'wood');
ART.stool = () => box(-34, 0, 12, 60, darker('wood'), 5) + box(22, 0, 12, 60, darker('wood'), 5) + box(-44, -8, 88, 16, 'wood', 5);
ART.tie = () => area('M-9,-74 L9,-74 L6,-56 L15,20 L0,40 L-15,20 L-6,-56Z', 'dark', 5);
ART.envelope = s => {
  const cross = s.pose === 'point';
  return limb([[-40, -34], [-44, -4]]) + limb([[40, -34], [36, -4]]) + foot(-46, -4, s.dir) + foot(34, -4, s.dir)
    + box(-125, -215, 250, 182, 'white') + ink('M-122,-212 L0,-128 L122,-212', 5, 'grey')
    + limb([[-122, -120], [-168, -96], cross ? [-205, -150] : [-160, -52]]) + hand(cross ? 'point' : 'fist', cross ? -205 : -160, cross ? -150 : -52, cross ? 215 : 100)
    + limb([[122, -120], [166, -96], [128, -66]]) + hand('hip', 128, -66, 160)
    + put(s.face, -4, -122, 0, .92);
};
