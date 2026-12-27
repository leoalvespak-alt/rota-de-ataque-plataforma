/* Redline motion helpers. Everything attaches to a paused GSAP timeline, so previews stay seek-safe. */
window.RL = (() => {
  // Assets live next to this file; presenter-a|b|c are generated, fictional people.
  const HERE = new URL(".", document.currentScript.src).href;
  const IMG = {
    a: ["assets/presenter-a-room.webp", "assets/presenter-a.webp", "assets/presenter-a-full.webp"],
    b: ["assets/presenter-b-room.webp", "assets/presenter-b.webp", "assets/presenter-b-full.webp"],
    c: ["assets/presenter-c-room.webp", "assets/presenter-c.webp", "assets/presenter-c-full.webp"],
    desk: "assets/desk.webp",
    light: "assets/light.webp",
    grain: "assets/grain.webp",
  };
  const url = (f) => `url("${HERE}${f}")`;
  const $ = (e) => (typeof e === "string" ? document.querySelector(e) : e);

  const api = {
    img: IMG,
    here: HERE,
    url,
    room: `<div class="rl-room" style='background-image:${url(IMG.a[0])}'></div>`,
    subject: `<img class="rl-subject" src="${HERE + IMG.a[1]}" alt="">`,
    /** Bind stand-in backgrounds, foreground cutouts, desk texture, and light shadow layer. */
    fill() {
      const putBg = (q, fn) => document.querySelectorAll(q).forEach((el) => { el.style.backgroundImage = url(fn(el)); });
      putBg("[data-rl-bg]", (e) => IMG[e.dataset.rlBg || "a"][0]);
      putBg("[data-rl-desk]", () => IMG.desk);
      putBg("[data-rl-photo]", (e) => IMG[e.dataset.rlPhoto || "a"][2]);
      document.querySelectorAll("[data-rl-fg]").forEach((el) => {
        el.src = HERE + IMG[el.dataset.rlFg || "a"][1];
      });
      document.querySelectorAll("[data-rl-light]").forEach((el) => {
        el.src = HERE + IMG.light;
      });
    },
    /** Camera move over the continuous desk world. */
    cam(tl, rig, world, t, d, c, ease = "power3.inOut") {
      const q = { duration: d, ease };
      tl.to(world, { x: 540 - c.x, y: 960 - c.y, ...q }, t);
      tl.to(rig, { scale: c.z, rotationX: c.rx || 0, rotationY: c.ry || 0, rotation: c.rz || 0, ...q }, t);
    },
    /** Instant camera cut (used for date match cuts). */
    cut(tl, rig, world, t, c) {
      tl.set(world, { x: 540 - c.x, y: 960 - c.y }, t);
      tl.set(rig, { scale: c.z, rotationX: c.rx || 0, rotationY: c.ry || 0, rotation: c.rz || 0 }, t);
    },
    /** Camera flight: pan with an altitude dip so the sunlit stone desk passes underneath. */
    fly(tl, rig, world, t, d, c, dip = 0.56, ease = "power3.inOut") {
      tl.to(world, { x: 540 - c.x, y: 960 - c.y, duration: d, ease }, t);
      tl.to(rig, { scale: dip, duration: d * 0.46, ease: "power2.in" }, t);
      tl.to(rig, { scale: c.z, duration: d * 0.54, ease: "power3.out" }, t + d * 0.46);
      tl.to(rig, { rotationX: c.rx || 0, rotationY: c.ry || 0, rotation: c.rz || 0, duration: d, ease: "power2.inOut" }, t);
    },
    /** Directional SVG Gaussian blur smear synced to a fast flight or pan. */
    smear(tl, target, blurNode, t, d, sx, sy) {
      tl.set(target, { filter: "url(#rl-mb)" }, t);
      tl.fromTo(blurNode, { attr: { stdDeviation: "0 0" } }, { attr: { stdDeviation: `${sx} ${sy}` }, duration: d * 0.48, ease: "power2.in", immediateRender: false }, t);
      tl.to(blurNode, { attr: { stdDeviation: "0 0" }, duration: d * 0.52, ease: "power2.out" }, t + d * 0.48);
      tl.set(target, { filter: "none" }, t + d);
    },
    /** Sweep a vermilion highlight, underline, or strike bar from left to right. */
    stroke(tl, el, t, d = 0.3, ease = "power2.inOut") {
      tl.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: d, ease, immediateRender: false }, t);
    },
    /** Hand-drawn SVG ring or connecting path stroke. */
    draw(tl, el, t, d = 0.42, ease = "power2.inOut") {
      tl.fromTo(el, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: d, ease, immediateRender: false }, t);
    },
    /** Build word-synced Redline captions. groups = [{ mode: "raw"|"box", y, end, words: [[text, start, accent], ...] }] */
    captions(tl, host, groups, dur) {
      const root = $(host);
      groups.forEach((g, n) => {
        const cap = document.createElement("div");
        cap.className = `rl-cap ${g.mode}`;
        cap.id = `rlc-${n}`;
        cap.style.top = `${g.y - 45}px`;
        const row = document.createElement("div");
        row.className = "rl-row";
        g.words.forEach(([word, wt, ac], k) => {
          const sp = document.createElement("span");
          sp.className = "rl-w" + (ac ? " rl-ac" : "");
          sp.id = `rlc-${n}-${k}`;
          sp.textContent = word;
          row.appendChild(sp);
        });
        cap.appendChild(row);
        root.appendChild(cap);
        tl.set(cap, { opacity: 1 }, g.words[0][1]);
        if (g.end < dur) tl.set(cap, { opacity: 0 }, g.end);
        g.words.forEach(([, wt], k) => {
          const sp = `#rlc-${n}-${k}`;
          if (wt <= 0) { tl.set(sp, { opacity: 1 }, 0); return; }
          tl.fromTo(sp, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.16, ease: "power3.out", immediateRender: false }, Math.max(0, wt - 0.03));
        });
      });
    },
  };
  return api;
})();
