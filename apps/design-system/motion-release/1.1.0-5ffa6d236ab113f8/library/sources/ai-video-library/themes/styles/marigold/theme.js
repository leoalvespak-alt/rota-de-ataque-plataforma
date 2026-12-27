/* Marigold motion helpers. Everything is added to a paused GSAP timeline, so it stays seek-safe. */
window.MG = (() => {
  // photos live next to this file; the presenter and the craftsman are generated, fictional people
  const HERE = new URL(".", document.currentScript.src).href;
  const IMG = { a: ["assets/presenter-a-room.webp", "assets/presenter-a.webp", "assets/presenter-a-full.webp"], b: ["assets/presenter-b-room.webp", "assets/presenter-b.webp", "assets/presenter-b-full.webp"], c: ["assets/presenter-c-room.webp", "assets/presenter-c.webp", "assets/presenter-c-full.webp"], maker: "assets/maker.webp", grain: "assets/grain.webp" };
  const url = (f) => `url("${HERE}${f}")`;
  const $ = (e) => (typeof e === "string" ? document.querySelector(e) : e);
  const split = (el) => {
    if (el.dataset.split) return [...el.children];
    const t = el.textContent; el.textContent = ""; el.dataset.split = 1;
    return [...t].map((c) => { const s = document.createElement("span"); s.className = "mg-ch"; s.textContent = c; el.appendChild(s); return s; });
  };
  const api = {
    split,
    /** letters fade in left to right: soft blur, small rise */
    letters(tl, el, at) {
      el = $(el); const ch = split(el), px = parseFloat(getComputedStyle(el).fontSize);
      tl.fromTo(ch, { opacity: 0, y: px * 0.14, filter: `blur(${Math.min(24, px * 0.14)}px)` }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.28, ease: "power3.out", stagger: Math.min(0.016, 0.14 / ch.length) }, at);
    },
    /** hero words land from 1.35x */
    pop(tl, el, at) {
      el = $(el); const ch = split(el);
      tl.fromTo(ch, { opacity: 0, scale: 1.35, filter: "blur(22px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.28, ease: "power3.out", stagger: Math.min(0.012, 0.12 / ch.length) }, at);
    },
    out(tl, el, at) { tl.to(el, { opacity: 0, filter: "blur(12px)", duration: 0.11, ease: "power1.in" }, at); },
    /** a row with an offset: MG.row([[text, style, time], ...], { dy, dx }) */
    row(items, o = {}) { return Object.assign(items, o); },
    /** rows = [[[text, style, time], ...], ...]
        styles: g small line, i bold italic, c condensed caps, s script, k serif caps; add "y" for the yellow accent, e.g. "sy" */
    lockup(tl, host, rows, { top = 1120, size = 1, onWhite = false, end = null } = {}) {
      const h = document.createElement("div");
      h.className = "mg-lock" + (onWhite ? " mg-onwhite" : ""); h.style.top = top + "px"; h.style.transform = `scale(${size})`; h.style.transformOrigin = "50% 0"; $(host).appendChild(h);
      rows.forEach((r) => {
        const d = document.createElement("div"); d.className = "mg-row"; if (r.dy) d.style.marginTop = r.dy + "px"; if (r.dx) d.style.transform = `translateX(${r.dx}px)`; h.appendChild(d);
        r.forEach(([t, st, at]) => {
          const s = document.createElement("span"); s.className = "mg-" + st[0] + (st[1] === "y" ? " mg-y" : ""); s.textContent = t; d.appendChild(s);
          st[0] === "c" ? api.pop(tl, s, at) : api.letters(tl, s, at);
        });
      });
      if (end !== null) api.out(tl, h, end);
      return h;
    },
    /** pictogram in a 100 unit high box, centred on x 0, feet at y 100. kind m | f, arms down | talk | cross */
    person(kind = "m", arms = "down", c = "#fff", bg = "#000") {
      const w = `stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
      const body = kind === "f"
        ? `<path d="M-9 25H9L21 68H-21Z" fill="${c}" stroke="${c}" stroke-width="5" stroke-linejoin="round"/><rect x="-11" y="64" width="9" height="36" rx="4.5" fill="${c}"/><rect x="2" y="64" width="9" height="36" rx="4.5" fill="${c}"/>`
        : `<rect x="-15" y="24" width="30" height="42" rx="9" fill="${c}"/><rect x="-15" y="50" width="13.5" height="50" rx="6" fill="${c}"/><rect x="1.5" y="50" width="13.5" height="50" rx="6" fill="${c}"/>`;
      const a = {
        down: `<path d="M-19 30L-25 58M19 30L25 58" ${w}/>`,
        talk: `<path d="M-19 30L-25 58M19 30L34 40L42 24" ${w}/>`,
        cross: `<path d="M-20 30L-31 49L-6 47M20 30L31 49L6 47" ${w}/><path d="M-14 43L17 51" stroke="${bg}" stroke-width="14"/><path d="M-29 49L-14 45L16 51" ${w}/>`,
      }[arms];
      return `<circle cx="0" cy="11" r="10.5" fill="${c}"/>${body}${a}`;
    },
    img: IMG, here: HERE,
    /** fill placeholders: data-bg / data-fg / data-photo = a | b | c, data-work, data-grain */
    fill() {
      const put = (q, f) => document.querySelectorAll(q).forEach((e) => (e.style.backgroundImage = url(f(e))));
      put("[data-bg]", (e) => IMG[e.dataset.bg][0]); put("[data-fg]", (e) => IMG[e.dataset.fg][1]); put("[data-photo]", (e) => IMG[e.dataset.photo][2]); put("[data-work]", () => IMG.maker); put("[data-grain]", () => IMG.grain);
    },
    room: `<div class="mg-room" style='background-image:${url(IMG.a[0])}'></div>`,
    subject: `<img class="mg-subject" src="${HERE + IMG.a[1]}" alt="">`,
  };
  return api;
})();
