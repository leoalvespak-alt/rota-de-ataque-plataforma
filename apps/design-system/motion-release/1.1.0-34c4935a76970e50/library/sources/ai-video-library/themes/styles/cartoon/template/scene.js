// Who is there, what they do and when. Every field: guide/scene.md.
var SCENE = {
  frame: 'tall', // tall 9:16 | wide 16:9 | square
  cast: {
    ana: { shirt: 'teal', top: 'bob', skin: 'tan' },
  },
  // No recording yet: who, starts, ends, words. For a real recording, add audio.m4a and a words.js (guide/scene.md).
  seconds: 4.5,
  lines: [['ana', .5, 1.9, 'Is this thing on?'], ['ana', 2.7, 3.5, 'Oh. Hello!']],
  // [who, when, pose, mood, { more }]
  beats: [
    ['ana', 0, 'phone', 'curious'],
    ['ana', '@1.end+0.2', 'phone', 'suspicious', { look: 'down' }],
    ['ana', '@2', 'phone', 'shock', { look: 'viewer' }],
    ['ana', '@2:Hello', 'wave', 'happy'],
  ],
  // drawn in art.js
  things: [{ art: 'mic', hold: 'ana', to: '@2:Hello-0.1' }],
};
