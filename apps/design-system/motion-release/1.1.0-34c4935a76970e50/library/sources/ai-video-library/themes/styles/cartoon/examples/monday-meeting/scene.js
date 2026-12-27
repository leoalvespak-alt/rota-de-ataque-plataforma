// Four people, a talking email, a narrator, a place, three shots.
var SCENE = {
  cast: {
    boss: { shirt: 'red', top: 'tuft', skin: 'light', chest: 'tie', size: .78, at: 128, faces: 'right' },
    kim: { shirt: 'yellow', top: 'bun', skin: 'tan', size: .54, at: 372, faces: 'left', sit: true },
    bo: { shirt: 'blue', top: 'beanie', skin: 'dark', size: .54, at: 508, faces: 'left', sit: true },
    lee: { shirt: 'green', top: 'bob', skin: 'brown', size: .54, at: 644, faces: 'left', sit: true, glasses: true },
    email: { draw: 'envelope', at: [236, 976], size: .5, skin: ['#f3efe7', '#d5cec1', '#fbf8f2'], tall: 230, faces: 'right', layer: 20 },
  },
  shots: [
    { from: 0, back: 'office', show: ['boss', 'kim', 'bo', 'lee'], place: { boss: { at: -130 } } },
    { from: '@2-0.1', back: 'office', show: ['boss', 'kim', 'bo', 'lee'] },
    { from: '@4-0.35', back: 'wall', show: ['kim', 'bo', 'lee', 'email'], view: [430, 900, 1.38] },
    { from: '@6-0.15', back: 'office' },
  ],
  beats: [
    ['boss', .5, 'rest', 'happy', { go: 128 }],
    ['boss', '@2', 'cheer', 'wild'],
    ['boss', '@3', 'show', 'proud'],
    ['boss', '@6', 'cheer', 'wild'],
    ['kim', 0, 'type', 'waiting'], ['kim', '@2:Thanks', 'type', 'curious'], ['kim', '@3:email', 'facepalm', 'annoyed'], ['kim', '@4+0.1', 'type', 'shock'], ['kim', '@6:Great', 'slump', 'tired'],
    ['bo', 0, 'type', 'asleep'], ['bo', '@2:team+0.3', 'type', 'suspicious'], ['bo', '@4+0.2', 'type', 'curious'], ['bo', '@5', 'think', 'tired'], ['bo', '@6:everyone', 'slump', 'tired'],
    ['lee', 0, 'phone', 'neutral'], ['lee', '@3:email', 'phone', 'shock'], ['lee', '@4+0.15', 'type', 'curious'], ['lee', '@6:meeting', 'slump', 'sad'],
    ['email', '@4-0.3', 'hop', 'annoyed'], ['email', '@4:Friday', 'point', 'angry'], ['email', '@6', 'rest', 'sad'],
  ],
  things: [
    { art: 'table', at: [485, 975] },
    { art: 'stool', at: [372, 1059], behind: true }, { art: 'stool', at: [508, 1059], behind: true }, { art: 'stool', at: [644, 1059], behind: true },
  ],
};
