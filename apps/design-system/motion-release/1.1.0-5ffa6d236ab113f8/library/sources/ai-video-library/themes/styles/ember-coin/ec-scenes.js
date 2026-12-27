/* Ember Coin scenes. Each EC.scene.<name>(root, tl, t0, CONFIG) builds one full-frame beat on the timeline and returns its element.
   Times inside a scene are local. Text, numbers and pictures come from CONFIG; the files in animations/components/ember-coin/ are the examples. */
(() => {
  const { make, coin, minis, bubble, person } = EC, X = EC.scene;
  const hero = (f, extra = "") => coin("hero " + extra, f);
  const T = (s, style = "", cls = "") => `<div class="ec-thin ${cls}" style="${style}">${s}</div>`;
  const stopSign = (word, s) => `<div class="sign ec-abs" style="width:${s}px;height:${s}px;margin:${-s / 2}px 0 0 ${-s / 2}px"><div class="pole" style="position:absolute;left:${s / 2 - s * .036}px;top:${s * .95}px;width:${s * .072}px;height:2000px;background:linear-gradient(90deg,#7d8288,#dfe3e6 35%,#a9aeb3 60%,#5e6368)"></div>
    <svg width="${s}" height="${s}" viewBox="0 0 900 900" style="position:absolute;left:0;top:0"><path d="M264 6H636L894 264V636L636 894H264L6 636V264z" fill="#fff" stroke="#c9c4bc" stroke-width="6"/><path d="M276 34H624L866 276V624L624 866H276L34 624V276z" fill="#c1121f"/><path d="M276 34H624L866 276V624L150 750 34 624V276z" fill="#fff" opacity=".08"/><text x="450" y="545" text-anchor="middle" textLength="700" lengthAdjust="spacingAndGlyphs" font-family="InterV,Inter,sans-serif" font-weight="800" font-size="270" fill="#fff">${word}</text><circle cx="450" cy="118" r="14" fill="#c9c9c9"/><circle cx="450" cy="784" r="14" fill="#c9c9c9"/></svg></div>`;

  /* 1 · the coin rolls up a photographed curve, the name rises from behind it; the camera rides over the top to a second name */
  X.ride = (root, tl, t0, c) => {
    const W = c.world, H = c.curve, S = make(root, tl, t0, `<div class="cam ec-layer" style="overflow:visible;transform-origin:540px 960px"><div class="wa ec-abs" style="width:${W}px;height:1920px">
      <img src="${c.sky}" alt="" style="position:absolute;left:-300px;top:-300px;width:${W + 600}px;height:2520px;object-fit:cover" />
      <div class="ec-thin s1" style="left:${c.a.x}px;top:262px;font-size:104px">${c.a.small}</div><div class="h1 ec-num" style="left:${c.a.x - 14}px;top:352px;font-size:${c.a.size || 300}px;letter-spacing:-.055em;line-height:1;color:var(--ec-cream)">${c.a.big}</div><div class="n1 ec-num" style="left:${c.a.x - 10}px;top:612px;font-size:320px;letter-spacing:-.055em;line-height:1">${c.a.num}</div>
      <div class="ec-thin s2" style="right:${c.b.r}px;top:262px;font-size:104px">${c.b.small}</div><div class="h2 ec-num" style="right:${c.b.r + 10}px;top:352px;font-size:${c.b.size || 300}px;letter-spacing:-.055em;line-height:1;color:var(--ec-cream)">${c.b.big}</div><div class="n2 ec-num" style="right:${c.b.r + 10}px;top:612px;font-size:320px;letter-spacing:-.055em;line-height:1">${c.b.num}</div>
      <img src="${c.fgA}" alt="" style="position:absolute;left:0;top:0;width:${W}px;height:1920px" /><img class="grow" src="${c.fgB}" alt="" style="position:absolute;left:0;top:0;width:${W}px;height:1920px" />
      ${hero(c.face)}</div></div>`);
    const y0 = (x) => { const s = c.step, i = Math.max(0, Math.min(H.length - 2, Math.floor(x / s))); return H[i] + (H[i + 1] - H[i]) * (x / s - i); };
    const y = (x) => { let a = 0; for (let k = -4; k <= 4; k++) a += y0(x + k * 34); return a / 9; };
    const R = 115, pos = (x) => { const m = (y(x + 12) - y(x - 12)) / 24, L = Math.hypot(1, m); return { x: x + (m / L) * R, y: y(x) + 6 - R / L, rotation: ((x - c.path[0]) / R) * 57.3 }; };
    const look = (x, yy) => ({ x: 540 - x, y: 960 - yy }), [p0, p1, p2, p3] = c.path;
    S.ft(".wa", look(c.camA - 200, 820), { ...look(c.camA, 960), duration: 1, ease: "power3.out" }, 0);
    S.ft(".cam", { scale: 1.5, rotation: 8 }, { scale: 1, rotation: 0, duration: 1, ease: "power3.out" }, 0);
    const ride = [], seg = (a, b, x0, x1, e) => { const f = gsap.parseEase(e), n = Math.round((b - a) * 30); for (let i = 0; i < n; i++) ride.push([a + (b - a) * i / n, x0 + (x1 - x0) * f(i / n)]); };
    seg(0, 1.3, p0, p1, "power2.out"); seg(1.3, 1.95, p1, p2, "power2.inOut"); seg(1.95, c.dur, p2, p3, "sine.out"); ride.push([c.dur, p3]);
    S.set(".hero", pos(p0)); ride.forEach(([t, x], i) => i && S.to(".hero", { ...pos(x), duration: t - ride[i - 1][0], ease: "none" }, ride[i - 1][0]));
    const rise = (e, t, h) => S.ft(e, { y: h, scaleY: 1.2 }, { y: 0, scaleY: 1, duration: .45, ease: "back.out(1.5)", transformOrigin: "50% 100%" }, t);
    S.ft(".s1", { opacity: 0, y: 160 }, { opacity: 1, y: 0, duration: .45, ease: "back.out(1.4)" }, .04); rise(".h1", .1, 720); rise(".n1", .55, 480);
    S.to(".wa", { ...look(c.camB, 960), duration: .62, ease: "power3.inOut" }, 1.34);
    S.to(".cam", { keyframes: [{ rotation: -5, scale: 1.1, duration: .3, ease: "sine.inOut" }, { rotation: 0, scale: 1, duration: .4, ease: "back.out(1.4)" }] }, 1.34);
    S.blur(".cam", "x", 1.4, .46, 34);
    S.ft(".grow", { clipPath: `circle(0px at ${c.seam}px ${Math.round(y(c.seam))}px)` }, { clipPath: `circle(2400px at ${c.seam}px ${Math.round(y(c.seam))}px)`, duration: 1, ease: "power2.out" }, 1.5);
    S.ft(".s2", { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: .3, ease: "power3.out" }, 1.45); rise(".h2", 1.56, 720); rise(".n2", 1.92, 480);
    S.to(".cam", { scale: 1.05, duration: c.dur - 2.1, ease: "sine.inOut" }, 2.1);
    return S.el;
  };

  /* 2 · one thing changes, the price doesn't: only the last digit rolls over */
  X.samePrice = (root, tl, t0, c) => {
    const card = (r, top, i) => `<div class="ec-slab card" style="left:80px;top:${top}px;width:920px;height:520px;overflow:hidden"><div class="ec-thin" style="left:44px;top:36px;font-size:84px">${r.name}</div>
      <div style="position:absolute;left:44px;top:126px;height:100px;font-size:100px;font-weight:900;letter-spacing:-5px;line-height:100px;white-space:nowrap;display:flex">${r.fixed}<div style="position:relative;width:72px;height:100px;overflow:hidden" class="ec-or"><span class="old ec-abs">${r.from}</span><span class="new ec-abs">${r.to}</span></div></div>
      <div style="position:absolute;left:40px;top:250px;font-size:118px;font-weight:900;letter-spacing:-7px;line-height:1;white-space:nowrap">${r.price.map((p) => p).join('<i style="font-style:normal;font-weight:300;color:#a4937c;padding:0 12px 0 16px">/</i>')}</div>
      <div class="pill ec-slab o" style="left:44px;top:404px;height:70px;padding:0 26px;border-radius:18px;font-size:38px;font-weight:800;letter-spacing:-1px;line-height:67px;white-space:nowrap;box-shadow:inset 0 2px 0 rgba(255,255,255,.5)">${r.pill}</div>
      <div style="position:absolute;right:22px;top:22px;width:372px;height:472px;border-radius:22px;overflow:hidden"><img src="${r.img}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" /></div></div>`;
    const S = make(root, tl, t0, `<div class="slabs ec-layer">${card(c.rows[0], 440, 0)}${card(c.rows[1], 1050, 1)}<div class="ec-mono" style="left:84px;top:992px">${c.unit}</div></div>${hero(c.face)}`, "ec-ground");
    S.set(".hero", { x: 540, y: -200, scale: 1.1, rotation: -260 });
    S.all(".card").forEach((e, i) => {
      const t = .1 + i * .1, k = (s) => e.querySelectorAll(s);
      S.ft([e], { y: i ? 1500 : -1200, rotation: i ? 5 : -5 }, { y: 0, rotation: 0, duration: .42, ease: "back.out(1.2)" }, t);
      S.ft(k("img"), { scale: 1.35 }, { scale: 1.04, duration: 1.4, ease: "power2.out" }, t);
      S.ft(k(".old"), { y: 0 }, { y: -100, duration: .28, ease: "power2.in" }, 1.0 + i * .12); S.ft(k(".new"), { y: 100 }, { y: 0, duration: .36, ease: "back.out(2.4)" }, 1.12 + i * .12);
      S.ft(k(".pill"), { scale: 0, rotation: -8 }, { scale: 1, rotation: 0, duration: .34, ease: "back.out(2.4)", transformOrigin: "0% 50%" }, 1.55 + i * .1);
      S.to([e], { keyframes: [{ y: i ? 18 : -18, duration: .07, ease: "power2.out" }, { y: 0, duration: .3, ease: "back.out(3)" }] }, .8);
    });
    S.C(.52, { y: 1005, scale: .72, rotation: 90 }, .28, "power2.in"); S.sq(.8, .72); S.C(1.1, { rotation: 450 }, .8, "power2.inOut"); S.fade(".ec-mono", 1.5);
    S.cap(c.caption); return S.el;
  };

  /* 3 · the coin rolls along a line of a document and pulls the highlighter behind it */
  X.highlight = (root, tl, t0, c) => {
    const L = c.lines, lh = 92, top = 330, S = make(root, tl, t0, `<div class="page ec-abs" style="width:1500px;height:2300px;border-radius:26px;background:#fff;color:#1b1713;transform-origin:0 0">
      <div style="position:absolute;left:120px;top:110px;font-size:64px;font-weight:800;letter-spacing:-2.4px;white-space:nowrap">${c.title}</div><div class="ec-mono" style="left:122px;top:216px;color:#7f776b">${c.source}</div>
      ${L.map((l, i) => `<div class="ln" style="position:absolute;left:120px;top:${top + i * lh}px;height:${lh}px;font-size:50px;font-weight:${i === c.line ? 600 : 400};letter-spacing:-1.2px;line-height:${lh}px;white-space:nowrap">${l}</div>`).join("")}
      <div class="ec-mk" style="left:106px;top:${top + c.line * lh + 8}px;width:${c.width}px;height:${lh - 16}px"></div></div><div class="ec-top" style="height:560px"></div>${hero(c.face)}`, "ec-ground");
    const cy = top + (c.line + .5) * lh, mid = 106 + c.width / 2, s = 860 / c.width, pg = (k, px, py, X0, Y0) => ({ scale: k, x: X0 - px * k, y: Y0 - py * k });
    S.ft(".page", { ...pg(.72, 750, 0, 540, 1990), rotation: 4 }, { ...pg(.72, 750, 0, 540, 470), rotation: 0, duration: .5, ease: "back.out(1.1)" }, 0);
    S.to(".page", { ...pg(s, mid, cy, 540, 1100), duration: .5, ease: "power3.inOut" }, .72);
    const others = S.all(".ln").filter((_, i) => i !== c.line); S.to(others, { opacity: .3, duration: .35 }, 1.15);
    S.set(".hero", { x: 1240, y: 700, scale: .8, rotation: 300 }); S.C(.3, { x: 300, y: 760, rotation: -60 }, .5, "power2.out"); S.C(.86, { x: 110, y: 1100, scale: .5, rotation: 0 }, .32, "power2.in");
    S.ft(".ec-mk", { scaleX: 0 }, { scaleX: 1, duration: .75, ease: "power1.inOut" }, 1.24); S.C(1.24, { x: 1000, rotation: 900 }, .75, "power1.inOut");
    S.to(".page", { ...pg(s * 1.05, mid, cy, 530, 1100), duration: c.dur - 2, ease: "sine.out" }, 2); S.C(2.02, { x: 960, y: 1000, scale: .62, rotation: 1000 }, .3, "back.out(1.8)"); S.sq(2.3, .62);
    S.cap(c.caption); return S.el;
  };

  /* 4 · the coin jumps into the O of a word and the camera dives through it into the next shot */
  X.diveO = (root, tl, t0, c) => {
    const ox = c.ox, oy = 700, r = 53, S = make(root, tl, t0, `<div class="next ec-layer"><img class="ec-photo" src="${c.next}" alt="" /></div><div class="now ec-layer"><img class="ec-photo" src="${c.now}" alt="" /><div class="ec-top"></div></div>
      <div class="ec-thin sm" style="left:84px;top:520px">${c.small}</div><div class="wd ec-abs" style="width:1080px;height:1920px;transform-origin:${ox}px ${oy}px">
      <div class="lt" style="position:absolute;right:${1080 - ox + r + 12}px;top:${oy - 76}px;font-size:152px;font-weight:800;letter-spacing:-6px;line-height:152px;white-space:nowrap">${c.before}</div>
      <svg class="lt" width="140" height="140" viewBox="0 0 140 140" style="position:absolute;left:${ox - 70}px;top:${oy - 70}px"><circle cx="70" cy="70" r="${r - 11}" fill="none" stroke="#f4f1ea" stroke-width="24"/></svg>
      <div class="lt" style="position:absolute;left:${ox + r + 8}px;top:${oy - 76}px;font-size:152px;font-weight:800;letter-spacing:-6px;line-height:152px;white-space:nowrap">${c.after}</div></div>${hero(c.face)}`);
    S.ft(".now img", { scale: 1.16 }, { scale: 1.03, duration: 1.4, ease: "power2.out" }, 0); S.word(".sm", .1);
    S.ft(".lt", { y: 160, opacity: 0 }, { y: 0, opacity: 1, duration: .32, stagger: .08, ease: "back.out(1.8)" }, .2);
    S.set(".hero", { x: -140, y: 1100, scale: 1, rotation: -200 }); S.C(.1, { x: 330, y: 1080, rotation: 200 }, .62, "power2.out"); S.C(.74, { x: ox - 90, y: 500, scale: .42, rotation: 420 }, .2, "power2.out"); S.C(.94, { x: ox, y: oy, scale: .27, rotation: 520 }, .12, "power2.in");
    S.to(".wd", { keyframes: [{ y: 16, duration: .05 }, { y: 0, duration: .1 }] }, 1.06);
    S.to(".wd", { x: 540 - ox, y: 1060 - oy, scale: 48, duration: .42, ease: "power3.in" }, 1.26); S.to(".sm", { x: -1300, scale: 3, duration: .3, ease: "power2.in" }, 1.24); S.C(1.26, { x: 540, y: 1060, scale: 1.1, rotation: 1100 }, .42, "power3.in");
    S.ft(".now", { clipPath: "circle(1500px at 540px 1060px)" }, { clipPath: "circle(1500px at 540px 1060px)", duration: .01 }, 0); S.to(".now", { opacity: 0, duration: .16 }, 1.5); S.set(".wd", { autoAlpha: 0 }, 1.69);
    S.ft(".next img", { scale: 1.6 }, { scale: 1.04, duration: .9, ease: "power3.out" }, 1.5); S.sq(1.68, 1.1); S.C(1.98, { rotation: 1180 }, .8, "power2.out");
    S.cap(c.caption); return S.el;
  };

  /* 5 · one coin becomes nineteen (1 + 6 + 12) while the number counts, then all of them collapse and hit as a stop sign */
  X.multiply = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<img class="ec-photo bg" src="${c.bg}" alt="" /><div class="ec-layer sh" style="background:rgba(12,8,6,.42)"></div><div class="ec-top"></div><div class="nb ec-layer">${T(c.before, "left:80px;top:262px")}<div class="ec-num n" style="left:60px;top:350px">1</div>${c.after.map((w, i) => T(w, `left:590px;top:${470 + i * 92}px`)).join("")}</div>
      <div class="hex ec-abs" style="left:540px;top:1160px">${minis(18, c.face)}</div>${hero(c.face)}<div class="sg ec-layer">${stopSign(c.sign, 860)}</div>`);
    const D = 194, ring = []; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ring.push([Math.cos(a) * D, Math.sin(a) * D, 0, 0]); }
    for (let k = 0; k < 12; k++) { const i = k >> 1, A = ring[i], B = ring[(i + 1) % 6]; ring.push(k % 2 ? [A[0] + B[0], A[1] + B[1], A[0], A[1]] : [A[0] * 2, A[1] * 2, A[0], A[1]]); }
    S.ft(".bg", { scale: 1.4 }, { scale: 1.08, duration: 1, ease: "power3.out" }, 0); S.to(".bg", { scale: 1.02, duration: c.dur - 1, ease: "none" }, 1);
    S.set(".hero", { x: 540, y: 1160, scale: .2, rotation: -300 }); S.C(0, { scale: .8, rotation: 0 }, .34, "back.out(1.6)"); S.C(.4, { rotation: 500 }, 1.7, "power1.in");
    S.all(".hex .ec-coin").forEach((m, i) => { const [x, y, fx, fy] = ring[i], t = i < 6 ? .4 + i * .05 : .78 + (i - 6) * .045; S.set([m], { opacity: 0 }); S.set([m], { opacity: 1 }, t); S.ft([m], { x: fx, y: fy, scale: .5, rotation: -200 }, { x, y, scale: 1, rotation: 0, duration: .34, ease: "back.out(1.9)" }, t); S.to([m], { x: 0, y: 0, scale: .4, rotation: 420, duration: .3, ease: "power2.in" }, 2.06); });
    S.ft(".hex", { rotation: -30 }, { rotation: 0, duration: 1.1, ease: "power2.out" }, .3); S.bump(".hex", 1.6, 1.07); S.to(".hex", { rotation: 220, duration: .31, ease: "power2.in" }, 2.06);
    S.word(".nb .ec-thin:first-child", .1); S.big(".n", .2); S.count(".n", 1, 19, .4, .95); S.bump(".n", 1.34, 1.12); S.all(".nb .ec-thin").slice(1).forEach((e, i) => S.word([e], 1.3 + i * .16));
    S.to(".nb", { y: -900, duration: .24, ease: "power2.in" }, 2.0); S.set(".hero", { opacity: 0 }, 2.38);
    S.show(".sg", 2.34); S.set(".sign", { x: 540, y: 960 }); S.ft(".sign", { scale: 2.5, rotation: -20 }, { scale: 1, rotation: -4, duration: .1, ease: "power3.in" }, 2.34); S.to(".sign", { keyframes: [{ scale: .93, rotation: -7, duration: .05 }, { scale: 1, rotation: -3, duration: .18, ease: "back.out(3)" }] }, 2.44); S.shake(2.44, 20);
    S.cap(c.caption); return S.el;
  };

  /* 6 · a crowd of coins protests on a hill behind a swinging sign */
  X.protest = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<img class="ec-photo bg" src="${c.bg}" alt="" /><div class="ec-top"></div>${stopSign(c.sign, 440)}<div class="cr">${minis(18, c.face)}</div>${hero(c.face)}<div class="ar">${"!?!?!?".split("").map((x) => `<div class="ec-bub" style="width:130px;height:110px;margin:-55px 0 0 -65px;border-radius:32px;font-size:84px;font-weight:900;color:#1d140c">${x}</div>`).join("")}</div>`);
    S.ft(".bg", { scale: 1.3 }, { scale: 1.05, duration: 1.8, ease: "power2.out" }, 0);
    const sp = []; for (let i = 0; i < 6; i++) sp.push([115 + i * 170, 1010, .8]); for (let i = 0; i < 6; i++) sp.push([40 + i * 200, 1125, .9]); [90, 250, 400, 690, 840, 990].forEach((x) => sp.push([x, 1250, .97]));
    S.set(".hero", { x: 540, y: 1900, scale: 1 }); S.C(.02, { y: 1230, rotation: 360 }, .4, "back.out(1.5)");
    S.all(".cr .ec-coin").forEach((m, i) => { const [x, y, s] = sp[i], t = .1 + ((i * 7) % 18) * .022; S.ft([m], { x: 540, y: 1700, scale: .2, rotation: i % 2 ? 300 : -300 }, { x, y, scale: s, rotation: 0, duration: .4, ease: "back.out(1.5)" }, t); S.to([m], { y: y - 30 - (i * 13) % 26, rotation: i % 2 ? 14 : -14, duration: .14 + ((i * 5) % 4) * .012, repeat: 13, yoyo: true, ease: "sine.inOut" }, t + .42); });
    S.to(".hero", { y: 1180, duration: .15, repeat: 13, yoyo: true, ease: "sine.inOut" }, .6);
    S.set(".sign", { x: 540, transformOrigin: "50% 260%" }); S.ft(".sign", { y: 1700, rotation: 0 }, { y: 690, rotation: -5, duration: .4, ease: "back.out(1.4)" }, .3); S.to(".sign", { rotation: 6, duration: .24, repeat: 8, yoyo: true, ease: "sine.inOut" }, .72);
    const b = S.all(".ar .ec-bub"); [[130, 860], [950, 850], [190, 690], [890, 680], [110, 540], [960, 530]].forEach(([x, y], i) => S.ft([b[i]], { x, y: y + 60, scale: 0, rotation: i % 2 ? 20 : -20 }, { y, scale: 1, rotation: i % 2 ? 6 : -6, duration: .28, ease: "back.out(2.4)" }, 1.1 + i * .13));
    S.cap(c.caption); return S.el;
  };

  /* 7 · one word of a rule is deleted and retyped */
  X.ruleEdit = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<div class="ec-slab r" style="left:80px;top:560px;width:920px;height:720px"><div class="ec-mono" style="left:52px;top:52px;color:#8f8069">${c.label}</div>${c.lines.map((l, i) => T(l, `left:48px;top:${118 + i * 94}px;font-size:82px`, "l")).join("")}
      <div class="bg" style="position:absolute;left:40px;top:410px;height:250px;font-weight:900;font-size:${c.size || 236}px;letter-spacing:-.055em;line-height:1;white-space:nowrap;display:flex;align-items:center">${[...c.from].map((x) => `<span class="o">${x}</span>`).join("")}${[...c.to].map((x) => `<span class="u ec-or">${x}</span>`).join("")}<span class="ca" style="width:12px;height:200px;margin-left:26px;border-radius:6px;background:#1d140c"></span></div></div>${hero(c.face)}`, "ec-ground");
    S.ft(".r", { scaleX: 0, scaleY: .8, rotation: -5 }, { scaleX: 1, scaleY: 1, rotation: 0, duration: .38, ease: "back.out(1.5)" }, 0); S.all(".l").forEach((e, i) => S.word([e], .14 + i * .08)); S.ft(".bg", { y: 60, scaleY: .4, opacity: 0 }, { y: 0, scaleY: 1, opacity: 1, duration: .3, ease: "back.out(2)", transformOrigin: "0% 100%" }, .36);
    S.set(".hero", { x: 540, y: 100, scale: .7, rotation: 0 }); S.C(.02, { x: 780, y: 400, rotation: 200 }, .26, "power2.out"); S.C(.28, { x: 905, y: 484, scale: .66, rotation: 360 }, .16, "power2.in"); S.sq(.44, .66);
    const os = S.all(".o"), us = S.all(".u"); S.set(us, { display: "none" }); [...os].reverse().forEach((e, i) => S.set([e], { display: "none" }, 1.1 + i * .09)); const t = 1.1 + os.length * .09 + .15; us.forEach((e, i) => S.set([e], { display: "inline-block" }, t + i * .1));
    for (let i = 0; i < 4; i++) S.set(".ca", { opacity: i % 2 }, .6 + i * .12); const e = t + us.length * .1; S.bump(".r", e, 1.04); S.C(e, { rotation: 330 }, .08); S.C(e + .08, { rotation: 385 }, .1); S.C(e + .18, { rotation: 360 }, .1); for (let i = 0; i < 4; i++) S.set(".ca", { opacity: i % 2 }, e + .35 + i * .16);
    S.cap(c.caption); return S.el;
  };

  /* 8 · it gets told off, spins the notes away and puts headphones on */
  X.headphones = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<img class="ec-photo bg" src="${c.bg}" alt="" /><div class="ec-top" style="height:1500px"></div><div class="ec-strip torn a" style="left:50px;top:440px">${c.notes[0]}</div><div class="ec-strip torn b" style="right:50px;top:600px">${c.notes[1]}</div>${hero(c.face)}
      <div class="ph ec-abs"><svg viewBox="0 0 460 460" width="460" height="460" style="position:absolute;left:-230px;top:-230px;overflow:visible"><path d="M55 235A175 175 0 0 1 405 235" fill="none" stroke="#d95a06" stroke-width="36" stroke-linecap="round"/><path d="M55 235A175 175 0 0 1 405 235" fill="none" stroke="#ff8a2e" stroke-width="24" stroke-linecap="round"/><path d="M62 200A170 170 0 0 1 300 74" fill="none" stroke="#ffd0a3" stroke-width="7" stroke-linecap="round"/><g><rect x="12" y="172" width="86" height="156" rx="40" fill="#d95a06"/><rect x="12" y="168" width="86" height="150" rx="40" fill="#ff8a2e"/><rect x="362" y="172" width="86" height="156" rx="40" fill="#d95a06"/><rect x="362" y="168" width="86" height="150" rx="40" fill="#ff8a2e"/><rect x="28" y="196" width="14" height="84" rx="7" fill="#ffd0a3"/><rect x="418" y="196" width="14" height="84" rx="7" fill="#ffd0a3"/></g></svg></div>`);
    const y = 1040; S.ft(".bg", { scale: 1.04 }, { scale: 1.14, duration: c.dur, ease: "none" }, 0); S.set(".hero", { x: 540, y: -200, scale: 1.3, rotation: -200 }); S.C(0, { y, rotation: 0 }, .32, "power2.in"); S.sq(.32, 1.3);
    S.ft(".a", { x: -1200, rotation: -14 }, { x: 0, rotation: -2, duration: .28, ease: "back.out(1.2)" }, .4); S.ft(".b", { x: 1200, rotation: 12 }, { x: 0, rotation: 1.5, duration: .28, ease: "back.out(1.2)" }, .72); S.sq(.98, 1.3);
    S.C(1.4, { rotation: 720 }, .5, "power2.inOut"); S.to(".b", { x: 1300, y: -260, rotation: 50, duration: .3, ease: "power2.in" }, 1.5); S.to(".a", { x: -1300, y: -200, rotation: -46, duration: .3, ease: "power2.in" }, 1.54); S.to(".hero", { scale: 1.72, duration: .3, ease: "back.out(1.6)" }, 1.62);
    S.ft(".ph", { x: 540, y: -260, scale: 1.5, rotation: -10 }, { y: y - 8, scale: 1.32, rotation: 0, duration: .32, ease: "power2.in" }, 1.92); S.to(".ph", { keyframes: [{ y: y + 14, duration: .05 }, { y, duration: .16, ease: "back.out(3)" }] }, 2.24); S.sq(2.24, 1.72, ".hero", .16);
    for (let i = 0; i < 4; i++) { const a = i % 2 ? 9 : -9; S.to(".ph", { rotation: i === 3 ? 0 : a, duration: .14, ease: "sine.inOut" }, 2.48 + i * .14); S.C(2.48 + i * .14, { rotation: 720 + (i === 3 ? 0 : a) }, .14, "sine.inOut"); }
    S.cap(c.caption); return S.el;
  };

  /* 9 · two chains whip across a slab and the coin becomes the padlock */
  X.padlock = (root, tl, t0, c) => {
    const link = (i) => i % 2 ? `<rect x="${i * 62 + 14}" y="42" width="66" height="16" rx="8" fill="#7b838a"/><rect x="${i * 62 + 14}" y="42" width="66" height="7" rx="3.5" fill="#dfe4e8"/>` : `<rect x="${i * 62}" y="20" width="96" height="60" rx="30" fill="none" stroke="#5b6268" stroke-width="20"/><rect x="${i * 62}" y="18" width="96" height="60" rx="30" fill="none" stroke="#b9c1c7" stroke-width="13"/>`;
    const chain = (k) => `<div class="ch ${k}" style="position:absolute;left:-255px;top:1100px;width:1590px;height:100px"><svg width="1590" height="100" viewBox="0 0 1590 100">${Array.from({ length: 26 }, (_, i) => link(i)).join("")}</svg></div>`;
    const S = make(root, tl, t0, `<div class="ec-slab m" style="left:80px;top:560px;width:920px;height:900px">${T(c.small, "left:48px;top:44px;font-size:82px")}<div class="go" style="position:absolute;left:36px;top:132px;font-weight:900;font-size:${c.size || 236}px;letter-spacing:-.06em;line-height:1;white-space:nowrap">${c.big}</div></div>${chain("c1")}${chain("c2")}
      <div class="sk ec-abs"><svg viewBox="0 0 460 460" width="460" height="460" style="position:absolute;left:-230px;top:-230px;overflow:visible" fill="none" stroke-linecap="round"><path d="M130 330V160A100 100 0 0 1 330 160V250" stroke="#6d747b" stroke-width="54"/><path d="M130 330V160A100 100 0 0 1 330 160V250" stroke="#c9d0d6" stroke-width="38"/><path d="M122 330V160A108 108 0 0 1 300 78" stroke="#fff" stroke-width="8"/></svg></div>${hero(c.face)}`, "ec-ground");
    const y = 1240; S.ft(".m", { y: -1500, rotation: -4 }, { y: 0, rotation: 0, duration: .4, ease: "back.out(1.1)" }, 0); S.set(".hero", { x: 1240, y, scale: 1.2, rotation: 300 }); S.C(.3, { x: 540, rotation: 0 }, .44, "power2.out");
    [["c1", 30, -1], ["c2", -30, 1]].forEach(([k, a, s], i) => { const r = a * Math.PI / 180, d = 1700 * s, Y = y - 1150; S.ft("." + k, { x: Math.cos(r) * d, y: Y + Math.sin(r) * d, rotation: a }, { x: 0, y: Y, rotation: a, duration: .24, ease: "power3.out" }, .86 + i * .12); S.to("." + k, { keyframes: [{ y: Y + 20, duration: .04 }, { y: Y - 10, duration: .06 }, { y: Y, duration: .16, ease: "back.out(3)" }] }, 1.4); S.to("." + k, { keyframes: [{ rotation: a + 1.6, duration: .05 }, { rotation: a - 1.4, duration: .05 }, { rotation: a, duration: .08 }] }, 2.05); });
    S.ft(".sk", { x: 540, y: y - 500, opacity: 0 }, { y: y - 120, opacity: 1, duration: .22, ease: "power2.out" }, 1.1); S.to(".sk", { y: y - 34, duration: .06, ease: "power3.in" }, 1.34); S.sq(1.4, 1.2); S.shake(1.4, 14); S.to(".go", { color: "#b9ad99", duration: .12 }, 1.4);
    for (let i = 0; i < 3; i++) S.to([S.q(".hero"), S.q(".sk")], { rotation: i === 2 ? 0 : i ? 7 : -7, duration: .08 }, 2.05 + i * .08);
    S.cap(c.caption); return S.el;
  };

  /* 10 · the coin fires messages to six others along dotted lines */
  X.relay = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<img class="ec-photo bg" src="${c.bg}" alt="" /><div class="ec-layer" style="background:rgba(12,8,6,.5)"></div><div class="ec-top"></div><svg width="1080" height="1920" style="position:absolute;left:0;top:0">${'<line stroke="#fffaf1" stroke-width="7" stroke-linecap="round" stroke-dasharray="4 20"/>'.repeat(6)}</svg><div class="six">${minis(6, c.face)}</div><div class="ms">${bubble.repeat(18)}</div>${hero(c.face)}`);
    const H = [540, 1000], P = [[540, 620], [872, 790], [872, 1210], [540, 1390], [208, 1210], [208, 790]], s = S.all(".six .ec-coin"), w = S.all("line"), m = S.all(".ms .ec-bub");
    S.ft(".bg", { scale: 1.18 }, { scale: 1.02, duration: c.dur, ease: "power1.out" }, 0); S.set(".hero", { x: 540, y: 1000, scale: .2, rotation: -300 }); S.C(0, { scale: 1, rotation: 0 }, .34, "back.out(1.6)");
    P.forEach(([x, y], i) => { const t = .3 + i * .07; S.ft([s[i]], { x, y, scale: 0, rotation: -160 }, { scale: 1, rotation: 0, duration: .3, ease: "back.out(2)" }, t); S.ft([w[i]], { attr: { x1: H[0], y1: H[1], x2: H[0], y2: H[1] } }, { attr: { x2: x, y2: y }, duration: .22, ease: "power2.out" }, t);
      [0, 1, 2].forEach((k) => { const e = [m[i * 3 + k]], a = .72 + i * .07 + k * .56, back = k === 1; S.show(e, a, a + .3); S.ft(e, back ? { x, y, scale: .5 } : { x: H[0], y: H[1], scale: .4 }, back ? { x: H[0], y: H[1], scale: 1, duration: .29, ease: "power1.in" } : { x, y, scale: 1, duration: .29, ease: "power1.in" }, a); if (!back) S.sq(a + .28, 1, [s[i]], .16); }); });
    for (let i = 0; i < 8; i++) S.sq(.74 + i * .22, 1, ".hero", .13);
    S.cap(c.caption); return S.el;
  };

  /* 11 · the coin drags a hidden second slab out from behind the first */
  X.hiddenSlab = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<div class="ec-slab o u" style="left:110px;top:1000px;width:860px;height:400px">${T(c.hidden.small, "left:44px;top:56px;font-size:78px;color:#fff")}<div style="position:absolute;left:34px;top:132px;font-size:${c.hidden.size || 236}px;font-weight:900;letter-spacing:-.058em;line-height:1;white-space:nowrap">${c.hidden.big}</div></div>
      <div class="ec-slab m" style="left:80px;top:560px;width:920px;height:440px">${T(c.front.small, "left:46px;top:56px;font-size:82px")}<div style="position:absolute;left:36px;top:146px;font-size:${c.front.size || 236}px;font-weight:900;letter-spacing:-.06em;line-height:1;white-space:nowrap">${c.front.big}</div></div>${hero(c.face)}`, "ec-ground");
    S.ft(".m", { x: -1100, rotation: -6 }, { x: 0, rotation: 0, duration: .36, ease: "back.out(1.2)" }, 0); S.set(".u", { y: -420 }); S.show(".u", .5); S.set(".hero", { x: 1240, y: 996, scale: .8, rotation: 500 }); S.C(.2, { x: 908, rotation: 0 }, .38, "power2.out");
    S.to(".u", { y: -330, duration: .22, ease: "back.out(2)" }, .8); [-30, 30, 0].forEach((r, i) => S.C(.82 + i * .1, { rotation: r }, .1)); S.to(".u", { y: 0, duration: .4, ease: "back.out(1.5)" }, 1.24); S.C(1.24, { y: 1404, rotation: 360 }, .4, "back.out(1.5)");
    S.to(".m", { keyframes: [{ y: -24, duration: .07 }, { y: 0, duration: .28, ease: "back.out(3)" }] }, 1.26); S.bump(".u", 1.85, 1.05); S.sq(1.85, .8);
    S.cap(c.caption); return S.el;
  };

  /* 12 · the video itself rewinds past its own earlier frames */
  X.rewind = (root, tl, t0, c) => {
    const n = c.frames.length, S = make(root, tl, t0, `<div class="rl ec-abs">${c.frames.map((f, i) => `<img src="${f}" alt="" style="position:absolute;left:0;top:${i * 1919}px;width:1080px;height:1920px;object-fit:cover" />`).join("")}</div><div class="ec-layer sh" style="background:rgba(12,8,6,.4)"></div><div class="ec-top"></div>
      <svg class="rw" width="420" height="240" viewBox="0 0 420 240" style="position:absolute;left:330px;top:1230px" fill="#fffaf1" stroke="#fffaf1" stroke-width="22" stroke-linejoin="round"><path d="M195 24V216L24 120z"/><path d="M396 24V216L225 120z"/></svg>${hero(c.face)}`);
    S.ft(".rl", { y: 0 }, { y: -(n - 1) * 1919, duration: 1.7, ease: "power2.inOut" }, .5); S.blur(".rl", "y", .72, 1.24, 22); S.set(".hero", { x: 540, y: 960, scale: .3, rotation: 0 }); S.C(.05, { scale: 1.5 }, .34, "back.out(1.6)"); S.C(.5, { rotation: -1800 }, 1.7, "power2.inOut");
    S.pop(".rw", .3); for (let i = 0; i < 8; i++) S.to(".rw", { x: i % 2 ? 0 : -28, duration: .12 }, .62 + i * .16); S.to(".rw", { scale: 0, duration: .16, ease: "power2.in" }, 2.1); S.to(".sh", { opacity: 0, duration: .3 }, 2.1); S.sq(2.22, 1.5); S.C(2.5, { scale: 1.2 }, .3, "back.out(2)");
    S.cap(c.caption); return S.el;
  };

  /* 13 · a shield with an eye drops in front of the pushed slab and splits it */
  X.shield = (root, tl, t0, c) => {
    const half = (k, l, off) => `<div class="${k} hf" style="position:absolute;left:${l}px;top:1230px;width:220px;height:210px;overflow:hidden"><div class="ec-slab" style="left:${off}px;top:0;width:440px;height:210px;box-shadow:inset 0 3px 0 #fff,inset 0 -10px 0 rgba(90,50,20,.13)"><div style="width:440px;text-align:center;font-size:${c.size || 104}px;font-weight:900;letter-spacing:-.055em;line-height:206px">${c.word}</div></div></div>`;
    const S = make(root, tl, t0, `<div style="position:absolute;left:0;top:1440px;width:1080px;height:480px;background:linear-gradient(#33210f,#1a110a)"></div><div class="ec-layer" style="overflow:visible;transform:scale(1.35);transform-origin:540px 1440px">${half("hL", 315, 0)}${half("hR", 535, -220)}
      <div class="sd" style="position:absolute;left:320px;top:930px;width:440px;height:506px"><svg width="440" height="506" viewBox="0 0 400 460"><path d="M200 8 386 66V226C386 340 306 418 200 452 94 418 14 340 14 226V66z" fill="#26282b" stroke="#6b7077" stroke-width="14" stroke-linejoin="round"/><path d="M200 44 352 92V226C352 318 288 384 200 414 112 384 48 318 48 226V92z" fill="#3a3d42"/><path d="M80 214Q200 96 320 214 200 332 80 214z" fill="#fffaf1"/><g class="iris"><circle cx="200" cy="214" r="54" fill="#ff7a1a"/><circle cx="200" cy="214" r="26" fill="#1d140c"/><circle cx="216" cy="198" r="9" fill="#fff"/></g></svg></div>${hero(c.face)}</div>`, "ec-ground");
    const f = 1337, hit = 1.62; S.ft(".hf", { x: -860 }, { x: -240, duration: .4, ease: "power2.out" }, 0); S.set(".hero", { x: -650, y: f, scale: .9, rotation: -600 }); S.C(0, { x: -30, rotation: -100 }, .4, "power2.out"); S.to(".hf", { x: 0, duration: hit - .52, ease: "power1.in" }, .5); S.C(.5, { x: 210, rotation: 40 }, hit - .52, "power1.in");
    S.ft(".sd", { y: -1500, rotation: -20 }, { y: -190, rotation: 0, duration: .4, ease: "back.out(1.2)" }, .6); S.to(".iris", { keyframes: [{ x: -34, duration: .16 }, { x: 30, duration: .2 }, { x: 0, y: 12, duration: .12 }] }, 1.0); S.to(".sd", { y: -260, duration: .14, ease: "power2.out" }, hit - .22); S.to(".sd", { y: 0, duration: .08, ease: "power3.in" }, hit - .08); S.sq(hit, 1, ".sd"); S.shake(hit, 22);
    [["hL", -1], ["hR", 1]].forEach(([k, s]) => { S.to("." + k, { x: 260 * s, y: -210, rotation: 50 * s, duration: .24, ease: "power2.out" }, hit); S.to("." + k, { x: 440 * s, y: 900, rotation: 155 * s, duration: .44, ease: "power2.in" }, hit + .24); });
    S.C(hit, { x: 230, scale: .72, y: f - 130, rotation: -100 }, .16, "power2.out"); S.C(hit + .16, { x: 232, y: f + 20, rotation: -200 }, .16, "power2.in"); S.C(hit + .32, { y: f - 24 }, .1); S.C(hit + .42, { y: f + 20 }, .1, "power2.in");
    S.cap(c.caption); return S.el;
  };

  /* 14 · eighty message bubbles counted out one by one */
  X.bubbles = (root, tl, t0, c) => {
    const n = c.count, S = make(root, tl, t0, `<div class="nb ec-layer">${T(c.before, "left:80px;top:262px")}<div class="ec-num n" style="left:60px;top:366px">0</div>${T(c.after, "left:600px;top:586px")}</div><div class="bs">${bubble.repeat(n)}</div>${hero(c.face)}`, "ec-ground");
    S.word(".nb .ec-thin:first-child", 0); S.big(".n", .06); S.count(".n", 0, n, .2, 1.3); S.bump(".n", 1.5, 1.08); S.word(".nb .ec-thin:last-child", 1.5); S.set(".hero", { x: 540, y: 1160, scale: .2, rotation: 0 }); S.C(0, { scale: .8, rotation: 200 }, .3, "back.out(1.6)"); for (let i = 0; i < 6; i++) S.sq(.34 + i * .2, .8, ".hero", .13);
    S.all(".bs .ec-bub").forEach((b, i) => { const x = 90 + (i % 10) * 100, y = 830 + Math.floor(i / 10) * 92, t = .2 + ((i * 37) % n) * (1.2 / n); S.show([b], t); S.ft([b], { x: 540, y: 1160, scale: .2, rotation: 0 }, { x, y, scale: 1, rotation: ((i * 7) % 9) - 4, duration: .32, ease: "back.out(1.4)" }, t); S.to([b], { y: y - 16, duration: .1, repeat: 1, yoyo: true, ease: "sine.inOut" }, 1.85 + (i % 10) * .025); S.to([b], { y: y + 1500, rotation: i % 2 ? 90 : -90, duration: .42, ease: "power2.in" }, c.dur - .62 + ((i * 13) % 20) * .008); });
    S.cap(c.caption); return S.el;
  };

  /* 15 · the coin hops across people and lights each one up as it tags them */
  X.tag = (root, tl, t0, c) => {
    const P = [[270, 900], [540, 900], [810, 900], [945, 1130], [675, 1130], [405, 1130], [135, 1130]], S = make(root, tl, t0, `<div class="nb ec-layer">${T(c.before, "left:80px;top:262px")}<div class="ec-num n" style="left:60px;top:366px">0</div>${T(c.after, "left:350px;top:586px")}</div><div class="ds">${person.repeat(7)}</div>${hero(c.face)}`, "ec-ground");
    S.word(".nb .ec-thin:first-child", 0); S.big(".n", .1); S.word(".nb .ec-thin:last-child", 1.75); S.set(".hero", { x: -120, y: 700, scale: .55, rotation: -500 }); S.C(.2, { x: 270, y: 730, rotation: -200 }, .3, "power2.inOut");
    S.all(".ds .ec-disc").forEach((d, i) => { const [x, y] = P[i], t = .55 + i * .17, b = [d.querySelector("b")]; S.ft([d], { x, y: y - 1300, rotation: -90 }, { y, rotation: 0, duration: .34, ease: "back.out(1.2)" }, i * .04); S.set(b, { opacity: 0 }); S.set(b, { opacity: 1 }, t + .16); S.sq(t + .16, 1, [d], .2); S.C(t, { x: i ? (x + P[i - 1][0]) / 2 : x, y: y - 220, rotation: -200 + i * 90 }, .08, "power1.out"); S.C(t + .08, { x, y: y - 70 }, .08, "power1.in"); S.set(".n", { textContent: i + 1 }, t + .16); });
    S.bump(".n", 1.75, 1.08); S.C(1.8, { x: 540, y: 1015, scale: .7, rotation: 720 }, .34, "back.out(1.6)");
    S.cap(c.caption); return S.el;
  };

  /* 16 · the coin smashes a picture into jigsaw pieces, waits as a timer, and the picture comes back together */
  X.jigsaw = (root, tl, t0, c) => {
    const N = c.grid || 6, K = 840, u = K / N, id = "jg" + Math.round(t0 * 100), rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
    const tab = (r, k) => (rnd(r * 17 + k * 31) > .5 ? 1 : -1), edge = (x0, y0, x1, y1, s) => { if (!s) return `L${x1} ${y1}`; const dx = x1 - x0, dy = y1 - y0, nx = -dy, ny = dx, p = (a, b) => `${(x0 + dx * a + nx * b * s).toFixed(1)} ${(y0 + dy * a + ny * b * s).toFixed(1)}`; return `L${p(.38, 0)}C${p(.44, .06)} ${p(.3, .22)} ${p(.5, .22)}C${p(.7, .22)} ${p(.56, .06)} ${p(.62, 0)}L${x1} ${y1}`; };
    const V = (r, k) => (k <= 0 || k >= N ? 0 : tab(r + 50, k)), Hh = (r, k) => (r <= 0 || r >= N ? 0 : tab(r, k + 90)); let defs = "", ps = "";
    for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) { const x = k * u, y = r * u, d = `M${x} ${y}` + edge(x, y, x + u, y, Hh(r, k)) + edge(x + u, y, x + u, y + u, V(r, k + 1)) + edge(x + u, y + u, x, y + u, -Hh(r + 1, k)) + edge(x, y + u, x, y, -V(r, k)) + "Z"; defs += `<clipPath id="${id}_${r}_${k}"><path d="${d}"/></clipPath>`; ps += `<g class="pc"><g clip-path="url(#${id}_${r}_${k})"><image href="${c.picture}" width="${K}" height="${K}" preserveAspectRatio="xMidYMid slice"/></g><path d="${d}" fill="none" stroke="rgba(20,14,8,.55)" stroke-width="2.5"/></g>`; }
    const S = make(root, tl, t0, `<svg width="${K}" height="${K}" viewBox="0 0 ${K} ${K}" style="position:absolute;left:120px;top:560px;overflow:visible"><defs>${defs}</defs>${ps}</svg><svg class="pg" width="420" height="420" viewBox="0 0 420 420" style="position:absolute;left:330px;top:770px" fill="none" stroke-width="26" stroke-linecap="round"><circle cx="210" cy="210" r="170" stroke="rgba(255,250,241,.25)"/><path class="pr" d="M210 40A170 170 0 1 1 209.9 40" stroke="#ff7a1a" pathLength="1" stroke-dasharray="1 2"/></svg>${hero(c.face)}`, "ec-ground");
    const y = 980; S.set(".hero", { x: 540, y: -200, scale: 1.7, rotation: 0 }); S.C(.12, { y, scale: 1.3, rotation: 300 }, .28, "power3.in"); S.sq(.4, 1.2); S.shake(.4, 20);
    S.all(".pc").forEach((p, i) => { const r = Math.floor(i / N), k = i % N, a = Math.atan2(r - N / 2 + .5, k - N / 2 + .5) + (rnd(i) - .5) * .9, d = 230 + rnd(i + 40) * 330, X1 = Math.cos(a) * d, cy = 560 + (r + .5) * u, y1 = cy + Math.sin(a) * d * 1.25, Y1 = (y1 < 225 || y1 > 480 ? y1 : y1 < 340 ? 195 : 500) - cy, R1 = (rnd(i + 80) - .5) * 320, o = `${(k + .5) * u} ${(r + .5) * u}`, back = 1.5 + ((i * 11) % (N * N)) * (.75 / (N * N));
      gsap.set(p, { svgOrigin: o }); S.to([p], { x: X1, y: Y1, rotation: R1, scale: .82, duration: .5, ease: "power3.out" }, .4); S.to([p], { x: X1 * 1.05, y: Y1 * 1.05 + 14, rotation: R1 + 14, duration: back - .92, ease: "sine.inOut" }, .92); S.to([p], { x: 0, y: 0, rotation: 0, scale: 1, duration: .34, ease: "back.out(1.2)" }, back); });
    S.C(.72, { scale: .95, rotation: 600 }, .3, "back.out(1.5)"); S.pop(".pg", .72); S.ft(".pr", { strokeDashoffset: 1 }, { strokeDashoffset: .02, duration: 1.5, ease: "none" }, .82); S.C(1.04, { rotation: 1300 }, 1.3, "none"); S.to(".pg", { scale: 0, duration: .18, ease: "power2.in" }, 2.36); S.C(2.4, { y: 1450, scale: .7, rotation: 1660 }, .34, "back.out(1.5)"); S.sq(2.74, .7);
    S.cap(c.caption); return S.el;
  };

  /* 17 · a hard hat, cones and warning tape bury the coin */
  X.careful = (root, tl, t0, c) => {
    const cone = '<div class="cn ec-abs" style="width:170px;height:200px;margin:-200px 0 0 -85px"><svg width="170" height="200" viewBox="0 0 170 200"><path d="M70 6h30l44 170H26z" fill="#ff7a1a"/><path d="M58 52h54l11 40H47zM38 128h94l9 34H29z" fill="#fffaf1"/><rect x="4" y="172" width="162" height="28" rx="12" fill="#e65f08"/></svg></div>';
    const line = Array(6).fill(c.word).join(" &nbsp;•&nbsp; "), S = make(root, tl, t0, `<div style="position:absolute;left:0;top:1316px;width:1080px;height:604px;background:linear-gradient(#2c1c10,#1a110a)"></div>${cone.repeat(4)}${hero(c.face)}<div class="ht" style="position:absolute;left:325px;top:780px"><svg width="430" height="250" viewBox="0 0 430 250"><path d="M52 200C52 84 122 22 215 22S378 84 378 200z" fill="#ff7a1a"/><path d="M176 20h78v110h-78z" fill="#ffa25a"/><path d="M106 74c-20 26-30 60-30 96" stroke="#ffc190" stroke-width="14" fill="none" stroke-linecap="round"/><rect x="6" y="184" width="418" height="50" rx="25" fill="#e65f08"/></svg></div>
      ${[["o", 1290], ["", 700], ["g", 1060], ["o", 860], ["", 1200]].map(([k, y]) => `<div class="ec-tape ${k}" style="top:${y}px">${line}</div>`).join("")}`, "ec-ground");
    S.set(".hero", { x: 540, y: -220, scale: 1.6, rotation: 0 }); S.C(0, { y: 1130, rotation: 180 }, .32, "power2.in"); S.sq(.32, 1.6); S.shake(.32, 14); const cn = S.all(".cn");
    [[170, 1370, 1.1], [910, 1370, 1.1], [330, 1480, 1.35], [750, 1480, 1.35]].forEach(([x, y, s], i) => { S.ft([cn[i]], { x, y: y - 1800, scale: s, rotation: 20 }, { y, rotation: 0, duration: .24, ease: "power2.in" }, .44 + i * .12); S.to([cn[i]], { keyframes: [{ scaleY: s * .8, duration: .05 }, { scaleY: s, duration: .2, ease: "back.out(3)" }], transformOrigin: "50% 100%" }, .68 + i * .12); });
    S.ft(".ht", { y: -1100, rotation: -30 }, { y: 0, rotation: -4, duration: .24, ease: "power2.in" }, 1.02); S.sq(1.26, 1.6); S.to(".ht", { keyframes: [{ y: 26, duration: .05 }, { y: 0, duration: .22, ease: "back.out(3)" }] }, 1.26);
    const tp = S.all(".ec-tape"); [[1.5, -9, 1], [1.7, 11, -1], [1.88, 6, 1], [2.06, -14, -1], [2.24, -4, 1]].forEach(([t, r, s], i) => { S.ft([tp[i]], { x: -1750 * s, rotation: r }, { x: 0, rotation: r, duration: .22, ease: "power3.out" }, t); S.C(t + .12, { x: 540 + 14 * s }, .04); S.C(t + .16, { x: 540 }, .1); }); S.to(tp, { keyframes: [{ scaleX: .985, duration: .05 }, { scaleX: 1, duration: .12 }] }, 2.6);
    S.cap(c.caption); return S.el;
  };

  /* 18 · every box gets ticked, then ticked again on the way back */
  X.doubleTicks = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<div class="ks ec-layer" style="transform-origin:540px 990px">${'<div class="ec-tick"><svg viewBox="0 0 120 100"><path class="k1" d="M10 54 34 80 78 22" stroke="#1d140c" pathLength="1" stroke-dasharray="1 2"/><path class="k2" d="M54 74 62 82 112 22" stroke="#ff7a1a" pathLength="1" stroke-dasharray="1 2"/></svg></div>'.repeat(30)}</div>${hero(c.face)}`, "ec-ground");
    S.all(".ec-tick").forEach((e, i) => { const x = 140 + (i % 5) * 200, y = 545 + Math.floor(i / 5) * 178, o = (i % 5) + Math.floor(i / 5), t1 = .16 + o * .08, t2 = 1.2 + (9 - o) * .07; S.ft([e], { x, y, scale: 0, rotation: -30 }, { scale: 1, rotation: 0, duration: .28, ease: "back.out(2)" }, t1 - .12); [[".k1", t1 + .06], [".k2", t2]].forEach(([k, t]) => { const p = [e.querySelector(k)]; S.set(p, { opacity: 0 }); S.set(p, { opacity: 1 }, t); S.ft(p, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .16 }, t); }); S.sq(t2 + .06, 1, [e], .2); });
    S.set(".hero", { x: 0, y: 420, scale: .6, rotation: 0 }); S.C(.1, { x: 940, y: 1435, rotation: 900 }, .86, "power1.inOut"); S.C(1.16, { x: 140, y: 545, rotation: 0 }, .74, "power1.inOut"); S.C(1.96, { x: 540, y: 990, scale: 1.5, rotation: 360 }, .34, "back.out(1.6)");
    S.to(".ks", { keyframes: [{ rotation: 2, scale: 1.03, duration: .07 }, { rotation: -2, duration: .09 }, { rotation: 0, scale: 1, duration: .14 }] }, 1.98);
    S.cap(c.caption); return S.el;
  };

  /* 19 · the coin drops into a slot and the grey picture and plan names switch on */
  X.coinSlot = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<div class="ec-slab d" style="left:80px;top:640px;width:920px;height:760px"><div style="position:absolute;left:325px;top:16px;width:270px;height:16px;border-radius:8px;background:#2a1f15"></div>${T(c.small, "left:44px;top:70px;font-size:92px")}<div class="v ec-num" style="left:34px;top:166px;font-size:${c.size || 220}px;letter-spacing:-.057em;line-height:1">${c.big}</div>
      <div style="position:absolute;left:40px;top:436px;width:430px;display:flex;flex-wrap:wrap;gap:12px">${c.chips.map((x) => `<div class="ec-chip">${x}</div>`).join("")}</div><div style="position:absolute;right:28px;top:62px;width:420px;height:670px;border-radius:24px;overflow:hidden"><img class="cl pi" src="${c.img}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" /><img class="bw pi" src="${c.img}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:grayscale(1) brightness(.7)" /></div></div>`, "ec-ground");
    S.el.insertAdjacentHTML("afterbegin", hero(c.face)); const a = S.q(".hero"); a.style.zIndex = 0; S.q(".d").style.zIndex = 1;
    S.ft(".d", { y: 1400, rotation: 6 }, { y: 0, rotation: 0, duration: .42, ease: "back.out(1.2)" }, 0); S.set(".hero", { x: 540, y: -160, scale: .8, rotation: -360 }); S.C(.2, { y: 520, rotation: 0 }, .34, "power2.out"); S.C(.6, { y: 480, rotation: 180 }, .3, "power1.out"); S.C(.9, { y: 520, rotation: 360 }, .26, "power1.in");
    S.ft(".pi", { scale: 1.3 }, { scale: 1.04, duration: 1.1, ease: "power2.out" }, .05); S.to(".pi", { scale: 1.16, duration: c.dur - 1.2, ease: "none" }, 1.2); S.word(".d .ec-thin", .3); S.pop(".v", .5); S.all(".ec-chip").forEach((e, i) => { S.pop([e], .6 + i * .08, 1, 0, .26); S.ft([e], { opacity: .3 }, { opacity: 1, duration: .08 }, 1.66 + i * .07); S.bump([e], 1.66 + i * .07, 1.16); });
    S.C(1.3, { y: 450 }, .16, "power2.out"); S.C(1.46, { y: 860, scaleX: .8 }, .14, "power2.in"); S.to(".d", { keyframes: [{ y: 26, duration: .05 }, { y: 0, duration: .24, ease: "back.out(3)" }] }, 1.58); S.to(".bw", { opacity: 0, duration: .26 }, 1.62);
    S.cap(c.caption); return S.el;
  };

  /* 20 · a hundred red dots turn orange: one dot is one percent */
  X.hundredDots = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<div class="nb ec-layer"><div class="ec-num n" style="left:66px;top:290px;font-size:280px;letter-spacing:-18px">0%</div>${T(c.after, "left:690px;top:424px")}</div><div class="ec-mono" style="left:84px;top:572px">${c.unit}</div><div class="ds">${'<div class="ec-dot"><i></i><b></b></div>'.repeat(100)}</div>
      <div class="ln ec-abs"><svg width="560" height="560" viewBox="0 0 560 560" fill="none" style="position:absolute;left:-230px;top:-230px"><path d="M372 372 520 520" stroke="#e65f08" stroke-width="64" stroke-linecap="round"/><circle cx="230" cy="230" r="196" fill="rgba(255,250,241,.1)" stroke="#2a2b2e" stroke-width="30"/><circle cx="230" cy="230" r="196" stroke="#8a8f96" stroke-width="8"/></svg></div>${hero(c.face)}`, "ec-ground");
    const v = c.value, miss = new Set(); for (let i = 0; miss.size < 100 - v; i++) miss.add((8 + i * 17 + Math.floor(i / 3) * 5) % 100); const row = (i) => Math.floor(i / 10), at = (i) => .95 + row(i) * .11 + (row(i) % 2 ? 9 - i % 10 : i % 10) * .01;
    S.set(".hero", { x: 540, y: -160, scale: 1.4, rotation: 0 }); S.C(0, { x: 220, y: 700, rotation: 300 }, .4, "power2.inOut"); S.set(".hero", { opacity: 0 }, .5); S.pop(".ln", .42, .8, 0, .28); S.set(".ln", { x: 220, y: 700 });
    S.all(".ec-dot").forEach((e, i) => { const x = 153 + (i % 10) * 86, y = 680 + row(i) * 84, b = [e.querySelector("b")], t = .1 + ((i * 37) % 100) * .006; S.ft([e], { x, y, scale: 0 }, { scale: 1, duration: .24, ease: "back.out(2.4)" }, t); S.set(b, { opacity: 0 }); if (!miss.has(i)) { S.set(b, { opacity: 1 }, at(i)); S.to([e], { keyframes: [{ scale: 1.4, duration: .05 }, { scale: 1, duration: .16, ease: "back.out(3)" }] }, at(i)); } else S.to([e], { keyframes: [{ scale: 1.35, duration: .09 }, { scale: 1, duration: .12 }, { scale: 1.35, duration: .09 }, { scale: 1, duration: .12 }] }, 2.3); });
    S.to(".ln", { keyframes: [{ x: 860, y: 800, duration: .3 }, { x: 220, y: 980, duration: .3 }, { x: 860, y: 1180, duration: .3 }, { x: 240, y: 1420, duration: .28 }], ease: "sine.inOut" }, .9); S.to(".ln", { x: 1500, y: 1500, duration: .3, ease: "power2.in" }, 2.1);
    S.big(".n", .6); S.count(".n", 0, v, .95, 1.1, "%"); S.bump(".n", 2.08, 1.08); S.word(".nb .ec-thin", 2.0); S.fade(".ec-mono", .7);
    S.cap(c.caption); return S.el;
  };

  /* 21 · two bars to scale; the coin hops from the old one to the new one */
  X.twoBars = (root, tl, t0, c) => {
    const base = 1470, k = 800 / Math.max(c.a.value, c.b.value), [ha, hb] = [c.a.value * k, c.b.value * k].map(Math.round), bar = (cl, x, h, r, s) => `<div class="ec-slab ${s} ${cl}" style="left:${x}px;top:${base - h}px;width:380px;height:${h}px;border-radius:30px 30px 0 0;transform-origin:50% 100%"><div style="position:absolute;left:26px;top:26px;font-size:128px;font-weight:900;letter-spacing:-7px;line-height:1;white-space:nowrap">${r.value}${c.suffix || ""}</div><div class="ec-thin" style="left:34px;top:156px;font-size:54px;letter-spacing:-2px">${r.name}</div></div>`;
    const S = make(root, tl, t0, bar("A", 130, ha, c.a, "g") + bar("B", 570, hb, c.b, "o") + `<div style="position:absolute;left:0;top:${base}px;width:1080px;height:450px;background:linear-gradient(#33210f,#1a110a)"></div><div class="ec-mono" style="left:84px;top:${base + 34}px">${c.source}</div>${hero(c.face)}`, "ec-ground");
    S.ft(".A", { scaleY: 0 }, { scaleY: 1, duration: .42, ease: "back.out(1.4)" }, .1); S.set(".hero", { x: 320, y: -160, scale: .65, rotation: 0 }); S.C(.3, { y: base - ha - 72, rotation: 200 }, .3, "power2.in"); S.sq(.6, .65); S.ft(".B", { scaleY: 0 }, { scaleY: .1, duration: .2, ease: "power2.out" }, .7); S.to(".B", { scaleY: 1, duration: .46, ease: "back.out(1.4)" }, 1.15);
    S.C(1.12, { x: 540, y: base - hb - 280, rotation: 440 }, .26, "power2.out"); S.C(1.38, { x: 760, y: base - hb - 72, rotation: 640 }, .24, "power2.in"); S.sq(1.62, .65); S.C(1.95, { y: base - hb - 170, rotation: 820 }, .18); S.C(2.13, { y: base - hb - 72, rotation: 1000 }, .16, "power2.in"); S.sq(2.29, .65); S.fade(".ec-mono", .6);
    S.cap(c.caption); return S.el;
  };

  /* 22 · the coin becomes the face of an alarm clock, runs to the deadline and rings */
  X.alarm = (root, tl, t0, c) => {
    const tick = Array.from({ length: 12 }, (_, i) => `<line x1="400" y1="${i % 3 ? 118 : 112}" x2="400" y2="${i % 3 ? 150 : 168}" stroke="#1d140c" stroke-width="${i % 3 ? 10 : 18}" stroke-linecap="round" transform="rotate(${i * 30} 400 400)"/>`).join("");
    const S = make(root, tl, t0, `${hero(c.face)}<div class="ck ec-abs"><svg viewBox="0 0 800 800" width="800" height="800" style="position:absolute;left:-400px;top:-400px;overflow:visible"><g class="bl"><path d="M150 176A120 120 0 0 1 330 74zM650 176A120 120 0 0 0 470 74z" fill="#e65f08"/><rect x="386" y="22" width="28" height="70" rx="12" fill="#e65f08"/></g><path d="M196 656 140 742M604 656 660 742" stroke="#e65f08" stroke-width="40" stroke-linecap="round"/><circle cx="400" cy="400" r="318" fill="none" stroke="#ff7a1a" stroke-width="46"/><circle cx="400" cy="400" r="318" fill="none" stroke="#ffb27a" stroke-width="8"/>${tick}<line class="hh" x1="400" y1="400" x2="400" y2="250" stroke="#1d140c" stroke-width="30" stroke-linecap="round"/><line class="mh" x1="400" y1="400" x2="400" y2="180" stroke="#1d140c" stroke-width="18" stroke-linecap="round"/><circle cx="400" cy="400" r="26" fill="#ff7a1a"/></svg></div>`, "ec-ground");
    const y = 1080, h = c.hour * 30; S.set(".hero", { x: -200, y, scale: .8, rotation: -600 }); S.C(0, { x: 540, scale: 2.7, rotation: 0 }, .46, "power3.inOut"); S.to(".hero > span", { opacity: .14, duration: .3 }, .3); S.ft(".ck", { x: 540, y, scale: 0, rotation: -120 }, { scale: 1, rotation: 0, duration: .44, ease: "back.out(1.5)" }, .3); S.set([S.q(".hh"), S.q(".mh")], { svgOrigin: "400 400" });
    S.ft(".mh", { rotation: 0 }, { rotation: 360 * c.hour, duration: 1.3, ease: "power2.inOut" }, .7); S.ft(".hh", { rotation: 0 }, { rotation: h, duration: 1.3, ease: "power2.inOut" }, .7); S.bump(".ck", 2.0, 1.06); S.sq(2.0, 2.7);
    for (let i = 0; i < 13; i++) { const d = i === 12 ? 0 : i % 2 ? 14 : -14; S.to([S.q(".ck"), S.q(".hero")], { x: 540 + d, duration: .045, ease: "none" }, 2.32 + i * .06); S.to(".bl", { rotation: d / 3, svgOrigin: "400 400", duration: .045, ease: "none" }, 2.32 + i * .06); }
    S.cap(c.caption); return S.el;
  };

  /* 23 · twelve coins circle the logo and the Follow button gets clicked */
  X.follow = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<div class="ob ec-abs" style="left:540px;top:740px">${minis(12, c.face)}</div><div class="lg" style="position:absolute;left:370px;top:570px;width:340px;height:340px;border-radius:50%;overflow:hidden;border:10px solid #fffaf1;background:#111213;display:flex;align-items:center;justify-content:center;font-size:150px;font-weight:900;letter-spacing:-9px">${c.logo ? `<img src="${c.logo}" alt="" style="width:100%;height:100%;object-fit:cover" />` : c.initials}</div>
      <div class="hd" style="position:absolute;left:0;top:1010px;width:1080px;text-align:center;font-size:${c.size || 124}px;font-weight:900;letter-spacing:-.052em;line-height:1">${c.handle}</div>${["o|Follow|f1", "g|Following ✓|f2"].map((x) => { const [k, w, n] = x.split("|"); return `<div class="ec-slab ${k} ${n}" style="left:330px;top:1190px;width:420px;height:118px;text-align:center;font-size:56px;font-weight:800;letter-spacing:-2px;line-height:112px">${w}</div>`; }).join("")}${hero(c.face)}
      <div class="cu ec-abs"><svg width="190" height="230" viewBox="0 0 190 230"><path d="M14 10V176L56 138 84 208 118 194 90 126 148 124z" fill="#fff" stroke="#111213" stroke-width="13" stroke-linejoin="round"/></svg></div>`, "ec-ground");
    S.all(".ob .ec-coin").forEach((m, i) => { const a = i * Math.PI / 6; S.ft([m], { x: Math.cos(a) * 900, y: Math.sin(a) * 900, scale: .6 }, { x: Math.cos(a) * 238, y: Math.sin(a) * 238, scale: .34, duration: .5, ease: "back.out(1.2)" }, .04 + i * .015); }); S.ft(".ob", { rotation: -90 }, { rotation: 0, duration: .62, ease: "power2.out" }, .04); S.to(".ob", { rotation: 40 * c.dur, duration: c.dur - .66, ease: "none" }, .66);
    S.pop(".lg", .1, 1, 0, .4); S.ft(".hd", { y: 120, opacity: 0, scale: .6 }, { y: 0, opacity: 1, scale: 1, duration: .36, ease: "back.out(1.8)" }, .45); S.ft(".f1", { scaleX: 0 }, { scaleX: 1, duration: .32, ease: "back.out(1.6)" }, .75); S.set(".hero", { x: 540, y: 2050, scale: .42, rotation: 0 }); S.C(.6, { x: 200, y: 1249, rotation: 360 }, .5, "back.out(1.3)");
    const k = 1.62; S.ft(".cu", { x: 1150, y: 1560, scale: 1 }, { x: 640, y: 1240, duration: .46, ease: "power3.out" }, 1.1); S.to(".cu", { scale: .82, duration: .07, repeat: 1, yoyo: true, transformOrigin: "10% 10%" }, k); S.to(".f1", { scale: .92, duration: .07 }, k); S.set(".f1", { autoAlpha: 0 }, k + .08); S.show(".f2", k + .08); S.ft(".f2", { scale: .92 }, { scale: 1, duration: .3, ease: "back.out(3)" }, k + .08); S.to(".cu", { x: 1180, y: 1500, duration: .34, ease: "power2.in" }, k + .45); S.C(k + .05, { y: 1218, rotation: 540 }, .14); S.C(k + .19, { y: 1249, rotation: 720 }, .14, "power2.in"); S.bump(".lg", k + .6, 1.06);
    S.cap(c.caption); return S.el;
  };

  /* 24 · caption alone: thin words, one marker word, coin bouncing on the beat */
  X.caption = (root, tl, t0, c) => {
    const S = make(root, tl, t0, `<img class="ec-photo bg" src="${c.bg}" alt="" /><div class="ec-top"></div>${hero(c.face)}`);
    S.ft(".bg", { scale: 1.02 }, { scale: 1.12, duration: c.dur, ease: "none" }, 0); S.set(".hero", { x: -140, y: 1150, scale: 1, rotation: -300 }); S.C(0, { x: 540, rotation: 0 }, .5, "power2.out");
    c.captions.forEach((k) => { S.cap(k); const n = (k.text || "").split(" ").filter(Boolean).length, t = k.keyAt ?? k.at + n * (k.gap || .11); S.C(t - .1, { y: 1030 }, .1); S.C(t, { y: 1150, rotation: "+=180" }, .12, "power2.in"); S.sq(t + .12, 1); }); return S.el;
  };
})();
