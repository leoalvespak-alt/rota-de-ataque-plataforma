// Nobody speaks and there are no people: a phone with a face finds a charger. Square, 6 seconds.
var SCENE = {
  frame: 'square', seconds: 6, captions: false,
  cast: { phone: { draw: 'phone', skin: ['#bcd9e4', '#8fb4c2', '#fbf8f2'], at: 230, size: 1, faces: 'right' } },
  beats: [
    ['phone', 0, 'empty', 'tired'],
    ['phone', 1.5, 'empty', 'shock'],
    ['phone', 2, 'empty', 'wild', { go: 575 }],
    ['phone', 3.6, 'plugged', 'waiting'],
    ['phone', 4.9, 'plugged', 'laugh'],
  ],
  things: [{ art: 'plug', at: [770, 640], from: 1.2, in: 'drop' }],
  words: [{ text: '1%', from: 0, to: 3.6, at: [480, 150], size: 120, color: 'red' }, { text: '100%', from: 4.9, at: [480, 150], size: 120, color: 'green' }],
};
