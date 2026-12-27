/* Crimson Noir motion helpers. Every helper adds seek-safe tweens to a paused GSAP timeline. */
window.CN = (() => {
  const CR = "#E8152E";
  // photos sit next to this file. The presenter and the b-roll are generated; the people in them are fictional.
  const HERE = new URL(".", document.currentScript.src).href;
  const PHOTO = { a: ["assets/presenter-a-room.webp", "assets/presenter-a.webp"], b: ["assets/presenter-b-room.webp", "assets/presenter-b.webp"], c: ["assets/presenter-c-room.webp", "assets/presenter-c.webp"], d: ["assets/presenter-d-room.webp", "assets/presenter-d.webp"], e: ["assets/presenter-e-room.webp", "assets/presenter-e.webp"] };
  const AVATAR = "assets/avatar.webp", GRAIN = "assets/grain.webp";
  const split = (el) => {
    if (el.dataset.split) return [...el.querySelectorAll(".cn-ch")];
    const t = el.textContent; el.textContent = ""; el.dataset.split = 1;
    return [...t].map((c) => { const s = document.createElement("span"); s.className = "cn-ch"; s.textContent = c; el.appendChild(s); return s; });
  };
  const $ = (e) => (typeof e === "string" ? document.querySelector(e) : e);
  const api = {
    split,
    /** letters blur in left to right, flashing accent -> final colour */
    letters(tl, sel, at, { color, stagger = 0.016, dur = 0.3, flash = true, blur = 0.16 } = {}) {
      const el = $(sel), ch = split(el), px = parseFloat(getComputedStyle(el).fontSize), end = color || getComputedStyle(el).color;
      tl.fromTo(ch, { opacity: 0, y: px * 0.16, filter: `blur(${Math.min(26, px * blur)}px)` }, { opacity: 1, y: 0, filter: "blur(0px)", duration: dur, ease: "power3.out", stagger }, at);
      if (flash) tl.fromTo(ch, { color: CR }, { color: end, duration: 0.32, ease: "power2.out", stagger }, at + 0.04);
    },
    /** letters land from 1.35x, for hero words */
    pop(tl, sel, at, { color, stagger = 0.011, flash = true } = {}) {
      const el = $(sel), ch = split(el), end = color || getComputedStyle(el).color;
      tl.fromTo(ch, { opacity: 0, scale: 1.35, filter: "blur(24px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.32, ease: "power3.out", stagger }, at);
      if (flash) tl.fromTo(ch, { color: CR }, { color: end, duration: 0.34, ease: "power2.out", stagger }, at + 0.04);
    },
    out(tl, sel, at) { tl.to(sel, { opacity: 0, filter: "blur(12px)", duration: 0.12, ease: "power1.in" }, at); },
    /** one-word-at-a-time box captions: words = [[text, time], ...] */
    boxes(tl, host, words, end) {
      const h = $(host);
      words.forEach(([w, t], i) => {
        const d = document.createElement("div"); d.className = "cn-line"; d.style.opacity = 0; d.innerHTML = `<span class="cn-box">${w}</span>`; h.appendChild(d);
        tl.set(d, { opacity: 1 }, t); tl.fromTo(d.firstChild, { scale: 0.86 }, { scale: 1, duration: 0.12, ease: "power3.out" }, t);
        tl.set(d, { opacity: 0 }, i + 1 < words.length ? words[i + 1][1] : end);
      });
    },
    /** stand-in speaker: swap for your footage and its matte. Poses: a talking, b pointing, c calm, d open hands, e smiling */
    room: `<div class="cn-room" style='background-image:url("${HERE + PHOTO.a[0]}")'></div>`,
    subject: `<img class="cn-subject" src="${HERE + PHOTO.a[1]}" alt="">`,
    pose: (p) => ({ room: `<div class="cn-room" style='background-image:url("${HERE + PHOTO[p][0]}")'></div>`, subject: `<img class="cn-subject" src="${HERE + PHOTO[p][1]}" alt="">` }),
    /** data-room / data-subject may name a pose, e.g. data-room="c" data-subject="c" */
    fill() { document.querySelectorAll("[data-room]").forEach((e) => (e.innerHTML = api.pose(e.dataset.room || "a").room)); document.querySelectorAll("[data-subject]").forEach((e) => (e.innerHTML = api.pose(e.dataset.subject || "a").subject)); },
    avatar: HERE + AVATAR, grain: HERE + GRAIN,
  };
  return api;
})();
