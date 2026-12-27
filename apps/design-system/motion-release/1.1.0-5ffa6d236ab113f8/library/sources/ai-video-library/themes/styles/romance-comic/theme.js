/* Romance Comic helpers. Everything goes on a paused GSAP timeline, so it stays seek-safe.
   Times are seconds, positions are px on a 1080x1920 page. */
window.RC = (() => {
  const HERE = new URL(".", document.currentScript.src).href;
  // stand-in presenter: a generated, fictional person. Swap in your footage frame and its cutout.
  const P = { a: ["assets/presenter-a-full.webp", "assets/presenter-a.webp"], b: ["assets/presenter-b-full.webp", "assets/presenter-b.webp"], c: ["assets/presenter-c-full.webp", "assets/presenter-c.webp"] };
  const PAPER = ["assets/paper-0.webp", "assets/paper-1.webp", "assets/paper-2.webp", "assets/paper-3.webp", "assets/paper-4.webp", "assets/paper-5.webp", "assets/paper-6.webp", "assets/paper-7.webp"];
  const PETAL = ["assets/petal-0.webp", "assets/petal-1.webp", "assets/petal-2.webp", "assets/petal-3.webp", "assets/petal-4.webp", "assets/petal-5.webp", "assets/petal-6.webp", "assets/petal-7.webp"];
  let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
  const $ = (e) => (typeof e === "string" ? document.querySelector(e) : e);
  const el = (host, cls, css = "", html = "") => { const e = document.createElement("div"); e.className = cls; e.style.cssText = css; e.innerHTML = html; $(host).appendChild(e); return e; };
  const pic = (host, src, w, x, y, cls = "") => { const i = document.createElement("img"); i.src = src; i.className = cls; i.style.cssText = `position:absolute;width:${w}px;left:${x}px;top:${y}px`; $(host).appendChild(i); return i; };
  const on = (tl, e, t) => tl.fromTo(e, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01 }, t);
  const HEART = '<svg viewBox="0 0 100 92" width="100%" height="100%"><path d="M50 88C20 64 6 48 6 28 6 12 18 5 29 5c9 0 17 5 21 14C54 10 62 5 71 5c11 0 23 7 23 23 0 20-14 36-44 60z" fill="#e2332f" stroke="#120f0e" stroke-width="7" stroke-linejoin="round"/><path d="M20 26c1-7 6-10 11-10" stroke="#fbf1d6" stroke-width="6" fill="none" stroke-linecap="round"/></svg>';
  const R = {
    el, pic, rnd, on,
    page: (host, css = "") => el(host, "rc-page", css),
    /** inked panel; returns { e: panel, in: the layer the camera moves } */
    panel(host, x, y, w, h, z = 1) { const e = el(host, "rc-panel", `left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${z}`); return { e, in: el(e, "rc-in") }; },
    /** slow camera push */
    push(tl, e, t0, t1, a = 1, b = 1.08, org = "50% 50%", x = 0, y = 0) { gsap.set(e, { transformOrigin: org }); tl.fromTo(e, { scale: a, x: 0, y: 0 }, { scale: b, x, y, duration: t1 - t0, ease: "sine.out" }, t0); },
    presenter: (host, pose, w, x, y, cut = 0) => pic(host, HERE + P[pose][cut], w, x, y, "rc-photo"),
    frame: (host) => el(host, "rc-frame"),
    dots(tl, host, t0, t1) { const d = el(host, "rc-dots"); tl.fromTo(d, { x: 0, y: 0 }, { x: 20, y: 20, duration: t1 - t0, ease: "none" }, t0); return d; },
    /** cover page: presenter, a halftone masthead over the wall, then the cutout so hair overlaps the title. Put titles in the returned .head */
    cover(tl, host, pose, t0, t1, o = {}) {
      const dy = o.dy ?? 40, h = o.h ?? 500, g = el(host, "rc-fill"); R.presenter(g, pose, 1080, 0, dy);
      const m = el(g, "rc-fill", `left:26px;top:26px;width:1028px;right:auto;bottom:auto;height:${h - 26}px;overflow:hidden;border-bottom:9px solid #120f0e;z-index:1`); R.dots(tl, m, t0, t1);
      const head = el(g, "rc-fill", "z-index:2"), top = el(g, "rc-fill", "z-index:6"); R.presenter(top, pose, 1080, 0, dy, 1); R.frame(host); R.push(tl, g, t0, t1, 1, 1.045, "50% 45%"); return { g, head };
    },
    /** title; t = null means it is there from the first frame */
    title(tl, host, t, html, top, size, red = false) { const e = el(host, "rc-title" + (red ? " r" : ""), `top:${top}px;font-size:${size}px;z-index:6`, html); if (t != null) on(tl, e, t).fromTo(e, { scale: 1.35 }, { scale: 1, duration: 0.32, ease: "back.out(1.6)" }, t); return e; },
    /** narrator box slides in from the left */
    box(tl, host, t, html, x, y, o = {}) { const r = o.r || 0, e = el(host, "rc-box" + (o.red ? " r" : ""), `left:${x}px;top:${y}px;font-size:${o.size || 50}px;z-index:${o.z || 8}`, html); if (t != null) on(tl, e, t).fromTo(e, { x: -60, rotation: r - 5 }, { x: 0, rotation: r, duration: 0.34, ease: "back.out(1.5)" }, t); return e; },
    /** the same box, stamped down */
    slam(tl, host, t, html, x, y, o = {}) { const r = o.r ?? -3, e = R.box(tl, host, null, html, x, y, { red: true, size: 56, z: 14, ...o }); on(tl, e, t).fromTo(e, { scale: 1.9, rotation: r - 6 }, { scale: 1, rotation: r, duration: 0.24, ease: "power3.in" }, t); return e; },
    /** speech balloon: box x,y,w,h and the point (tx,ty) the tail reaches. It grows out of the speaker. */
    balloon(tl, host, t, x, y, w, h, html, tx, ty, size = 56) {
      const cx = x + w / 2, cy = y + h / 2, a = Math.atan2(ty - cy, tx - cx), q = a + Math.PI / 2, r = 32, bx = cx + Math.cos(a) * w * 0.3, by = cy + Math.sin(a) * h * 0.3;
      const pts = `${bx + Math.cos(q) * r},${by + Math.sin(q) * r} ${tx},${ty} ${bx - Math.cos(q) * r},${by - Math.sin(q) * r}`, F = "#fbf1d6", S = "#120f0e";
      const e = el(host, "rc-balloon", "", `<svg><polygon points="${pts}" fill="${F}" stroke="${S}" stroke-width="13" stroke-linejoin="round"/><ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" fill="${F}" stroke="${S}" stroke-width="7"/><polygon points="${pts}" fill="${F}"/></svg><div style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;font-size:${size}px">${html}</div>`);
      gsap.set(e, { transformOrigin: `${tx}px ${ty}px` }); on(tl, e, t).fromTo(e, { scale: 0.2, rotation: -6 }, { scale: 1, rotation: 0, duration: 0.42, ease: "back.out(1.7)" }, t); return e;
    },
    /** one line cut from a printed page; wrap words in <mark> to run a red marker over them at mt */
    cutting(tl, host, t, html, x, y, rot = -1.5, mt = t + 0.6, size = 52) {
      const e = el(host, "rc-cutting", `left:${x}px;top:${y}px;font-size:${size}px`, `<span>${html.replace(/<mark>/g, "<mark><i></i>")}</span>`);
      on(tl, e, t).fromTo(e, { y: 120, rotation: rot + 7, scale: 1.12 }, { y: 0, rotation: rot, scale: 1, duration: 0.36, ease: "back.out(1.35)" }, t); const m = e.querySelectorAll("mark i"); if (m.length) tl.fromTo(m, { scaleX: 0 }, { scaleX: 1, duration: 0.38, ease: "power2.inOut", stagger: 0.2 }, mt); return e;
    },
    burst(tl, host, html, x, y, size, t0, t1) { let p = ""; for (let i = 0; i < 32; i++) { const r = i % 2 ? 74 : 104, a = (i * Math.PI) / 16; p += `${110 + Math.cos(a) * r},${110 + Math.sin(a) * r} `; } const e = el(host, "rc-burst", `left:${x}px;top:${y}px;width:${size}px;height:${size}px`, `<svg viewBox="0 0 220 220" width="100%"><polygon points="${p}" fill="#e2332f" stroke="#120f0e" stroke-width="7" stroke-linejoin="round"/></svg><div>${html}</div>`); tl.fromTo(e, { rotation: 9 }, { rotation: 15, duration: t1 - t0, ease: "none" }, t0); return e; },
    /** inked hearts bubble up from y */
    hearts(tl, host, t0, t1, n, x0, x1, y, size = 70) { for (let i = 0; i < n; i++) { const z = size * rnd(0.6, 1.25), e = el(host, "rc-heart", `position:absolute;left:${rnd(x0, x1)}px;top:${y}px;width:${z}px;height:${z}px;z-index:5`, HEART), t = t0 + ((t1 - t0) * i) / n * 0.75; on(tl, e, t).fromTo(e, { scale: 0, y: 0, rotation: rnd(-20, 20) }, { scale: 1, duration: 0.35, ease: "back.out(2)" }, t).to(e, { y: -rnd(260, 520), x: rnd(-70, 70), rotation: rnd(-25, 25), duration: t1 - t + 0.4, ease: "sine.out" }, t); } },
    /** loose sheets or petals drifting past; near = big, soft ones close to the lens */
    drift(tl, host, kind, n, t0, t1, size, near = false) { const set = kind === "petals" ? PETAL : PAPER; for (let i = 0; i < n; i++) { const z = size * rnd(0.55, 1.3) * (near ? 2.1 : 1), e = pic(host, HERE + set[i % set.length], z, rnd(-80, 1000), rnd(-300, 1500)); e.style.zIndex = near ? 7 : 4; e.style.filter = `${kind === "petals" ? "brightness(.94)" : "sepia(.55) hue-rotate(-10deg) brightness(.96)"}${near ? " blur(4px)" : ""}`; tl.fromTo(e, { x: -rnd(100, 320), y: -rnd(150, 420), rotation: rnd(-90, 90) }, { x: rnd(120, 420), y: rnd(200, 560), rotation: rnd(-120, 200), duration: t1 - t0, ease: "none" }, t0); } },
    /** count to n; the browser formats it with commas */
    count(tl, e, t, dur, n, from = 0) { const o = { v: from }; e.textContent = from.toLocaleString("en-US"); tl.to(o, { v: n, duration: dur, ease: "power2.out", onUpdate: () => (e.textContent = Math.round(o.v).toLocaleString("en-US")) }, t); },
    /** captions: [[word, time, key?], ...] on one ink strip, words land one by one; hides at end */
    cap(tl, host, words, y, end) { const e = el(host, "rc-cap", `top:${y}px`); words.forEach(([w, t, k]) => { const s = document.createElement("span"); s.textContent = w; if (k) s.className = "k"; e.appendChild(s); on(tl, s, t).fromTo(s, { y: 16 }, { y: 0, duration: 0.16, ease: "power2.out" }, t); }); tl.set(e, { autoAlpha: 0 }, end); return e; },
    // ---- page changes. Call with the outgoing and incoming page, t = the cut
    /** the camera slides across the printed sheet with real directional blur. dir: "x" or "y" */
    pan(tl, a, b, t, dir = "x") {
      const d = dir === "x" ? 1080 : 1920, id = "rcb" + Math.round(rnd(1, 1e9)), st = (v) => (dir === "x" ? `${v} 0` : `0 ${v}`);
      el(document.querySelector("[data-composition-id]"), "", "position:absolute;width:0;height:0", `<svg width="0" height="0"><filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0 0"/></filter></svg>`);
      const g = document.querySelector(`#${id} feGaussianBlur`), k = [a, b], s = t - 0.22;
      tl.set(b, { autoAlpha: 0 }, 0).set(b, { autoAlpha: 1 }, s).set(k, { filter: `url(#${id})` }, s).set(k, { filter: "none" }, s + 0.44);
      tl.fromTo(b, { [dir]: d }, { [dir]: 0, duration: 0.44, ease: "power3.inOut" }, s).fromTo(a, { [dir]: 0 }, { [dir]: -d, duration: 0.44, ease: "power3.inOut", immediateRender: false }, s);
      tl.fromTo(g, { attr: { stdDeviation: st(0) } }, { attr: { stdDeviation: st(34) }, duration: 0.22, ease: "sine.in" }, s).to(g, { attr: { stdDeviation: st(0) }, duration: 0.22, ease: "sine.out" }, s + 0.22).set(a, { autoAlpha: 0 }, s + 0.44);
    },
    /** hard cut that settles from a small (1.09) or big (1.28) zoom */
    punch(tl, a, b, t, z = 1.09) { tl.set(b, { autoAlpha: 0 }, 0).set(b, { autoAlpha: 1 }, t).set(a, { autoAlpha: 0 }, t).fromTo(b, { scale: z }, { scale: 1, duration: z > 1.15 ? 0.42 : 0.34, ease: "power3.out" }, t); },
    grain: (host) => el(host, "rc-grain"),
  };
  return R;
})();
