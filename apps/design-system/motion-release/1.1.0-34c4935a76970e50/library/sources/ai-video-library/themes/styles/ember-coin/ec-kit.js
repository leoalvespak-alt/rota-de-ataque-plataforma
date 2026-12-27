/* Ember Coin motion kit. EC.make(root, tl, t0, html) builds one full-frame scene and returns helpers whose times are
   local to that scene (t0 is added for you). Everything is seek-safe tweens on a paused GSAP timeline. */
window.EC = (() => {
  let uid = 0;
  const MARK = '<svg viewBox="0 0 24 24"><path d="M13.9 1.2 3.9 13.7h6.3L8.7 22.8 20.1 9.6h-6.7z"/></svg>';
  /** what is stamped on the coin: nothing = the bolt, "logo.svg" / "logo.png" = that image, anything else = short text */
  const face = (f) => !f ? MARK : /\.(svg|png|webp|jpe?g)$/i.test(f) ? `<img src="${f}" alt="" />` : `<b>${f}</b>`;
  const coin = (cls = "", f = null) => `<div class="ec-coin ${cls}"><i></i><span>${face(f)}</span></div>`;
  const minis = (n, f) => Array.from({ length: n }, () => coin("mini", f)).join("");
  const bubble = '<div class="ec-bub"><i></i><i></i><i></i></div>';
  const person = '<div class="ec-disc"><i></i><b></b><svg viewBox="0 0 100 104"><circle cx="50" cy="28" r="26"/><path d="M2 104c0-32 20-46 48-46s48 14 48 46z"/></svg></div>';

  function make(root, tl, t0, html, cls = "") {
    const el = document.createElement("div"), id = "ecb" + (++uid);
    el.className = "ec-layer " + cls;
    el.innerHTML = `<svg width="0" height="0" style="position:absolute"><filter id="${id}" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="0 0"/></filter></svg>` + html;
    root.appendChild(el);
    const q = (s) => el.querySelector(s), all = (s) => [...el.querySelectorAll(s)], g = q("#" + id + " feGaussianBlur");
    const res = (e) => (typeof e === "string" ? all(e) : e);
    const S = {
      el, q, all,
      to: (e, v, t) => tl.to(res(e), v, t0 + t),
      ft: (e, a, b, t) => tl.fromTo(res(e), a, b, t0 + t),
      set: (e, v, t) => (t === undefined ? gsap.set(res(e), v) : tl.set(res(e), v, t0 + t)),
      /** visible from a to b */
      show(e, a, b) { gsap.set(res(e), { autoAlpha: 0 }); tl.set(res(e), { autoAlpha: 1 }, t0 + a); if (b) tl.set(res(e), { autoAlpha: 0 }, t0 + b); },
      /** move the hero coin */
      C: (t, v, d, ease = "power2.out") => tl.to(q(".hero"), { ...v, duration: d, ease }, t0 + t),
      /** squash and settle at scale s: every landing gets one */
      sq: (t, s = 1, e = ".hero", d = .26) => tl.to(res(e), { keyframes: [{ scaleX: s * 1.13, scaleY: s * .85, duration: .05 }, { scaleX: s, scaleY: s, duration: d, ease: "back.out(3)" }] }, t0 + t),
      /** camera knock on a hard hit */
      shake: (t, a = 16, e = el) => tl.to(res(e), { keyframes: [{ x: -a, y: a * 1.3, duration: .04 }, { x: a * .8, y: -a, duration: .05 }, { x: -a * .4, y: a * .4, duration: .05 }, { x: 0, y: 0, duration: .07 }] }, t0 + t),
      pop: (e, t, s = 1, r = 0, d = .32) => tl.fromTo(res(e), { scale: 0, rotation: r - 24 }, { scale: s, rotation: r, duration: d, ease: "back.out(2.2)" }, t0 + t),
      word: (e, t) => tl.fromTo(res(e), { opacity: 0, x: -50, scale: .7 }, { opacity: 1, x: 0, scale: 1, duration: .24, ease: "back.out(2.2)", transformOrigin: "0% 60%" }, t0 + t),
      big: (e, t) => tl.fromTo(res(e), { scale: 0, y: 60 }, { scale: 1, y: 0, duration: .36, ease: "back.out(2)", transformOrigin: "0% 100%" }, t0 + t),
      bump: (e, t, a = 1.1) => tl.to(res(e), { keyframes: [{ scale: a, duration: .07 }, { scale: 1, duration: .26, ease: "back.out(3)" }] }, t0 + t),
      fade: (e, t, d = .2) => tl.fromTo(res(e), { opacity: 0 }, { opacity: 1, duration: d }, t0 + t),
      count(e, a, b, t, d, suf = "") { const o = { n: a }, n = q(e); n.textContent = a + suf; tl.fromTo(o, { n: a }, { n: b, duration: d, ease: "power1.out", onUpdate: () => { n.textContent = Math.round(o.n) + suf; } }, t0 + t); },
      /** directional motion blur for a fast move: axis "x" or "y" */
      blur(e, axis, t, d, amt = 26) {
        const v = (n) => (axis === "x" ? n + " 0" : "0 " + n); e = res(e);
        tl.set(e, { filter: `url(#${id})` }, t0 + t);
        tl.fromTo(g, { attr: { stdDeviation: v(0) } }, { attr: { stdDeviation: v(amt) }, duration: d * .45, ease: "power2.in", immediateRender: false }, t0 + t);
        tl.to(g, { attr: { stdDeviation: v(0) }, duration: d * .55, ease: "power2.out" }, t0 + t + d * .45);
        tl.set(e, { filter: "none" }, t0 + t + d + .001);
      },
      /** caption: c = { text: "and an", key: "EARLY VERSION", at, out, size, top }. One thin line, one marker word. */
      cap(c) {
        if (!c) return;
        const d = document.createElement("div"), at = c.at || 0; d.className = "ec-cap";
        d.innerHTML = (c.text || "").split(" ").filter(Boolean).map((w) => `<span class="w">${w}</span>`).join(" ") + (c.key ? ` <span class="k">${c.key}</span>` : "");
        if (c.size) d.style.fontSize = c.size + "px";
        if (c.top) d.style.top = c.top + "px";
        if (c.color) d.style.color = c.color;
        el.appendChild(d);
        const fit = () => { const z = d.lastElementChild; if (!z) return; const w = z.offsetLeft + z.offsetWidth, m = 1010 - 80; if (w > m) d.style.fontSize = Math.floor((c.size || 80) * m / w) + "px"; };   // one line, always inside the frame
        fit(); document.fonts.ready.then(fit); addEventListener("load", fit);
        const ws = [...d.querySelectorAll(".w")], k = d.querySelector(".k"), gap = c.gap || .11;
        ws.forEach((w, i) => tl.fromTo(w, { opacity: 0, y: 34, scale: .6 }, { opacity: 1, y: 0, scale: 1, duration: .24, ease: "back.out(2.2)" }, t0 + at + i * gap));
        if (k) tl.fromTo(k, { opacity: 0, scale: 1.9, rotation: -13 }, { opacity: 1, scale: 1, rotation: -3, duration: .26, ease: "back.out(2.2)" }, t0 + (c.keyAt ?? at + ws.length * gap));
        if (c.out) tl.to(d, { opacity: 0, y: -40, duration: .12, ease: "power2.in" }, t0 + c.out);
      },
    };
    return S;
  }
  /** whip from one finished scene to the next: dir l | r | u | d */
  const whip = (tl, from, to, t, dir = "l", d = .3) => {
    const [k, v] = { l: ["x", -1080], r: ["x", 1080], u: ["y", -1920], d: ["y", 1920] }[dir];
    if (from) tl.to(from, { [k]: v, duration: d, ease: "power3.inOut" }, t);
    tl.fromTo(to, { [k]: -v }, { [k]: 0, duration: d, ease: "power3.inOut" }, t);
  };
  return { make, coin, minis, bubble, person, face, whip, scene: {} };
})();
