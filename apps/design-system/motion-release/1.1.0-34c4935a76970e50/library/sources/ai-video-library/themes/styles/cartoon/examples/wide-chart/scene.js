// One person explains a number. 16:9. The lines have no recording yet, so the times are written here.
var SCENE = {
  frame: 'wide', seconds: 7.5,
  cast: { noor: { shirt: 'purple', top: 'bun', skin: 'brown', glasses: true, at: 250, size: .78, faces: 'right' } },
  lines: [['noor', .3, 2.2, 'One percent better each day.'], ['noor', 2.7, 4.2, 'After a month? Meh.'], ['noor', 4.7, 6.4, 'After a year? Thirty-seven times!']],
  beats: [
    ['noor', 0, 'rest', 'happy'], ['noor', '@1:better', 'show', 'curious'], ['noor', '@2:Meh', 'shrug', 'waiting'],
    ['noor', '@3:Thirty-seven', 'cheer', 'wild'],
  ],
  captions: { y: 70 },
  things: [
    { art: 'chart', at: [830, 640], steps: [['day 1', 1, '@1'], ['month 1', 1.35, '@2'], ['year 1', 37, '@3:year']] },
  ],
};
