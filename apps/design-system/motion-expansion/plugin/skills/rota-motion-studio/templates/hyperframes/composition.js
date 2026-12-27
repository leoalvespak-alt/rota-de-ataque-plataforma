const duration = Number(document.querySelector('#main').dataset.duration);
const timeline = gsap.timeline({paused: true});
// This makes the entire time range seekable before any animated element is added.
timeline.to({clock: 0}, {clock: duration, duration, ease: 'none'}, 0);
window.__timelines = {main: timeline};
