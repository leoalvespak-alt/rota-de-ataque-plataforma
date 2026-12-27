/* Cobalt Grid motion kit. Everything adds seek-safe tweens to a paused GSAP timeline.
   Curves were fitted to the reference frame by frame (fit error under 0.5% of travel). Drawn placeholders live in cg-art.js. */
window.CG = (() => {
  const $ = (e) => (typeof e === "string" ? document.querySelector(e) : e);

  /* ---------- easing ---------- */
  const bez = (x1, y1, x2, y2) => {
    const f = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
    return (p) => {
      if (p <= 0) return 0; if (p >= 1) return 1;
      let lo = 0, hi = 1, t = p;
      for (let i = 0; i < 26; i++) { f(x1, x2, t) < p ? (lo = t) : (hi = t); t = (lo + hi) / 2; }
      return f(y1, y2, t);
    };
  };
  const E = {
    open: bez(.28, .14, .02, .98),     // first-frame pull-out 1.35x -> 1x, 0.65s
    punch: bez(.24, .46, .35, 1),      // speaker 1.25x -> 1x, 0.69s
    push: bez(.28, .20, .84, 1),       // speaker 1x -> 1.25x, 0.64s
    card: bez(.18, .21, .06, .95),     // card opening, 0.73s
    grow: bez(.22, .75, .43, .95),     // discs and ringed circles, 0.39s
    lift: bez(.18, 1, .64, .98),       // object rising into place, 0.68s
    fly: bez(.19, 1, .67, .98),        // object falling back from the lens, 0.39s
    recede: bez(.52, .10, .53, .85),   // old object shrinking away, 0.22s
    crowd: bez(.25, .42, .20, 1),      // team rising, 1.0s
    unfold: bez(.26, .12, 0, 1),       // photo opening from its centre line, 0.64s
    rollIn: bez(.17, .27, .13, 1),     // 0.58s
    rollOut: bez(.64, .27, .22, .48),  // 0.27s
    pop: bez(.19, .70, .37, .94),      // small icon pop, 0.26s
    ring: bez(.21, .27, .25, .86),     // ring sweep, 1.15s
  };

  /* directional motion blur: words move at constant speed, so the blur is constant until they land */
  const defs = () => {
    if (document.getElementById("cgDefs")) return;
    const d = document.createElement("div");
    d.id = "cgDefs"; d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    d.innerHTML = `<svg width="0" height="0"><filter id="cgBlurY" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="0 3"/></filter>
      <filter id="cgBlurX" x="-12%" y="-5%" width="124%" height="110%"><feGaussianBlur stdDeviation="3 0"/></filter></svg>`;
    document.body.appendChild(d);
  };

  /* ---------- captions ---------- */
  const TRAVEL = 50;                    // px: rise from below and slide from the left both cover 50px
  const anim = {
    /** hero caps: straight-line rise with a fade; lands dead, no ease and no overshoot */
    rise(tl, el, at, d = .2) {
      tl.fromTo(el, { y: TRAVEL, opacity: 0 }, { y: 0, opacity: 1, duration: d, ease: "none" }, at);
      tl.set(el, { filter: "url(#cgBlurY)" }, at); tl.set(el, { filter: "none" }, at + d);
    },
    /** small words: straight-line slide from the left with a fade */
    slide(tl, el, at, d = .17) {
      tl.fromTo(el, { x: -TRAVEL, opacity: 0 }, { x: 0, opacity: 1, duration: d, ease: "none" }, at);
      tl.set(el, { filter: "url(#cgBlurX)" }, at); tl.set(el, { filter: "none" }, at + d);
    },
    /** letters grow off the baseline one frame apart, overshoot about 8% and settle */
    trail(tl, el, at, d = .36, stagger = 1 / 30) {
      const ch = [...el.querySelectorAll(".cg-ch")];
      tl.fromTo(ch, { scale: 0 }, { scale: 1, duration: d, ease: "back.out(1.45)", stagger }, at);
      tl.fromTo(ch, { opacity: 0 }, { opacity: 1, duration: .05, ease: "none", stagger }, at);
    },
  };
  const SIZE = { s: 72, l: 72, b: 96, h: 120 };
  /** captions(tl, host, lines, { f, out })
      lines: [{ base, left | right | cx, words: [{ t, at, in, k, f, size, gap, d, ls }] }]
      base = baseline y · k = s|l|b|h (type role) · f = white|ink|blue|sky|flip · in = rise|slide|trail · d = entrance length
      Time each word so it starts when the one before it lands. */
  const captions = (tl, host, lines, o = {}) => {
    defs(); host = $(host);
    return lines.map((L) => {
      const ln = document.createElement("div"); ln.className = "cg-line";
      const big = Math.max(...L.words.map((w) => w.size || SIZE[w.k || "s"]));
      ln.style.top = (L.base - .8638 * big) + "px";
      if (L.left !== undefined) ln.style.left = L.left + "px";
      else if (L.right !== undefined) ln.style.right = (1080 - L.right) + "px";
      else { ln.style.left = ((L.cx === undefined ? 540 : L.cx) - 1000) + "px"; ln.style.width = "2000px"; ln.style.justifyContent = "center"; }
      host.appendChild(ln);
      L.words.forEach((w, i) => {
        const s = document.createElement("span"), size = w.size || SIZE[w.k || "s"], mode = w.in || "rise";
        s.className = `cg-w ${w.k || "s"} f-${w.f || o.f || "white"}`; s.style.fontSize = size + "px";
        if (w.ls !== undefined) s.style.letterSpacing = w.ls + "em";
        if (i) s.style.marginLeft = (w.gap !== undefined ? w.gap : Math.round(size * .165)) + "px";
        if (mode === "trail") [...w.t].forEach((c) => { const x = document.createElement("span"); x.className = "cg-ch"; x.textContent = c; s.appendChild(x); });
        else s.textContent = w.t;
        ln.appendChild(s); anim[mode](tl, s, w.at, w.d, w.stagger);
      });
      if (o.out !== undefined) tl.set(ln, { opacity: 0 }, o.out);   // captions leave on a hard cut
      return ln;
    });
  };

  /* ---------- grounds ---------- */
  let uid = 0;
  const grid = (color, { x0 = 155, y0 = 264, dx = 128, dy = 116, nx = 7, ny = 13, l = 66, r = 1032, t = 150, b = 1800 } = {}) => {
    const id = "cgG" + ++uid, w = 1.8; let s = "";
    for (let i = 0; i < nx; i++) s += `<rect x="${x0 + i * dx}" y="${t}" width="${w}" height="${b - t}" fill="url(#${id}v)"/>`;
    for (let i = 0; i < ny; i++) s += `<rect x="${l}" y="${y0 + i * dy}" width="${r - l}" height="${w}" fill="url(#${id}h)"/>`;
    const st = (a) => `<stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="${a}" stop-color="${color}"/><stop offset="${1 - a}" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>`;
    return `<svg class="cg-abs" style="inset:0" width="1080" height="1920"><defs>
      <linearGradient id="${id}v" gradientUnits="userSpaceOnUse" x1="0" y1="${t}" x2="0" y2="${b}">${st(.06)}</linearGradient>
      <linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="${l}" y1="0" x2="${r}" y2="0">${st(.08)}</linearGradient></defs>${s}</svg>`;
  };
  /** paper(tl, host, { deco: "arcs" | "ring" | "glyphs" | null, at, dur, glyph }) */
  const paper = (tl, host, { deco = null, at = 0, dur = 3, glyph = "$" } = {}) => {
    host = $(host); host.classList.add("cg-paper");
    if (deco === "ring") {
      // the band is traced from the reference; only its visible length is animated, so the cut end stays square
      host.insertAdjacentHTML("beforeend", `<svg class="cg-abs" style="inset:0" width="1080" height="1920"><path class="cg-ringc" d="M1080 2024C1029 2008 871 1971 773 1930C675 1889 577 1839 491 1777C405 1715 323 1641 259 1557C195 1474 142 1376 107 1276C72 1177 55 1067 50 961C44 856 56 747 74 642C92 537 123 433 158 333C194 232 238 134 286 39C334 -57 419 -193 446 -240" pathLength="1000" fill="none" stroke="var(--cg-ring)" stroke-width="180" stroke-dasharray="1000 1000"/></svg>`);
      tl.fromTo(host.querySelector(".cg-ringc"), { strokeDashoffset: 862 }, { strokeDashoffset: 80, duration: 1.15, ease: E.ring }, at);
    }
    if (deco === "glyphs") {
      const g1 = (x, y, r, s, c) => `<div class="cg-abs cg-gl" style="left:${x}px;top:${y}px;width:0;height:0"><b style="position:absolute;transform:translate(-50%,-50%) rotate(${r}deg);font-size:${s}px;line-height:1;color:${c};filter:blur(6px)">${glyph}</b></div>`;
      host.insertAdjacentHTML("beforeend", `<div class="cg-layer cg-shade"></div>${g1(190, 104, 24, 372, "#b1b3b0")}${g1(1018, 1752, -44, 620, "#abada9")}`);
      const g = host.querySelectorAll(".cg-gl");
      tl.fromTo(g[0], { x: 0, y: 0, rotation: 0 }, { x: 20 * dur, y: 50 * dur, rotation: 3 * dur, duration: dur, ease: "none" }, at);
      tl.fromTo(g[1], { x: 0, y: 0, rotation: 0 }, { x: -24 * dur, y: -33 * dur, rotation: -3 * dur, duration: dur, ease: "none" }, at);
    }
    host.insertAdjacentHTML("beforeend", grid("#cfd1ce"));
    if (deco === "arcs") {
      // one diamond per arc, turning about the arc's centre at 11.6 deg/s
      const arcs = [[1261, -33, 447, 167.8], [-29, 1955, 448, -8]], rad = Math.PI / 180;
      host.insertAdjacentHTML("beforeend", `<svg class="cg-abs" style="inset:0" width="1080" height="1920" fill="none">${arcs.map(([x, y, r, a]) => `<circle cx="${x}" cy="${y}" r="${r}" stroke="#20221f" stroke-width="2.4"/><g class="cg-orb"><path d="M-29 0L0-16L29 0L0 16Z" fill="#20221f" transform="translate(${x + r * Math.cos(a * rad)} ${y + r * Math.sin(a * rad)}) rotate(-8)"/></g>`).join("")}</svg>`);
      host.querySelectorAll(".cg-orb").forEach((g, i) => tl.fromTo(g, { rotation: 0, svgOrigin: `${arcs[i][0]} ${arcs[i][1]}` }, { rotation: -11.6 * dur, svgOrigin: `${arcs[i][0]} ${arcs[i][1]}`, duration: dur, ease: "none" }, at));
    }
  };
  const navy = (host, g) => { host = $(host); host.classList.add("cg-navy"); host.insertAdjacentHTML("beforeend", grid("#0d2560", g)); };
  const navySmall = { x0: 232, y0: 254, dx: 102.5, dy: 93, nx: 7, ny: 13, l: 140, r: 940, t: 170, b: 1480 };

  /** white vertical blinds: 13px bars every 27px plus a 50% veil. They close, hide the cut at `at`, then fade. */
  const blinds = (tl, host, at, { inD = .15, hold = .08, outD = .087 } = {}) => {
    host = $(host);
    host.insertAdjacentHTML("beforeend", `<div class="cg-layer" style="opacity:0"><div class="cg-layer" style="background:#fff;opacity:.5"></div><svg class="cg-abs" style="inset:0" width="1080" height="1920">${Array.from({ length: 41 }, (_, i) => `<rect x="${-12 + i * 27}" y="0" width="13" height="1920" fill="#fff"/>`).join("")}</svg></div>`);
    const bl = host.lastElementChild;
    tl.fromTo(bl, { opacity: 0 }, { opacity: 1, duration: inD, ease: "power2.out" }, at - inD);
    tl.fromTo(bl.querySelectorAll("rect"), { attr: { width: 1 } }, { attr: { width: 13 }, duration: inD, ease: "power1.out" }, at - inD);
    tl.to(bl, { opacity: 0, duration: outD, ease: "power2.in" }, at + hold);
  };

  /** slot(host, src, fallbackMarkup): your image when src is set, the drawn placeholder otherwise */
  const slot = (host, src, fallback) => { host = $(host); host.classList.add("cg-slot"); host.innerHTML = src ? `<img src="${src}" alt="">` : fallback; return host; };

  return { bez, E, TRAVEL, anim, captions, grid, paper, navy, navySmall, blinds, slot };
})();
