/* Warm Documentary moves. Every move takes (tl, scene, at, options) and is safe to seek. 110 BPM: one beat is WD.P seconds.
   The photos are generated and show nobody real: replace them with your own graded footage. */
const WD = (() => {
  const HERE = new URL(".", document.currentScript.src).href, P = 60 / 110;
  const PHOTO = { hall: "assets/hall.webp", hallOrange: "assets/hall-orange.webp", robot: "assets/robot.webp", robotOrange: "assets/robot-orange.webp", speaker: "assets/speaker.webp", plate: "assets/plate.webp" };
  const src = (k) => (PHOTO[k] ? HERE + PHOTO[k] : new URL(k, document.baseURI).href);
  const el = (p, cls = "", css = "", html = "") => { const e = document.createElement("div"); e.className = cls; e.style.cssText = css; e.innerHTML = html; p.appendChild(e); return e; };
  const $ = (q) => (typeof q === "string" ? document.querySelector(q) : q);

  /** A shot or a card. ground: "" footage, "orange", "paper". Visible from a to b. */
  function scene(tl, root, a, b, ground = "") {
    const s = el($(root), "wd-scene " + ground);
    if (a <= 0) s.style.opacity = 1; else tl.set(s, { opacity: 1 }, a);
    if (b !== undefined) tl.set(s, { opacity: 0 }, b);
    return s;
  }
  const photo = (s, k, css = "") => el(s, "wd-photo", `background-image:url("${src(k)}");${css}`);

  /** Two-font caption: "does *the dishes*" sets the starred words in bold sans, the rest in italic serif.
      times: one start per word, or a number for an even gap. until: when it leaves. */
  function cap(tl, s, text, { at = 0, y = 1180, times = 0.17, until, still = false } = {}) {
    const c = el(s, "wd-cap", `top:${y - 90}px`); let bold = false;
    text.split(" ").forEach((w, i) => {
      if (w.startsWith("*")) bold = true;
      const sp = document.createElement("span"), t = Array.isArray(times) ? times[i] : at + i * times; sp.className = bold ? "wd-b" : "wd-i"; sp.textContent = w.replace(/\*/g, ""); c.appendChild(sp);
      if (still) sp.style.opacity = 1;
      else if (bold) tl.fromTo(sp, { opacity: 0, scale: 1.45 }, { opacity: 1, scale: 1, duration: 0.16, ease: "power3.out" }, t);
      else tl.fromTo(sp, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.16, ease: "power2.out" }, t);
      if (w.endsWith("*")) bold = false;
    });
    if (still && at <= 0) c.style.opacity = 1; else tl.set(c, { opacity: 1 }, at);
    if (until !== undefined) tl.set(c, { opacity: 0 }, until);
    return c;
  }
  const tag = (s, text, y = 1450) => el(s, "wd-tag", `top:${y}px`, text);
  const shake = (tl, c, at) => tl.fromTo(c, { x: 0 }, { keyframes: { x: [0, -22, 18, -12, 8, 0] }, duration: 0.3, ease: "none", immediateRender: false }, at);

  /** The cut: the new shot lands big and soft, then settles. from: "left", "right", "up" or "" */
  function punch(tl, e, at, from = "", hold = 2) {
    const d = { left: { x: -70 }, right: { x: 70 }, up: { y: 70 } }[from] || {};
    tl.fromTo(e, { scale: 1.18, x: 0, y: 0, ...d, filter: "blur(9px)" }, { scale: 1.05, x: 0, y: 0, filter: "blur(0px)", duration: 0.24, ease: "expo.out", immediateRender: at <= 0 }, at);
    tl.to(e, { scale: 1.05 + 0.018 * hold, duration: hold, ease: "none" }, at + 0.24);
  }
  /** Speed up into the next cut. */
  const crash = (tl, e, at, dur = 0.34, to = 2.3) => tl.to(e, { scale: to, filter: "blur(14px)", duration: dur, ease: "power3.in" }, at);

  /** Tape rewind: colour split and sliding strips. Give the footage under it reversed playback. */
  function rewind(tl, s, k, at, dur) {
    const c = document.createElement("canvas"); c.width = 540; c.height = 960; c.style.cssText = "position:absolute;inset:0;width:1080px;height:1920px"; s.appendChild(c);
    const g = c.getContext("2d"), im = new Image(), rnd = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }; let last = 0, loaded = false; im.onload = () => { loaded = true; draw(last); }; im.src = src(k);
    const tint = ["#f00", "#0f0", "#00f"].map((col) => [col, document.createElement("canvas")]); let ready = false;
    function draw(u) {
      last = u; if (!loaded) return;
      if (!ready) { tint.forEach(([col, q]) => { q.width = 540; q.height = 960; const h = q.getContext("2d"); h.drawImage(im, 0, 0, 540, 960); h.globalCompositeOperation = "multiply"; h.fillStyle = col; h.fillRect(0, 0, 540, 960); }); ready = true; }
      const f = Math.floor(u * dur * 30), z = 1.12 - 0.08 * u, dy = -((u * 90) % 60);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.fillStyle = "#000"; g.fillRect(0, 0, 540, 960); g.globalCompositeOperation = "lighter";
      tint.forEach(([, q], i) => g.drawImage(q, 270 - 270 * z + (i - 1) * -(8 + 5 * Math.sin(f * 1.7)), 480 - 480 * z + dy, 540 * z, 960 * z + 60));
      g.globalCompositeOperation = "source-over";
      for (let i = 0; i < 6; i++) { const n = Math.floor(f / 2) * 7 + i, y = Math.floor(rnd(n) * 860), h = 14 + Math.floor(rnd(n + 50) * 60); g.drawImage(c, 0, y, 540, h, Math.round((rnd(n + 90) - 0.5) * 90), y, 540, h); }
    }
    const o = { u: 0 }; tl.fromTo(o, { u: 0 }, { u: 1, duration: dur, ease: "none", onUpdate: () => draw(o.u) }, at); return c;
  }

  /** One worker, then the camera flies back to all of them. origin: where the one is, in percent. */
  function pullOut(tl, e, at, { hold = 0.45, dur = 0.62, from = 3.1, origin = "49% 64%" } = {}) {
    e.style.transformOrigin = origin;
    tl.fromTo(e, { scale: from }, { scale: from * 0.97, duration: hold, ease: "none", immediateRender: at <= 0 }, at);
    tl.to(e, { scale: 1.02, duration: dur, ease: "power4.inOut" }, at + hold);
    tl.fromTo(e, { filter: "blur(0px)" }, { keyframes: { filter: ["blur(0px)", "blur(13px)", "blur(0px)"] }, duration: dur, ease: "none", immediateRender: false }, at + hold);
  }

  /** The room freezes and dims, one spot turns orange, then the orange spreads on the beats and lets go. */
  function wave(tl, s, { at = 0, x = 530, y = 820, r0 = 150, steps = [[1.5, 380], [2.5, 620], [3.5, 2100]], dimAt = 0.45, out } = {}) {
    const dim = el(s, "wd-photo", "background:#0b0906;opacity:0"), o = photo(s, "hallOrange", `clip-path:circle(0px at ${x}px ${y}px)`), ring = el(s, "", `position:absolute;left:${x}px;top:${y}px;width:0;height:0;border-radius:50%;box-shadow:0 0 0 7px rgba(255,205,140,.95),0 0 26px 8px rgba(255,150,60,.55);opacity:0`);
    const q = { r: 0 }, draw = () => { o.style.clipPath = `circle(${q.r}px at ${x}px ${y}px)`; ring.style.cssText += `;left:${x - q.r}px;top:${y - q.r}px;width:${2 * q.r}px;height:${2 * q.r}px`; };
    tl.to(dim, { opacity: 0.62, duration: 0.15 }, at + dimAt); tl.set(ring, { opacity: 1 }, at + dimAt); tl.fromTo(q, { r: 0 }, { r: r0, duration: 0.3, ease: "back.out(2)", onUpdate: draw }, at + dimAt);
    steps.forEach(([t, r]) => tl.to(q, { r, duration: 0.42, ease: "power3.out", onUpdate: draw }, at + t));
    if (out) tl.to([dim, o, ring], { opacity: 0, duration: 0.35 }, at + out);
  }

  /** An orange band runs up the room. */
  function sweep(tl, s, at, dur = 1.05) {
    const o = photo(s, "hallOrange"), q = { u: -0.35 }, draw = () => { const a = 100 - q.u * 100; o.style.webkitMaskImage = o.style.maskImage = `linear-gradient(180deg,transparent ${a - 6}%,#000 ${a}%,#000 ${a + 38}%,transparent ${a + 62}%)`; };
    draw(); tl.fromTo(q, { u: -0.05 }, { u: 1.7, duration: dur, ease: "power2.out", onUpdate: draw }, at);
  }

  /** Day flips to night on the word. */
  function night(tl, s, at) {
    const n = el(s, "wd-photo", "background:#0b1c46;mix-blend-mode:multiply;opacity:0"), b = el(s, "wd-photo", "background:linear-gradient(#16357a,#050b1e);mix-blend-mode:soft-light;opacity:0");
    tl.to(n, { opacity: 0.66, duration: 0.12, ease: "power2.out" }, at); tl.to(b, { opacity: 1, duration: 0.12 }, at);
  }

  /** A real sentence from a document, marked word by word as it is read. words: [text, second] pairs, then the rest unmarked. */
  function readQuote(tl, s, at, { words, rest = "", source = "" }) {
    const q = el(s, "wd-quote", "", words.map(([w]) => `<mark>${w}</mark>`).join(" ") + " " + rest + `<small>${source}</small>`);
    tl.fromTo(q, { y: 90, rotation: -2 }, { y: 0, rotation: 0, duration: 0.4, ease: "back.out(1.6)" }, at);
    q.querySelectorAll("mark").forEach((m, i) => tl.fromTo(m, { backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%", duration: 0.16, ease: "none" }, words[i][1]));
  }

  /** A square of 400 dots folds around one circle, then each dot takes its colour. */
  function gridToOne(tl, s, at, { fold = 0.38, core = 0.55, glow = 1.1, top = 560 } = {}) {
    const N = 400, NS = "http://www.w3.org/2000/svg", v = document.createElementNS(NS, "svg"); v.setAttribute("viewBox", "0 0 840 840"); v.setAttribute("class", "wd-svg"); v.style.cssText = `left:120px;top:${top}px;width:840px;height:840px`; s.appendChild(v);
    const g = document.createElementNS(NS, "g"), mk = (p, x, y, r, f) => { const c = document.createElementNS(NS, "circle"); Object.entries({ cx: x, cy: y, r, fill: f }).forEach(([k, z]) => c.setAttribute(k, z)); p.appendChild(c); return c; }; v.appendChild(g);
    const ord = Array.from({ length: N }, (_, i) => i).sort((a, b) => Math.hypot((a % 20) - 9.5, ((a / 20) | 0) - 9.5) - Math.hypot((b % 20) - 9.5, ((b / 20) | 0) - 9.5));
    ord.forEach((i, r) => { const c = mk(g, (i % 20) * 42 + 21, ((i / 20) | 0) * 42 + 21, 11, "#b9b0a0"), an = r * 2.39996, ra = 205 + Math.pow(r / N, 0.6) * 215;
      tl.fromTo(c, { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.16, ease: "power2.out" }, at + r * 0.0004);
      tl.to(c, { attr: { cx: 420 + ra * Math.cos(an), cy: 420 + ra * Math.sin(an), r: 8 }, duration: 0.42, ease: "back.inOut(1.4)" }, at + fold + r * 0.0003); tl.to(c, { fill: "#ff6b1a", duration: 0.08 }, at + glow + r * 0.0007); });
    const k = mk(v, 420, 420, 150, "#ff6b1a"); tl.fromTo(k, { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.4, ease: "back.out(2.4)" }, at + core); tl.to(k, { scale: 1.14, duration: 0.1, yoyo: true, repeat: 1 }, at + glow);
    tl.fromTo(g, { rotation: 0, transformOrigin: "50% 50%" }, { rotation: 26, duration: 1.2, ease: "power1.in" }, at + fold + 0.05);
  }

  /** Nine good, one bad. bad: when the last one lands. */
  function nineOfTen(tl, s, at, { bad = 0.95, total = 10, wrong = 1, step = 0.06 } = {}) {
    const w = el(s, "wd-plates"); for (let i = 0; i < total; i++) { const x = i >= total - wrong, d = el(w, "", `background-image:url("${src("plate")}")`, x ? "<i></i>" : ""); tl.fromTo(d, { scale: 0, rotation: -50 }, { scale: 1, rotation: x ? 14 : 0, y: x ? 20 : 0, duration: 0.3, ease: "back.out(2)" }, x ? at + bad : at + 0.04 + i * step); }
  }

  /** A document comes up, a lens looks through it, it is not there, the document drops. */
  function searchDrop(tl, s, at, { html, img, drop = 1.8 }) {
    const d = img ? el(s, "wd-doc", `padding:0;background:url("${src(img)}") top/cover`) : el(s, "wd-doc", "", html), l = el(s, "wd-lens");
    tl.fromTo(d, { y: 1300, rotation: 9 }, { y: 0, rotation: -1.5, duration: 0.45, ease: "back.out(1.3)" }, at);
    tl.fromTo(l, { x: 700, y: 640, scale: 0 }, { scale: 1, duration: 0.2 }, at + 0.45); tl.to(l, { keyframes: { x: [700, 170, 640, 200, 660], y: [640, 680, 820, 960, 1080] }, duration: drop - 0.65, ease: "none" }, at + 0.62); tl.to(l, { scale: 0, duration: 0.14 }, at + drop);
    tl.to(d, { y: 1700, rotation: 24, duration: 0.55, ease: "power2.in" }, at + drop);
  }

  /** Someone's own words: a photo or clip card springs in, then jumps closer when they speak. */
  function speakerCard(tl, s, at, { photo: k = "speaker", speaks = 0.9 } = {}) {
    const c = el(s, "wd-card", `background-image:url("${src(k)}")`);
    tl.fromTo(c, { y: 700, scale: 0.35, rotation: -9 }, { y: 0, scale: 0.94, rotation: 0, duration: 0.5, ease: "back.out(1.5)" }, at); tl.fromTo(c, { scale: 1.06 }, { scale: 1, duration: 0.24, ease: "expo.out", immediateRender: false }, at + speaks); return c;
  }

  /** A drawn ring, then a tick. */
  function tick(tl, s, at, { mark = 0.6, top = 680 } = {}) {
    const w = el(s, "", "", `<svg class="wd-svg" viewBox="0 0 700 420" style="left:170px;top:${top}px;width:740px"><path d="M60 220C50 70 640 10 655 195C665 385 90 440 58 245" stroke-width="11" pathLength="1" stroke-dasharray="1.02" stroke-dashoffset="1.02" fill="none" stroke="#ff6b1a" stroke-linecap="round"/><path d="M235 215L325 305L480 115" stroke-width="30" pathLength="1" stroke-dasharray="1.05" stroke-dashoffset="1.05" fill="none" stroke="#ff6b1a" stroke-linecap="round" stroke-linejoin="round"/></svg>`), [a, b] = w.querySelectorAll("path");
    tl.to(a, { strokeDashoffset: 0, duration: 0.45, ease: "power2.inOut" }, at + 0.05); tl.to(b, { strokeDashoffset: 0, duration: 0.26, ease: "power2.out" }, at + mark);
  }
  return { P, PHOTO, src, el, scene, photo, cap, tag, shake, punch, crash, rewind, pullOut, wave, sweep, night, readQuote, gridToOne, nineOfTen, searchDrop, speakerCard, tick };
})();
