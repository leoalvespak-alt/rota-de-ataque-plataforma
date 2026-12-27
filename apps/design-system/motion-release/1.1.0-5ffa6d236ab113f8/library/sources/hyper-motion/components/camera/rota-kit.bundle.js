"use strict";
var RotaKit = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // library/sources/hyper-motion/components/camera/camera.mjs
  var camera_exports = {};
  __export(camera_exports, {
    cameraPath: () => cameraPath,
    clamp: () => clamp,
    createCamera: () => createCamera,
    drift: () => drift,
    kick: () => kick,
    land: () => land,
    lookAt: () => lookAt,
    mix: () => mix,
    mountCamera: () => mountCamera,
    rectIn: () => rectIn,
    smooth: () => smooth,
    travel: () => travel
  });
  var clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  var mix = (a, b, k) => a + (b - a) * k;
  var smooth = (u) => {
    const k = clamp(u);
    return k * k * (3 - 2 * k);
  };
  function lookAt(rect, view, { fill = 0.8, least = 0, most = Infinity } = {}) {
    if (!(rect.w > 0 && rect.h > 0)) throw new Error("camera: a thing to look at has no size");
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, zoom: clamp(Math.min(view.w * fill / rect.w, view.h * fill / rect.h), least, most) };
  }
  function travel(a, b, k, pull = 0.1) {
    const pose = { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), zoom: mix(a.zoom, b.zoom, k) * (1 - pull * Math.sin(Math.PI * k)) };
    if (a.roll !== void 0 || b.roll !== void 0) pose.roll = mix(a.roll ?? 0, b.roll ?? 0, k);
    return pose;
  }
  var land = (u) => smooth(1 - (1 - clamp(u)) ** 2);
  function cameraPath(stops, { pull = 0.1, end } = {}) {
    if (!Array.isArray(stops) || !stops.length) throw new Error("camera: a path needs at least one stop");
    const way = stops.map((stop, i) => {
      if (!Number.isFinite(stop.at)) throw new Error(`camera: stop ${i + 1} has no time`);
      if (i && stop.at <= stops[i - 1].at) throw new Error(`camera: stop ${i + 1} is not after stop ${i}`);
      const gap = i ? stop.at - stops[i - 1].at : 0, cut = Boolean(i && stop.cut);
      return {
        ...stop,
        cut,
        move: i && !cut ? clamp(stop.move ?? Math.min(gap * 0.7, 1.2), 0.05, gap) : 0,
        settle: cut ? Math.max(stop.settle ?? 0.35, 0) : 0,
        dip: cut ? stop.dip ?? 0.05 : 0,
        push: stop.push ?? (cut ? 0.015 : 0)
      };
    });
    way.forEach((stop, i) => {
      const next = way[i + 1];
      stop.until = next ? next.at - next.move : end ?? stop.at + 2;
      if (!(stop.until > stop.at)) stop.push = 0;
    });
    const held = (stop, l) => {
      const wide = stop.dip && stop.settle ? 1 - stop.dip * (1 - land((l - stop.at) / stop.settle)) : 1;
      const close = stop.push ? 1 + stop.push * smooth((l - stop.at) / (stop.until - stop.at)) : 1;
      return { ...stop.pose, zoom: stop.pose.zoom * wide * close };
    };
    const at = (l) => {
      let i = way.findIndex((stop) => l < stop.at);
      if (i < 0) return held(way.at(-1), l);
      if (i === 0) return { ...way[0].pose };
      const to = way[i], from = way[i - 1];
      if (to.cut || l <= from.until) return held(from, l);
      return travel(held(from, from.until), to.pose, smooth((l - (to.at - to.move)) / to.move), to.pull ?? pull);
    };
    at.cuts = way.filter((stop) => stop.cut).map((stop) => stop.at);
    at.landing = (l) => {
      const stop = way.findLast((item) => item.at <= l);
      return stop?.cut && stop.settle ? 1 - land((l - stop.at) / stop.settle) : 0;
    };
    const whole = way.reduce((sum, stop) => sum + stop.move, 0);
    at.back = (u) => {
      if (u >= 1) return { ...way[0].pose };
      let left = clamp(u) * whole;
      for (let i = way.length - 1; i > 0; i--) {
        if (!way[i].move) {
          if (left <= 0) return { ...way[i].pose };
          continue;
        }
        if (left <= way[i].move || i === 1) return travel(way[i].pose, way[i - 1].pose, clamp(left / way[i].move), way[i].pull ?? pull);
        left -= way[i].move;
      }
      return { ...way[0].pose };
    };
    return at;
  }
  function kick(l, hits, decay = 0.3) {
    let most = 0;
    for (const hit of hits ?? []) {
      const u = (l - hit) / decay;
      if (u > 0 && u < 1) most = Math.max(most, Math.sin(Math.PI * (1 - (1 - u) ** 2.5)) ** 2);
    }
    return most;
  }
  function drift(l, { amount = 0, rate = 0.35, seed = 1 } = {}) {
    if (!amount) return { x: 0, y: 0, roll: 0 };
    const wave = (n, f) => Math.sin(l * rate * f * 2 * Math.PI + seed * n * 1.7);
    return {
      x: (wave(1, 1) * 0.6 + wave(2, 2.3) * 0.3 + wave(3, 4.1) * 0.1) * amount,
      y: (wave(4, 0.8) * 0.6 + wave(5, 1.9) * 0.3 + wave(6, 3.7) * 0.1) * amount * 0.8,
      roll: (wave(7, 0.6) * 0.7 + wave(8, 1.7) * 0.3) * amount * 6e-4
    };
  }
  function createCamera({ view, eye, stops, hits = [], punch = 0.04, decay = 0.3, life, blur = 25e-4, flash = 6, pull, duration, rewind = 0 } = {}) {
    if (!(view?.w > 0 && view?.h > 0)) throw new Error("camera: the view needs a size");
    if (rewind && !(duration > rewind)) throw new Error("camera: a rewind needs the camera's duration, and less of it than the whole");
    const centre = eye ?? { x: view.w / 2, y: view.h / 2 }, way = cameraPath(stops, { pull, end: rewind ? duration - rewind : duration });
    const back = rewind ? duration - rewind : Infinity;
    if (rewind && stops.at(-1).at > back) throw new Error(`camera: the last stop (${stops.at(-1).at} s) is after the rewind begins (${back} s)`);
    const bare = (l) => {
      const pose = l <= back ? way(l) : way.back(smooth((l - back) / rewind)), hand = drift(l, life);
      return { x: pose.x, y: pose.y, zoom: pose.zoom * (1 + punch * kick(l, hits, decay)), roll: (pose.roll ?? 0) * Math.PI / 180 + hand.roll, shift: { x: hand.x, y: hand.y } };
    };
    const seen = (state, x, y) => {
      const c = Math.cos(state.roll), s = Math.sin(state.roll), dx = (x - state.x) * state.zoom, dy = (y - state.y) * state.zoom;
      return [centre.x + state.shift.x + dx * c - dy * s, centre.y + state.shift.y + dx * s + dy * c];
    };
    const at = (l) => {
      const state = bare(l), dt = 1 / 240, cut = (a, b) => l <= back && way.cuts.some((moment) => moment > a && moment <= b);
      const t0 = cut(l - dt, l) ? l : l - dt, t1 = cut(l, l + dt) ? l : l + dt;
      const [x0, y0] = seen(bare(t0), state.x + view.w / 2 / state.zoom, state.y + view.h / 2 / state.zoom);
      const [x1, y1] = seen(bare(t1), state.x + view.w / 2 / state.zoom, state.y + view.h / 2 / state.zoom);
      const speed = t1 > t0 ? Math.hypot(x1 - x0, y1 - y0) / (t1 - t0) : 0;
      return { ...state, speed, blur: speed * blur + (l <= back ? flash * way.landing(l) ** 2 / state.zoom : 0) };
    };
    const css = (state, px = (value) => `${value.toFixed(3)}px`) => `translate(${px(centre.x + state.shift.x)},${px(centre.y + state.shift.y)}) rotate(${state.roll.toFixed(6)}rad) scale(${state.zoom.toFixed(5)}) translate(${px(-state.x)},${px(-state.y)})`;
    return { at, css, seen, eye: centre };
  }
  function rectIn(world, node) {
    let x = 0, y = 0;
    for (let step = node; step && step !== world; step = step.offsetParent) {
      x += step.offsetLeft;
      y += step.offsetTop;
    }
    return { x, y, w: node.offsetWidth, h: node.offsetHeight };
  }
  function mountCamera(world, { width, height, duration, stops, least = 0.2, most = 8, ...rest }) {
    if (!world) throw new Error("camera: no world to look at");
    if (!(duration > 0)) throw new Error("camera: the camera needs a duration");
    const view = { w: width, h: height }, named = [...world.querySelectorAll("[data-cam]")];
    const rectOf = (look) => {
      if (look === "all") {
        if (!named.length) return { x: 0, y: 0, w: world.offsetWidth || width, h: world.offsetHeight || height };
        const all = named.map((node) => rectIn(world, node));
        const x0 = Math.min(...all.map((r) => r.x)), y0 = Math.min(...all.map((r) => r.y));
        return { x: x0, y: y0, w: Math.max(...all.map((r) => r.x + r.w)) - x0, h: Math.max(...all.map((r) => r.y + r.h)) - y0 };
      }
      if (typeof look === "string") {
        const node = named.find((item) => item.dataset.cam === look);
        if (!node) throw new Error(`camera: nothing on the page has data-cam="${look}" (there ${named.length ? `are ${named.map((item) => item.dataset.cam).join(", ")}` : "is none"})`);
        return rectIn(world, node);
      }
      return look?.nodeType === 1 ? rectIn(world, look) : look;
    };
    const posed = stops.map((stop, i) => {
      const pose = stop.look === void 0 ? { x: stop.x, y: stop.y, zoom: stop.zoom ?? 1 } : lookAt(rectOf(stop.look), view, { fill: stop.fill ?? 0.8, least, most });
      if (stop.look !== void 0 && stop.zoom !== void 0) pose.zoom = stop.zoom;
      if (![pose.x, pose.y, pose.zoom].every(Number.isFinite)) throw new Error(`camera: stop ${i + 1} says neither what to look at nor a pose`);
      return { at: stop.at, move: stop.move, pull: stop.pull, cut: stop.cut, settle: stop.settle, dip: stop.dip, push: stop.push, pose: { ...pose, roll: stop.roll ?? 0 } };
    });
    const camera = createCamera({ view, stops: posed, duration, ...rest });
    Object.assign(world.style, { transformOrigin: "0 0", willChange: "transform" });
    const draw = (l) => {
      const state = camera.at(l);
      world.style.transform = camera.css(state);
      world.style.filter = state.blur > 0.4 ? `blur(${Math.min(state.blur, 16).toFixed(2)}px)` : "none";
      return state;
    };
    const attach = (timeline, start = 0) => {
      let now = 0;
      const clock = { time(value) {
        if (value === void 0) return now;
        now = clamp(value, 0, duration);
        draw(now);
      } };
      timeline.to(clock, { time: duration, duration, ease: "none" }, start);
      draw(0);
      return timeline;
    };
    draw(0);
    return { draw, at: camera.at, seen: camera.seen, attach };
  }
  return __toCommonJS(camera_exports);
})();
