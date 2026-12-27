/* Editorial Grid helpers. Everything goes on a paused GSAP timeline and is seek-safe. Canvas drawings hang on a tweened
   setter, so they redraw on every seek. Times are seconds, positions are px on a 1080x1920 stage. */
window.EG = (() => {
  const HERE = new URL(".", document.currentScript.src).href;
  // stand-in presenter: a generated, fictional person. Swap in your footage frame, its room plate and its cutout.
  const PHOTO = {
    a: ["assets/presenter-a-full.webp", "assets/presenter-a-room.webp", "assets/presenter-a.webp"],
    b: ["assets/presenter-b-full.webp", "assets/presenter-b-room.webp", "assets/presenter-b.webp"],
    c: ["assets/presenter-c-full.webp", "assets/presenter-c-room.webp", "assets/presenter-c.webp"],
  };
  const src = (p, i) => (PHOTO[p][i].startsWith("assets/") ? HERE + PHOTO[p][i] : new URL(PHOTO[p][i], document.baseURI).href);
  const LIME = "#9bff00", RED = "#ff3342", INK = "#141004";
  const $ = (e) => (typeof e === "string" ? document.querySelector(e) : e);
  const el = (host, cls, css = "", html = "") => { const e = document.createElement("div"); e.className = cls; e.style.cssText = css; e.innerHTML = html; $(host).appendChild(e); return e; };
  const px = (x, y, w, h) => `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;`;
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
  const sm = (x, a, b) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const E = {
    l: (x) => x, o3: (x) => 1 - (1 - x) ** 3, o5: (x) => 1 - (1 - x) ** 5, xo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), i3: (x) => x ** 3,
    io: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), s: (x) => x * x * (3 - 2 * x), back: (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
  };
  const tw = (t, a, b, e = "o5") => E[e](cl((t - a) / (b - a)));
  const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const canvas = (host, css = "", w = 1080, h = 1920) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.style.cssText = `position:absolute;left:0;top:0;${css}`; $(host).appendChild(c); return c.getContext("2d"); };
  // calls draw(localSeconds) on every frame, also when a renderer seeks with events suppressed
  const drive = (tl, at, dur, draw) => { let v = 0; const o = { get t() { return v; }, set t(x) { v = x; draw(x); } }; draw(0); tl.fromTo(o, { t: 0 }, { t: dur, duration: dur, ease: "none" }, at); };
  // values one after another in equal steps: a wobble, a flash
  const steps = (tl, e, prop, vals, dur, at) => vals.forEach((v, i) => i && tl.fromTo(e, { [prop]: vals[i - 1] }, { [prop]: v, duration: dur / (vals.length - 1), ease: "sine.inOut", immediateRender: false }, at + ((i - 1) * dur) / (vals.length - 1)));

  // ---------- set ----------
  function set(host, o = {}) {
    host = $(host); const bg = el(host, "eg-bg"), S = { host, bg }; host.prepend(bg);
    S.room = el(bg, "eg-room", `background-image:url("${src(o.room || "a", 1)}")`); el(bg, "eg-shade");
    S.amber = el(bg, "eg-haze eg-amber"); S.hot = el(bg, "eg-haze eg-hot"); S.lime = el(bg, "eg-haze eg-green"); S.red = el(bg, "eg-haze eg-alert");
    S.bokeh = el(bg, "eg-layer eg-bokeh"); const r = rng(5);
    for (let i = 0; i < 13; i++) { const s = 26 + r() * r() * 100, x = r() < 0.62 ? r() * 300 : 720 + r() * 340; S.bokeh.insertAdjacentHTML("beforeend", `<i style="${px(x, 180 + r() * 1050, s, s)}opacity:${(0.05 + 0.11 * r()).toFixed(3)}"></i>`); }
    S.wall = el(bg, "eg-layer"); S.grid = el(S.wall, "eg-grid"); S.ring = el(S.wall, "eg-ring");
    S.floor = el(el(bg, "eg-3d"), "eg-floor"); S.floor.style.opacity = o.floor ? 1 : 0; if (o.floor) S.wall.style.clipPath = "inset(0px 0px 517px 0px)";
    S.fin = el(host, "eg-finish", "", '<div class="eg-vig"></div><div class="eg-grain"></div>');
    return S;
  }
  // the wall ends where the floor begins, at y 1403
  function floor(tl, S, on, at, d = 0.3) { tl.to(S.floor, { opacity: on ? 1 : 0, duration: d }, at); tl.fromTo(S.wall, { clipPath: `inset(0px 0px ${on ? 0 : 517}px 0px)` }, { clipPath: `inset(0px 0px ${on ? 517 : 0}px 0px)`, duration: d, immediateRender: false }, at); }
  // slow life in the set for the whole piece: haze and bokeh drift, grain jumps 12 times a second
  function live(tl, S, dur) {
    tl.fromTo(S.bokeh, { x: 0, y: 30 }, { x: 34, y: -40, duration: dur, ease: "none" }, 0);
    tl.fromTo(S.amber, { x: -30, scale: 1 }, { x: 40, scale: 1.12, duration: dur, ease: "none" }, 0);
    tl.fromTo(S.room, { scale: 1.02 }, { scale: 1.1, duration: dur, ease: "none" }, 0);
    const g = S.fin.lastChild; drive(tl, 0, dur, (t) => { const i = Math.floor(t * 12 + 1e-6); g.style.transform = `translate(${((i * 97) % 240) - 120}px,${((i * 61) % 240) - 120}px)`; });
  }
  // shock ring that runs through the grid from a hit point
  function ring(tl, S, x, y, at, col = "lime", k = 1) {
    tl.set(S.ring, { "--x": x + "px", "--y": y + "px", "--c": { lime: "190,255,64", red: "255,112,104", warm: "255,232,204" }[col] }, at);
    tl.fromTo(S.ring, { "--r": "0px" }, { "--r": "1700px", duration: 0.85, ease: "none", immediateRender: false }, at);
    tl.fromTo(S.ring, { opacity: 0.95 * k }, { opacity: 0, duration: 0.85, ease: "power1.out", immediateRender: false }, at);
  }
  const scene = (host, z = 1) => { const s = el(host, "eg-scene", `z-index:${z}`); return { el: s, back: el(s, "eg-layer"), who: el(s, "eg-layer"), front: el(s, "eg-layer") }; };

  // ---------- presenter ----------
  // Head top sits at y 803 and head centre at x 537 in every stand-in photo. shot({s, top, cx}) places that head on the stage.
  const HEAD = { top: 803, cx: 537 };
  const shot = (o) => ({ x: o.cx - HEAD.cx * o.s, y: o.top - HEAD.top * o.s, scale: o.s });
  const FULL = { s: 1.34, top: 440, cx: 488 };        // type at y 300 tucks behind the hair
  const LOW = { s: 1.07, top: 742, cx: 552 };         // leaves y 290 to 760 free for a card
  function who(host, p, o = {}) {
    const w = el(host, "eg-who"), out = { el: w, p }, cv = (cls, W, H) => { const c = document.createElement("canvas"); c.width = W; c.height = H; c.className = cls; return c; };
    const sil = cv("eg-sil", 270, 480), cut = new Image(), edge = cv("eg-edge", 540, 960), rims = {};
    for (const k of ["Llime", "Rlime", "Lred", "Rred"]) rims[k] = cv("eg-rim", 540, 960);
    cut.className = "eg-cut";
    cut.onload = () => {
      const x = sil.getContext("2d"); x.filter = "blur(15px)"; x.drawImage(cut, 0, 4, 270, 480); x.filter = "none"; x.globalCompositeOperation = "source-in"; x.fillStyle = "#050302"; x.fillRect(0, 0, 270, 480);
      const inner = (c, dx, blur, col) => {
        const g = c.getContext("2d"); g.drawImage(cut, 0, 0, 540, 960); g.globalCompositeOperation = "destination-out"; g.filter = `blur(${blur}px)`;
        g.drawImage(cut, dx, 0, 540, 960); if (!dx) g.drawImage(cut, 0, 0, 540, 960);
        g.filter = "none"; g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, 540, 960);
      };
      inner(edge, 0, 7, "#0d0906"); inner(rims.Llime, 5, 3, "#7fcf12"); inner(rims.Rlime, -5, 3, "#7fcf12"); inner(rims.Lred, 5, 3, "#f22436"); inner(rims.Rred, -5, 3, "#f22436");
    };
    cut.src = src(p, 2); w.append(sil, cut, edge, ...Object.values(rims)); out.rim = rims;
    if (o.raw) { out.raw = new Image(); out.raw.src = src(p, 0); w.append(out.raw); }
    gsap.set(w, shot(o.shot || FULL)); return out;
  }
  const rim = (tl, w, k, at, v, d = 0.25) => tl.to(w.rim[k], { opacity: v, duration: d, ease: "sine.inOut" }, at);
  // the ungraded frame dissolves into the graded set. Same transform on both, so the person never jumps
  function grade(tl, S, w, at = 0.55, d = 0.4) {
    tl.fromTo(w.raw, { opacity: 1 }, { opacity: 0, duration: d, ease: "sine.inOut" }, at); tl.fromTo(S.fin, { opacity: 0 }, { opacity: 1, duration: d, ease: "sine.inOut" }, at);
    const m = "radial-gradient(circle at 48% 34%, #000 calc(var(--m) - 420px), transparent var(--m))"; S.grid.style.webkitMaskImage = m; S.grid.style.maskImage = m;
    tl.fromTo(S.grid, { "--m": "0px" }, { "--m": "2400px", duration: 0.8, ease: "power2.out" }, at + 0.04); ring(tl, S, 510, 660, at + 0.06, "warm", 0.55);
  }

  // ---------- display type: condensed caps that fill an exact box ----------
  const ADV = { 1: 331, A: 485, B: 479, C: 474, D: 493, E: 412, F: 399, G: 485, H: 499, I: 227, J: 466, K: 472, L: 397, M: 746, N: 498, O: 486, P: 472, Q: 494, R: 477, S: 461, T: 396, U: 474, V: 469, W: 712, X: 484, Y: 446, Z: 410, $: 462, "/": 405, "?": 492, "!": 229, "%": 1057, ",": 236, ".": 229, "+": 355, "-": 311, "'": 214, "\u2019": 232, "\u221e": 572, "&": 520, ":": 242, " ": 200 };
  const CAP = 0.859, TOP = 0.317;                      // Anton: cap height, and the space above the caps, in em
  const adv = (g) => (ADV[g] ?? 494) / 1000;
  const fit = (s, h) => (([...s].reduce((a, g) => a + adv(g) - 0.006, 0.006)) * h) / CAP;      // natural width of s at cap height h
  function word(tl, host, s, [x, y, w, h], o = {}) {
    const fs = h / CAP, k = w / fit(s, h), box = el(host, `eg-word ${o.col || ""}${o.line ? " line" : ""}`, px(x, y, w, h));
    const pad = Math.round(fs * 0.075), clip = el(box, "", `clip-path:inset(-${pad}px -${o.line ? 20 : 14}px)`), L = []; let X = 0;
    for (const g of s) {
      const i = document.createElement("i"); i.innerHTML = `<b style="font-size:${fs}px;transform:translate(${X.toFixed(2)}px,${(-TOP * fs).toFixed(2)}px) scaleX(${k.toFixed(4)})">${g === " " ? "&nbsp;" : g}</b>`;
      clip.append(i); L.push(i); X += (adv(g) - 0.006) * fs * k;
    }
    if (o.at != null && o.punch) { tl.fromTo(box, { scale: 1.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.13, ease: "power2.in" }, o.at); tl.fromTo(clip, { filter: "blur(14px)" }, { filter: "blur(0px)", duration: 0.13, ease: "power2.in" }, o.at); }
    else if (o.at != null) tl.fromTo(L, { y: h * 1.24 }, { y: 0, duration: o.d || 0.52, stagger: o.st ?? 0.018, ease: "expo.out" }, o.at);
    if (o.out != null) tl.to(L, { y: -h * 1.24, duration: 0.18, stagger: 0.006, ease: "power2.in" }, o.out);
    return { el: box, L };
  }
  // one rolling digit. from and to are positions on a repeating 0 to 9 strip: 4 to 24 rolls two full turns and lands on 4
  function reel(tl, host, x, y, w, h, from, to, at, d, o = {}) {
    const fs = h / CAP, pitch = h * 1.24, pad = Math.round(h * 0.03), r = el(host, "eg-reel", px(x, y - pad, w, h + 2 * pad)), s = document.createElement("s");
    s.style.cssText = `width:${w}px;color:${o.color || "#fbf7f2"}`;
    for (let i = 0; i < Math.ceil(to) + 2; i++) s.insertAdjacentHTML("beforeend", `<div style="position:absolute;left:-20px;right:-20px;top:${(i * pitch - TOP * fs + pad).toFixed(1)}px;font-size:${fs}px;line-height:1.505"><span style="display:inline-block;transform:scaleX(${(o.k || 1).toFixed(4)})">${i % 10}</span></div>`);
    r.append(s); tl.fromTo(s, { y: -from * pitch }, { y: -to * pitch, duration: d, ease: o.ease || "power3.out" }, at); return s;
  }

  // ---------- glass, lock, pieces ----------
  // place a tilted element so it LOOKS w px wide and centred on cx, cy while sitting at depth z. Angles in radians.
  const at3 = (e, o) => { const z = o.z || 0, k = (1600 - z) / 1600, d = 180 / Math.PI; return { xPercent: -50, yPercent: -50, x: (o.cx - 540) * k, y: (o.cy - 960) * k, z, scale: (o.w * k) / e.offsetWidth, rotationX: -(o.rx || 0) * d, rotationY: (o.ry || 0) * d, rotation: -(o.rz || 0) * d }; };
  const glass = (host, w, h, html = "", css = "") => el(host, "eg-glass", `width:${w}px;height:${h}px;${css}`, html);
  const MARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M12 2.6 20.4 7.3v9.4L12 21.4 3.6 16.7V7.3z"/><path d="M3.9 7.5 12 12l8.1-4.5M12 12v9.2"/></svg>';   // neutral cube, stands for any product
  const CHECK = '<svg viewBox="0 0 24 24" style="width:.78em;height:.78em" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 13 5 5L20 6"/></svg>';
  const CROSS = '<svg viewBox="0 0 24 24" style="width:.7em;height:.7em" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M5 5l14 14M19 5 5 19"/></svg>';
  function lock(tl, host, x, y, size, at) {
    const o = el(host, "", `position:absolute;left:${x}px;top:${y}px;width:0;height:0;transform:scale(${size / 236})`), r = el(o, "", px(-118, -118, 236, 236) + "border-radius:54px;border:7px solid rgba(255,110,105,.85)");
    const l = el(o, "eg-lock", "", '<svg viewBox="-62 -62 360 360"><defs><linearGradient id="egl" x2="0" y2="1"><stop stop-color="#f0353b"/><stop offset="1" stop-color="#b80f1c"/></linearGradient></defs><rect width="236" height="236" rx="54" fill="url(#egl)" stroke="#ffe1dc" stroke-opacity=".75" stroke-width="3"/><path class="sh" d="M84 116V88a34 34 0 0 1 68 0v28" fill="none" stroke="#fff" stroke-width="20"/><rect x="60" y="110" width="116" height="86" rx="16" fill="#fff"/><circle cx="118" cy="146" r="12" fill="#d9202a"/><path d="M113 146h10v28h-10z" fill="#d9202a"/></svg>');
    tl.fromTo(l, { scale: 2.1, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.16, ease: "power2.in" }, at - 0.16); steps(tl, l, "scale", [1, 1.06, 0.975, 1.012, 1], 0.4, at);
    tl.fromTo(l.querySelector(".sh"), { y: -26 }, { y: 0, duration: 0.06, ease: "power2.in" }, at + 0.03);
    tl.fromTo(r, { scale: 1 }, { scale: 2.1, duration: 0.5, ease: "power2.out" }, at); tl.fromTo(r, { opacity: 0 }, { opacity: 0.9, duration: 0.01 }, at); tl.to(r, { opacity: 0, duration: 0.48, ease: "none" }, at + 0.02);
    return o;
  }
  // segmented progress bar. Tween the returned fill's clipPath from inset(0% 100% 0% 0%) to inset(0% 0% 0% 0%)
  const bar = (host, x, y, w, h, cls = "") => { const i = document.createElement("i"); i.className = cls; el(host, "eg-bar", px(x, y, w, h)).append(i); return i; };
  // hard push through a cut: the blur hides the swap
  function push(tl, A, B, at) {
    tl.fromTo(A, { scale: 1, filter: "blur(0px)" }, { scale: 1.24, filter: "blur(13px)", duration: 0.14, ease: "power2.in", immediateRender: false }, at - 0.14); tl.set(A, { autoAlpha: 0 }, at);
    tl.fromTo(B, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.001 }, at); tl.fromTo(B, { scale: 0.96, filter: "blur(12px)", transformOrigin: "50% 100%" }, { scale: 1, filter: "blur(0px)", duration: 0.5, ease: "expo.out" }, at);
  }

  // ---------- framed portrait: the full shot shrinks into a card, the head stays out of the top ----------
  function frame(sc, w, { x, y, w: W, h: H }) {
    const box = px(x, y, W, H), sh = el(sc.who, "eg-frame-shadow", box), room = el(sc.who, "eg-frame-room", "", `<div style="background-image:url('${src(w.p, 1)}')"></div>`), l1 = el(sc.who, "eg-frame-line", box), cut = el(sc.who, "eg-frame-cut"), l2 = el(sc.who, "eg-frame-line top", box);
    cut.append(w.el); const R = 1080 - x - W, B = 1920 - y - H;
    return { room, cut, fade: [sh, l1, l2], full: "inset(0px 0px 0px 0px round 0px 0px 0px 0px)", clip: `inset(${y}px ${R}px ${B}px ${x}px round 26px 26px 26px 26px)`, clipCut: `inset(0px ${R}px ${B}px ${x}px round 0px 0px 26px 26px)` };
  }
  function pullBack(tl, F, w, to, at, d = 0.42) {
    tl.to(w.el, { ...shot(to), duration: d, ease: "power2.inOut" }, at);
    tl.fromTo(F.cut, { clipPath: F.full }, { clipPath: F.clipCut, duration: d, ease: "power2.inOut" }, at); tl.fromTo(F.room, { clipPath: F.full }, { clipPath: F.clip, duration: d, ease: "power2.inOut" }, at);
    tl.fromTo(F.room, { opacity: 0 }, { opacity: 1, duration: d * 0.7, ease: "sine.inOut" }, at + d * 0.25); tl.fromTo(F.fade, { opacity: 0 }, { opacity: 1, duration: 0.16 }, at + d - 0.08);
  }

  // ========== moves shared by preview.html and the animation pack ==========
  // plan rows in depth behind the speaker; a wave flips them from live to cancelled
  function rows(tl, host, plans, o) {
    const m = "linear-gradient(180deg,transparent 620px,#000 800px,#000 1500px,transparent 1780px)", g = el(el(host, "eg-3d", `-webkit-mask-image:${m};mask-image:${m}`), "", "width:0;height:0;transform-style:preserve-3d");
    gsap.set(g, { x: -24, y: -40, z: -250, rotationX: 23, rotationY: -17, rotation: 2.6 });
    for (let i = 0; i < 9; i++) {
      const [n, p] = plans[i % plans.length], y = 700 - i * 196, far = Math.abs(i - 3.4), c = o.flip + i * 0.1, r = glass(g, 1190, 162, `
        <div class="eg-tile" style="left:30px;top:36px;width:90px;height:90px">${MARK}</div><div class="eg-big" style="position:absolute;left:146px;top:34px;font-size:58px">${n}</div><div class="eg-sub" style="position:absolute;left:147px;top:102px;font-size:34px">${p}</div>
        <div class="eg-anton on" style="position:absolute;right:178px;top:56px;font-size:52px;color:${LIME}">${o.live || "ACTIVE"}</div><div class="eg-anton off" style="position:absolute;right:178px;top:56px;font-size:52px;color:#ff6a68;opacity:0">${o.dead || "CANCELLED"}</div>
        <div class="tg" style="position:absolute;right:32px;top:46px;width:128px;height:70px;border-radius:35px;background:${LIME}"><div class="kn" style="position:absolute;left:65px;top:7px;width:56px;height:56px;border-radius:50%;background:#fff;color:#160b09;font-size:40px"><span class="on" style="position:absolute;inset:0;display:grid;place-items:center">${CHECK}</span><span class="off" style="position:absolute;inset:0;display:grid;place-items:center;opacity:0">${CROSS}</span></div></div>`, "left:-595px;top:-81px;border-radius:34px;");
      if (far > 2) r.style.filter = `blur(${((far - 2) * 2.6).toFixed(1)}px)`;
      const q = (s) => r.querySelectorAll(s), life = o.out + 0.3 - o.at;
      tl.fromTo(r, { x: 1500, opacity: 0 }, { x: 0, opacity: 0.98, duration: 0.6, ease: "expo.out" }, o.at + i * 0.04); tl.fromTo(r, { y }, { y: y + 150 * life, duration: life, ease: "none" }, o.at);
      tl.to(r, { "--k": 1, duration: 0.12 }, c); tl.to(q(".on"), { opacity: 0, duration: 0.07 }, c); tl.to(q(".off"), { opacity: 1, duration: 0.07 }, c + 0.05); tl.to(q(".tg"), { backgroundColor: RED, duration: 0.1 }, c + 0.02); tl.to(q(".kn"), { x: -58, duration: 0.14, ease: "power2.inOut" }, c);
      tl.to(q(".eg-tile"), { opacity: 0.4, duration: 0.1 }, c); steps(tl, r, "rotationX", [0, -24, 7, 0], 0.36, c); tl.to(r, { x: -2100, duration: 0.22, ease: "power2.in" }, o.out + (8 - i) * 0.008);
    }
  }

  // traffic on the grid lines, stopped by a wall that lands at o.hit
  function signals(tl, S, host, o) {
    const at = o.at, hit = o.hit - at, WALL = 792, c = canvas(host), ST = [], r = rng(77); c.canvas.classList.add("eg-glow");
    [1, 2, 3, 3, 9, 10, 11, 11, 12, 12, 13, 14, 14, 15, 16, 17, 13, 2, 18, 15, 19, 20].forEach((row, i) => {
      const gy = (n) => n * 72 + 24, gx = (n) => n * 72 + 36, pts = [[-100, gy(row)]]; let y = row, x = 1 + ((r() * 8) | 0), L = 0;
      for (let k = 0, nj = 1 + ((r() * 2) | 0); k < nj; k++) { pts.push([gx(x), gy(y)]); y = cl(y + (r() < 0.5 ? -1 : 1) * (1 + ((r() * 2) | 0)), y < 5 ? 1 : 9, y < 5 ? 3 : 20); pts.push([gx(x), gy(y)]); x += 3 + ((r() * 3) | 0); }
      pts.push([1200, gy(y)]);
      const seg = pts.slice(1).map((p, k) => { const l = Math.abs(p[0] - pts[k][0]) + Math.abs(p[1] - pts[k][1]), s = { a: pts[k], b: p, s: L, l }; L += l; return s; }).filter((s) => s.l > 0), w = seg.find((s) => s.b[0] >= WALL && s.a[0] < WALL);
      ST.push({ seg, L, sB: w ? w.s + (WALL - w.a[0]) : L, t0: i * 0.034 + r() * 0.05, v: 1650 + r() * 750, w: r() < 0.3 ? 7 : 4.6 });
    });
    const pos = (Q, s) => { for (const g of Q.seg) if (s <= g.s + g.l || g === Q.seg.at(-1)) { const k = cl((s - g.s) / g.l, -1, 1); return [mix(g.a[0], g.b[0], k), mix(g.a[1], g.b[1], k)]; } };
    drive(tl, at, o.out + 0.2 - at, (t) => {
      c.clearRect(0, 0, 1080, 1920); const out = 1 - tw(t, o.out - at, o.out - at + 0.15, "s"); if (out <= 0) return; c.globalAlpha = out; c.lineCap = c.lineJoin = "round";
      for (const Q of ST) {
        let s = (t - Q.t0) * Q.v, halt = 0, dead = 0; if (s <= 0) continue; const hitT = Q.t0 + Q.sB / Q.v;
        if (t > hit) { const a = (hit - Q.t0) * Q.v; if (a < Q.sB) { if (s > Q.sB - 9) { s = Q.sB - 9; halt = t - Math.max(hit, hitT); } } else { s = a + Math.min(t - hit, 0.1) * Q.v * 0.5; dead = t - hit; } }
        s = Math.min(s, Q.L); const live = dead ? 1 - sm(dead, 0, 0.22) : 1 - 0.55 * sm(halt, 0.1, 0.6);
        c.lineWidth = Q.w * 0.62; c.beginPath(); c.moveTo(...Q.seg[0].a); for (const g of Q.seg) { if (g.s > s) break; c.lineTo(...pos(Q, Math.min(s, g.s + g.l))); }
        c.strokeStyle = dead ? `rgba(255,120,110,${0.3 * out * (1 - sm(dead, 0.1, 0.5))})` : `rgba(155,255,0,${(0.42 + 0.1 * live) * out})`; c.stroke();
        const tail = dead ? 0 : 430 * (halt ? 1 - sm(halt, 0, 0.35) * 0.75 : 1), n = 18;
        if (tail > 8) for (let k = 0; k < n; k++) {
          const a = s - (tail * (k + 1)) / n, b = s - (tail * k) / n; if (b < 0) break;
          c.strokeStyle = `rgba(${k < 3 ? 205 : 165},255,${k < 3 ? 120 : 20},${(1 - k / n) ** 1.6 * live * out})`; c.lineWidth = Q.w * (1.25 - (0.5 * k) / n);
          c.beginPath(); c.moveTo(...pos(Q, Math.max(0, a))); for (const g of Q.seg) if (g.s > a && g.s < b) c.lineTo(...g.a); c.lineTo(...pos(Q, b)); c.stroke();
        }
        c.globalAlpha = dead ? out * (1 - sm(dead, 0.1, 0.4)) : out;
        for (const g of Q.seg.slice(1)) {
          if (g.s > s || (g.a[0] > WALL && dead)) continue; const z = Math.max(0, E.back(cl((s - g.s) / Q.v / 0.12)));
          c.fillStyle = "rgba(12,14,6,.9)"; c.strokeStyle = `rgba(175,255,30,${out * (0.65 + 0.35 * live)})`; c.lineWidth = 4; c.beginPath(); c.arc(...g.a, 10 * z, 0, 7); c.fill(); c.stroke();
          c.fillStyle = `rgba(215,255,140,${out * live})`; c.beginPath(); c.arc(...g.a, 4 * z, 0, 7); c.fill();
        }
        c.globalAlpha = out;
        const h = pos(Q, s); c.fillStyle = `rgba(240,255,205,${live * out * (dead ? 1 - sm(dead, 0, 0.12) : 1)})`; c.beginPath(); c.arc(...h, Q.w * 1.45, 0, 7); c.fill();
        if (halt && halt < 0.34) { const q = halt / 0.34, z = E.o3(q); c.strokeStyle = `rgba(255,235,225,${(1 - q) * out})`; c.lineWidth = 3; for (let k = -2; k <= 2; k++) { const a = Math.PI + k * 0.42; c.beginPath(); c.moveTo(h[0] + Math.cos(a) * (14 + 50 * z), h[1] + Math.sin(a) * (14 + 50 * z)); c.lineTo(h[0] + Math.cos(a) * (24 + 66 * z), h[1] + Math.sin(a) * (24 + 66 * z)); c.stroke(); } }
      }
    });
    const dk = el(host, "", px(560, 480, 560, 330) + "background:radial-gradient(closest-side,rgba(14,5,5,.86),rgba(14,5,5,.55) 55%,transparent)"); tl.fromTo(dk, { opacity: 0 }, { opacity: 1, duration: 0.12 }, o.hit - 0.02); tl.to(dk, { opacity: 0, duration: 0.12 }, o.out - 0.02);
    const b = el(el(host, "eg-3d"), "eg-barrier", "margin:-1250px 0 0 -230px"); b.parentNode.after(dk); gsap.set(b, { x: 322, y: 0, z: -150, rotationY: -80 });
    tl.fromTo(b, { clipPath: "inset(0% -120px 100% -120px)" }, { clipPath: "inset(0% -120px 0% -120px)", duration: 0.13, ease: "power2.in" }, o.hit - 0.1);
    tl.fromTo(b, { filter: "brightness(2.6)" }, { filter: "brightness(1)", duration: 0.5, ease: "power2.out" }, o.hit + 0.02); tl.to(b, { opacity: 0, duration: 0.14 }, o.out);
    tl.to(S.red, { opacity: 1, duration: 0.05 }, o.hit); tl.to(S.red, { opacity: 0.62, duration: 0.5 }, o.hit + 0.06); tl.to(S.red, { opacity: 0, duration: 0.16 }, o.out); ring(tl, S, 840, 860, o.hit, "red");
  }

  // rising curve + full figure rolling like an odometer + giant short figure. Pair it with frame() and pullBack()
  function valuation(tl, S, host, o) {
    const at = o.at, hit = o.hit - at, out = o.out ? o.out - at : 99, B0 = 1400, BH = 1070, KA = 6.2, CX = (u) => -140 + u * 1112, CY = (u) => B0 - ((Math.exp(KA * u) - 1) / (Math.exp(KA) - 1)) * BH, c = canvas(host), PT = [], r = rng(9);
    c.canvas.classList.add("eg-glow"); for (let i = 0; i < 90; i++) PT.push({ u: 0.55 + 0.45 * r(), d: r() * 0.9, vx: (r() - 0.5) * 70, vy: -60 - r() * 190, s: 1.6 + r() * 3.2 });
    const T = o.ticks.map(([m, s]) => {
      const y = B0 - m * BH, um = Math.log(m * (Math.exp(KA) - 1) + 1) / KA;
      if (s) { const l = el(host, "eg-label", `left:92px;top:${y + 20}px`, s); let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const q = (lo + hi) / 2; if (E.io(q) < um) lo = q; else hi = q; } tl.fromTo(l, { opacity: 0 }, { opacity: 1, duration: 0.3 }, at + 0.1); tl.to(l, { color: LIME, duration: 0.05 }, at + 0.08 + lo * (hit - 0.08)); if (o.out) tl.to(l, { opacity: 0, duration: 0.1 }, o.out - 0.12); }
      return { y, um };
    });
    drive(tl, at, (o.out || o.end) - at + 0.1, (t) => {
      c.clearRect(0, 0, 1080, 1920); const p = tw(t, 0.08, hit, "io"); if (p <= 0) return; c.globalAlpha = 1 - tw(t, out - 0.12, out, "s"); c.lineCap = c.lineJoin = "round";
      for (const { y, um } of T) {
        const on = sm(p, um - 0.01, um + 0.03); c.setLineDash([3, 13]); c.lineWidth = 3; c.strokeStyle = `rgba(255,240,224,${0.42 * tw(t, 0.05, 0.4, "s")})`; c.beginPath(); c.moveTo(92, y); c.lineTo(CX(um), y); c.stroke(); c.setLineDash([]);
        if (on > 0) { c.fillStyle = "#120d08"; c.strokeStyle = LIME; c.lineWidth = 5; c.beginPath(); c.arc(CX(um), y, Math.max(0, 13 * E.back(on)), 0, 7); c.fill(); c.stroke(); }
      }
      const P = []; for (let i = 0; i <= 140; i++) { const u = (i / 140) * p; P.push([CX(u), CY(u)]); }
      const h = P.at(-1), g = c.createLinearGradient(0, 320, 0, B0); g.addColorStop(0, "rgba(155,255,0,.42)"); g.addColorStop(1, "rgba(155,255,0,.03)");
      c.save(); c.beginPath(); c.moveTo(P[0][0], B0); P.forEach((q) => c.lineTo(...q)); c.lineTo(h[0], B0); c.closePath(); c.fillStyle = g; c.fill(); c.clip(); c.strokeStyle = "rgba(190,255,80,.20)"; c.lineWidth = 2; for (let x = 0; x < 1000; x += 24) { c.beginPath(); c.moveTo(x, 300); c.lineTo(x, B0); c.stroke(); } c.restore();
      c.beginPath(); P.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); for (const [w, col] of [[26, "rgba(155,255,0,.30)"], [11, LIME], [3.4, "rgba(240,255,210,.9)"]]) { c.strokeStyle = col; c.lineWidth = w; c.stroke(); }
      c.fillStyle = "#fff"; c.beginPath(); c.arc(...h, 14, 0, 7); c.fill(); c.strokeStyle = "rgba(190,255,60,.8)"; c.lineWidth = 4; c.beginPath(); c.arc(...h, 27 * (1 + 0.25 * Math.sin(t * 14)), 0, 7); c.stroke();
      for (const q of PT) { const a = t - 0.25 - q.d, u = Math.min(q.u, p); if (a < 0 || a > 0.95 || q.u > p + 0.25) continue; c.fillStyle = `rgba(${q.s > 3 ? "255,205,130" : "185,255,60"},${(1 - a / 0.95) * 0.9})`; c.beginPath(); c.arc(CX(u) + q.vx * a, CY(u) + q.vy * a, q.s, 0, 7); c.fill(); }
    });
    // short figure, 408 px tall
    const big = el(host, "eg-layer", "transform-origin:482px 634px"), h = 408, d = (adv("0") * h) / CAP, a = fit(o.pre, h), z = fit(o.suf, h); let x = 482 - (a + d + z + 12) / 2;
    word(tl, big, o.pre, [x, 430, a, h]); x += a + 6; reel(tl, big, x, 430, d, h, 3, 20 + +o.digit, at + 0.1, hit - 0.1, { ease: "power2.out" }).parentNode.style.filter = "drop-shadow(0 0 22px rgba(255,238,220,.2))"; x += d + 6; word(tl, big, o.suf, [x, 430, z, h], { col: "lime" });
    tl.fromTo(big, { y: 150, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, ease: "expo.out" }, at + 0.1); tl.fromTo(big, { scale: 1.075 }, { scale: 1, duration: 0.42, ease: "expo.out", immediateRender: false }, o.hit);
    // full figure, digits lock from left to right in lime
    const f = el(host, "eg-layer"), H = 92, f2 = H / CAP, W = (g) => (g === "," ? 0.236 * 1.3 : g === "$" ? 0.462 * 1.06 : 0.494 * 1.02) * f2, k = 826 / [...o.full].reduce((s, g) => s + W(g), 0); let X = 88, n = 0;
    for (const g of o.full) {
      const w = W(g) * k;
      if (/\d/.test(g)) { const q = reel(tl, f, X, 292, w, H, 1, 20 + +g + (n % 3) * 10, at + 0.12, hit - 0.12 + n * 0.02, { k, ease: "power1.out", color: "#fff8f0" }); tl.to(q, { color: LIME, duration: 0.05 }, o.hit + n * 0.02); tl.to(q, { color: "#fff8f0", duration: 0.5 }, o.hit + 0.3 + n * 0.02); n++; }
      else el(f, "eg-anton", `position:absolute;left:${X}px;top:${292 - TOP * f2}px;font-size:${f2}px;line-height:1.505;transform-origin:0 0;transform:scaleX(${k});color:${g === "$" ? "#fff" : "rgba(255,248,240,.75)"}`, g);
      X += w;
    }
    tl.fromTo(f, { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, ease: "expo.out" }, at + 0.14); if (o.out) tl.to([big, f], { scale: 1.5, opacity: 0, duration: 0.16, ease: "power2.in" }, o.out - 0.16);
    tl.to(S.hot, { opacity: 0.75, duration: 0.5 }, at + 0.1); tl.to(S.lime, { opacity: 0.75, duration: 0.7 }, at + 0.5); ring(tl, S, 482, 640, o.hit, "lime"); floor(tl, S, 1, at);
  }

  // price behind the head + billing card that gets paid, then blocked anyway. Use with the LOW shot
  function tier(tl, S, sc, w, o) {
    const at = o.at, x = o.blockAt; word(tl, sc.back, o.price, [84, 296, 560, 212], { at: at + 0.02 }); word(tl, sc.back, o.per, [668, 296, 330, 212], { col: "lime", at: at + 0.16, st: 0.03 });
    const g = glass(el(sc.back, "eg-3d"), 1240, 418, `<div class="eg-tile" style="left:48px;top:46px;width:150px;height:150px">${MARK}</div><div class="eg-big" style="position:absolute;left:232px;top:58px;font-size:84px">${o.plan}</div><div class="eg-sub" style="position:absolute;left:234px;top:148px;font-size:50px">${o.sub}</div>
      <div class="eg-pill p1" style="right:52px;top:62px;width:292px;height:116px;font-size:74px">${o.paid}${CHECK}</div><div class="eg-pill red p2" style="right:52px;top:62px;width:292px;height:116px;font-size:74px">${o.blocked}</div>`, "border-radius:44px"), q = (s) => g.querySelector(s);
    const b1 = bar(g, 52, 262, 1136, 98), b2 = document.createElement("i"); b2.className = "red"; b1.parentNode.append(b2); gsap.set(b2, { opacity: 0 });
    const P = (v) => at3(g, { z: -30, cx: 540, cy: 664, w: 910, rx: -0.1, ry: -0.2, rz: 0.012, ...v });
    tl.fromTo(g, { ...P({ cy: 1180, ry: -0.75 }), opacity: 0 }, { ...P(), opacity: 1, duration: 0.58, ease: "expo.out" }, at + 0.02); tl.to(g, { rotationY: -5, duration: o.end - at - 0.6, ease: "none" }, at + 0.6);
    tl.fromTo(b1, { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: o.paidAt + 0.2 - at, ease: "power2.inOut" }, at + 0.2); tl.fromTo(q(".p1"), { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.34, ease: "back.out(2.2)" }, o.paidAt);
    tl.to(q(".p1"), { opacity: 0, duration: 0.03 }, x - 0.06); tl.fromTo(q(".p2"), { scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.14, ease: "power2.in" }, x - 0.06); tl.to(g, { "--k": 1, duration: 0.12 }, x); tl.to(b1, { opacity: 0, duration: 0.1 }, x); tl.to(b2, { opacity: 1, duration: 0.1 }, x);
    steps(tl, g, "rotationX", [5.7, 13, 3, 7, 5.7], 0.42, x); tl.to(q(".eg-tile"), { opacity: 0, duration: 0.08 }, x); lock(tl, sc.back, 172, 600, 122, x + 0.08);
    tl.to(S.red, { opacity: 1, duration: 0.06 }, x); tl.to(S.red, { opacity: 0.66, duration: 0.5 }, x + 0.08); ring(tl, S, 540, 650, x, "red");
    rim(tl, w, "Llime", o.paidAt, 0.6); rim(tl, w, "Rlime", o.paidAt, 0.5); rim(tl, w, "Llime", x, 0, 0.08); rim(tl, w, "Rlime", x, 0, 0.08); rim(tl, w, "Rred", x, 1, 0.08); rim(tl, w, "Lred", x, 0.45, 0.08);
  }

  // radar over the other names, then the camera pushes in for the close. Starts on the LOW shot, ends on FULL
  function radar(tl, S, sc, w, o) {
    const at = o.at, C = [540, 960], N = [[200, 700], [276, 446], [804, 446], [880, 700]], c = canvas(sc.back, "filter:drop-shadow(0 0 12px rgba(140,240,0,.35))"), sw = o.askAt + 0.25 - at, end = o.follow - at;
    const sweep = (t) => mix(-3.3, 0.1, tw(t, 0.05, sw, "s")) + Math.max(0, t - sw) * 0.5;
    drive(tl, at, end + 0.05, (t) => {
      c.clearRect(0, 0, 1080, 1920); const a = tw(t, 0, 0.6, "xo"), A = sweep(t); c.globalAlpha = sm(a, 0, 0.5) * (1 - tw(t, end - 0.2, end, "s")); c.lineCap = "round";
      for (let i = 1; i <= 4; i++) { c.strokeStyle = `rgba(200,255,120,${0.2 + 0.05 * i})`; c.lineWidth = 3; c.beginPath(); c.arc(...C, 170 * i * mix(0.7, 1, a), 0, 7); c.stroke(); }
      for (let i = 0; i < 24; i++) { const q = (i * Math.PI) / 12; c.strokeStyle = `rgba(200,255,120,${i % 2 ? 0.08 : 0.16})`; c.lineWidth = 2; c.beginPath(); c.moveTo(C[0] + Math.cos(q) * 170, C[1] + Math.sin(q) * 170); c.lineTo(C[0] + Math.cos(q) * 690, C[1] + Math.sin(q) * 690); c.stroke(); }
      for (let i = 0; i < 44; i++) { const q = A - i * 0.026; c.fillStyle = `rgba(155,255,0,${0.2 * (1 - i / 44) ** 1.5})`; c.beginPath(); c.moveTo(...C); c.arc(...C, 690, q - 0.028, q); c.closePath(); c.fill(); }
      c.strokeStyle = LIME; c.lineWidth = 6; c.beginPath(); c.moveTo(...C); c.lineTo(C[0] + Math.cos(A) * 690, C[1] + Math.sin(A) * 690); c.stroke();
    });
    o.nodes.forEach((n, i) => {
      const [x, y] = N[i], p = el(sc.back, "eg-pill", px(x - 128, y - 54, 256, 108) + "font-size:64px;background:rgba(34,28,22,.90);color:#fff;box-shadow:0 0 44px rgba(140,240,0,0), inset 0 0 0 3px rgba(255,246,236,.6)", n), q = Math.atan2(y - C[1], x - C[0]); let t = 0; while (t < 4 && sweep(t) < q) t += 0.01;
      tl.fromTo(p, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(1.8)" }, at + 0.02 + i * 0.03); tl.to(p, { backgroundColor: LIME, color: INK, boxShadow: "0 0 44px rgba(140,240,0,.55), inset 0 0 0 3px rgba(155,255,0,1)", duration: 0.06 }, at + t);
      steps(tl, p, "scale", [1, 1.18, 1], 0.3, at + Math.max(t, 0.42)); tl.to(p, { opacity: 0, duration: 0.14, ease: "power2.in" }, o.follow - 0.18);
    });
    word(tl, sc.back, o.ask, [352, 560, 376, 176], { at: o.askAt, out: o.follow - 0.16 }); ring(tl, S, 540, 650, o.askAt + 0.08, "lime", 0.7);
    tl.to(w.el, { ...shot(FULL), duration: 0.46, ease: "power2.inOut" }, o.follow - 0.12);
    word(tl, sc.back, o.close[0], [72, 296, 500, 238], { at: o.follow - 0.02 }); word(tl, sc.back, o.close[1], [602, 296, 406, 238], { col: "lime", at: o.follow + 0.3 });
    const u = el(sc.back, "", px(72, 556, 936, 13) + "border-radius:7px;background:var(--eg-lime);transform-origin:0 50%;box-shadow:0 0 26px rgba(140,240,0,.6)"); tl.fromTo(u, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power2.inOut" }, o.follow + 0.5);
    ring(tl, S, 480, 430, o.follow + 0.42, "lime"); tl.to(S.lime, { opacity: 0.9, duration: 0.5 }, o.follow + 0.3); rim(tl, w, "Rlime", o.follow + 0.3, 0.9, 0.4); rim(tl, w, "Llime", o.follow + 0.3, 0.5, 0.4);
  }

  return { PHOTO, src, LIME, RED, INK, MARK, CHECK, CROSS, FULL, LOW, $, el, px, cl, mix, sm, E, tw, rng, canvas, drive, steps, set, floor, live, ring, scene, shot, who, rim, grade, word, fit, reel, at3, glass, lock, bar, push, frame, pullBack, rows, signals, valuation, tier, radar };
})();
