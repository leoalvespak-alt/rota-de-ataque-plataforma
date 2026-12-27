/* Cobalt Grid scenes: CG.scene.<name>(root, tl, t0, cfg). Load gsap, cg-kit.js and cg-art.js first.
   root = an empty .cg-layer, t0 = when the scene starts on the timeline, cfg = copy, times and image slots.
   Word times inside cfg.lines are seconds from t0. Times were read off the reference at 30 fps. */
(() => {
  const { E, captions, paper, navy, navySmall, slot } = CG;
  const el = (html) => { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; };
  const add = (root, html) => root.appendChild(el(html));
  const shift = (lines, t0) => lines.map((L) => Object.assign({}, L, { words: L.words.map((w) => Object.assign({}, w, { at: w.at + t0 })) }));
  const say = (root, tl, t0, lines, o = {}) => {
    const host = add(root, `<div class="cg-layer ${o.video ? "on-video" : ""}"></div>`);
    captions(tl, host, shift(lines, t0), { f: o.f, out: o.out === undefined ? undefined : t0 + o.out });
    return host;
  };
  /** speaker layer; moves = [{ at, to, dur, ease, from }]. 1 = wide, 1.25 = tight, 1.35 = opening frame
      src = a pose letter (a talking, b hand up, c listening, d smiling) or your own image; poses = [{ at, src }] swaps it on a hard cut
      (opacity, not visibility: a visible child would show through a hidden scene).
      idle = a very slow push so a still photo stays alive; set 0 for real footage, which should hold still between moves */
  const presenter = (root, tl, t0, { src, moves = [], start = 1, origin = "50% 50%", poses = [], idle = .012, dur = 3 } = {}) => {
    const cam = add(root, `<div class="cg-layer" style="transform-origin:${origin}"></div>`), list = [{ at: 0, src }, ...poses];
    const hold = add(cam, `<div class="cg-layer cg-face" style="transform-origin:50% 34%">${list.map((p, i) => `<img src="${CG.face(p.src)}" alt=""${i ? ' style="opacity:0"' : ""}>`).join("")}</div>`), im = hold.children;
    list.forEach((p, i) => { if (i) { tl.set(im[i], { opacity: 1 }, t0 + p.at); tl.set(im[i - 1], { opacity: 0 }, t0 + p.at); } });
    if (idle) tl.fromTo(hold, { scale: 1 }, { scale: 1 + idle * dur, duration: dur, ease: "none" }, t0);
    CG.grain(tl, root, t0, dur);
    gsap.set(cam, { scale: start });
    let from = start;
    moves.forEach((m) => { tl.fromTo(cam, { scale: m.from || from }, { scale: m.to, duration: m.dur, ease: m.ease, immediateRender: false }, t0 + m.at); from = m.to; });
    return cam;
  };

  CG.scene = {
    presenter, say,

    /** talking head with any caption stack */
    talk(root, tl, t0, c) {
      presenter(root, tl, t0, { src: c.speaker, poses: c.poses, moves: c.moves, start: c.start, idle: c.idle, dur: c.dur });
      (c.stacks || [{ lines: c.lines }]).forEach((s) => say(root, tl, t0, s.lines, { video: true, out: s.out }));
    },

    /** cut-out people rise out of a card that opens vertically from its middle */
    popout(root, tl, t0, c) {
      paper(tl, root, { deco: c.deco || "ring", at: t0, dur: c.dur || 3 });
      const box = Object.assign({ x: 108, w: 864, top: 456, bottom: 1004, top0: 551, bottom0: 911, rise: 190 }, c.card);
      const card = add(root, `<div class="cg-card" style="left:${box.x}px;width:${box.w}px"></div>`);
      // window over the card: open at the top so heads break out, rounded and clipped at the sides and bottom
      const win = add(root, `<div class="cg-abs" style="left:${box.x}px;top:0;width:${box.w}px;overflow:hidden;border-radius:0 0 46px 46px"></div>`);
      const ppl = add(win, `<div class="cg-abs" style="left:${-box.x}px;top:0;width:1080px;height:1920px"></div>`);
      c.people.forEach((p) => { const h = add(ppl, `<div class="cg-abs" style="left:${p.x}px;top:${p.y}px;width:${400 * p.s}px;height:${640 * p.s}px"></div>`); slot(h, p.src, CG.person(p.cast)); });
      tl.fromTo(card, { top: box.top0, height: box.bottom0 - box.top0 }, { top: box.top, height: box.bottom - box.top, duration: .73, ease: E.card }, t0);
      tl.fromTo(win, { height: box.bottom0 }, { height: box.bottom, duration: .73, ease: E.card }, t0);
      tl.fromTo(ppl, { y: box.rise }, { y: 0, duration: .73, ease: E.card }, t0);
      say(root, tl, t0, c.lines, { f: "ink", out: c.out });
    },

    /** an object lifts into place while a blue disc swells behind it */
    object(root, tl, t0, c) {
      paper(tl, root, { deco: c.deco === undefined ? "arcs" : c.deco, at: t0, dur: c.dur || 3 });
      const g = add(root, `<div class="cg-layer" style="transform-origin:540px 1101px"></div>`);
      const disc = add(g, `<div class="cg-disc" style="left:182px;top:743px;width:716px;height:716px"></div>`);
      const ob = add(g, `<div class="cg-abs" style="left:248px;top:690px;width:586px;height:790px"></div>`);
      slot(ob, c.object, CG.moneyBag(c.symbol));
      if (!c.still) {
        tl.fromTo(ob, { opacity: 0 }, { opacity: 1, duration: .001 }, t0 + .03);
        tl.fromTo(ob, { y: 134 }, { y: 0, duration: .68, ease: E.lift }, t0 + .013);
        tl.fromTo(disc, { opacity: 0 }, { opacity: 1, duration: .001 }, t0 + .03);
        tl.fromTo(disc, { scale: .555 }, { scale: 1, duration: .39, ease: E.grow }, t0 + .037);
      }
      say(root, tl, t0, c.lines, { f: "ink", out: c.out });
      return g;
    },

    /** the old object shrinks and fades while the next one drops back from the lens, turning to face us */
    lensSwap(root, tl, t0, c) {
      const g = this.object(root, tl, t0, Object.assign({ still: true }, c.from, { dur: c.dur, out: c.swapAt + .16 })), s = t0 + c.swapAt;
      tl.fromTo(g, { scale: 1 }, { scale: .16, duration: .25, ease: E.recede }, s);
      tl.fromTo(g, { opacity: 1 }, { opacity: 0, duration: .17, ease: "none" }, s + .03);
      const v = add(root, `<div class="cg-layer" style="perspective:2200px;perspective-origin:540px 1115px"></div>`);
      const fly = add(v, `<div class="cg-abs" style="left:556px;top:1128px;width:0;height:0;transform-style:preserve-3d"></div>`);
      const turn = add(fly, `<div class="cg-abs" style="transform-style:preserve-3d"></div>`);
      if (c.object) { const h = add(turn, `<div class="cg-abs" style="left:-240px;top:-310px;width:480px;height:620px"></div>`); slot(h, c.object, ""); } else turn.innerHTML = CG.clock(436);
      tl.fromTo(v, { opacity: 0 }, { opacity: 1, duration: .17, ease: "none" }, s + .035);
      tl.fromTo(fly, { scale: 4.3 }, { scale: 1, duration: .4, ease: E.fly }, s + .062);
      tl.fromTo(turn, { rotationY: 56, rotationZ: -14, rotationX: 3 }, { rotationY: 34, rotationZ: -7, rotationX: 2, duration: .4, ease: "power2.out" }, s + .062);
      tl.to(turn, { rotationY: 12, rotationZ: 3, rotationX: 0, duration: Math.max(.6, (c.dur || 2.6) - c.swapAt - .5), ease: "power2.out" }, s + .462);
      say(root, tl, t0, c.lines, { f: "ink" });
    },

    /** team cut-outs rise together over a half-sunk blue disc on navy */
    horizon(root, tl, t0, c) {
      navy(root);
      const disc = add(root, `<div class="cg-disc" style="left:-57px;top:1008px;width:1194px;height:1194px;background:var(--cg-blue)"></div>`);
      const ppl = add(root, `<div class="cg-layer"></div>`);
      c.people.forEach((p) => { const h = add(ppl, `<div class="cg-abs" style="left:${p.x}px;top:${p.y}px;width:${400 * p.s}px;height:${640 * p.s}px"></div>`); slot(h, p.src, CG.person(p.cast)); });
      tl.fromTo([disc, ppl], { y: 94 }, { y: 0, duration: .99, ease: E.crowd }, t0);
      say(root, tl, t0, c.lines);
    },

    /** ringed circle swells while the figures inside settle back, like a lens pulling out */
    ringed(root, tl, t0, c) {
      navy(root, navySmall);
      const line = add(root, `<div class="cg-abs" style="left:202px;top:579px;width:676px;height:676px;border-radius:50%;border:6.5px solid #fff"></div>`);
      const disc = add(root, `<div class="cg-abs" style="left:219px;top:596px;width:642px;height:642px;border-radius:50%;background:linear-gradient(180deg,#0b84f8,#0a5bd6 52%,#0626b4)"></div>`);
      const win = add(root, `<div class="cg-abs" style="left:219px;top:596px;width:642px;height:642px"></div>`);
      const fig = add(win, `<div class="cg-abs" style="left:-19px;top:-19px;width:680px;height:680px"></div>`);
      slot(fig, c.figures, CG.silhouettes());
      tl.fromTo([line, disc], { scale: .596 }, { scale: 1, duration: .39, ease: E.grow }, t0);
      tl.fromTo(win, { clipPath: "circle(191.3px at 321px 321px)" }, { clipPath: "circle(321px at 321px 321px)", duration: .39, ease: E.grow }, t0);
      tl.fromTo(fig, { scale: 1.33, y: -52 }, { scale: 1, y: 0, duration: .5, ease: E.grow }, t0);
      say(root, tl, t0, c.lines);
    },

    /** photo opens sideways from its centre line; returns the photo so it can be rolled away */
    unfold(root, tl, t0, c) {
      paper(tl, root, { deco: c.deco === undefined ? "glyphs" : c.deco, at: t0, dur: c.dur || 3, glyph: c.glyph || "$" });
      const ph = add(root, `<div class="cg-photo" style="left:195px;top:770px;width:690px;height:690px"></div>`);
      slot(ph, c.photo, CG.cashPhoto());
      if (!c.still) {
        tl.fromTo(ph, { opacity: 0 }, { opacity: 1, duration: .001 }, t0 + .033);
        tl.fromTo(ph, { clipPath: "inset(0px 343px 0px 343px round 60px)" }, { clipPath: "inset(0px 0px 0px 0px round 60px)", duration: .64, ease: E.unfold }, t0 + .033);
      }
      if (c.lines) say(root, tl, t0, c.lines, { f: "ink", out: c.out });
      return ph;
    },

    /** the photo tumbles off to the right and a disc rolls in from the left behind it */
    roll(root, tl, t0, c) {
      const ph = this.unfold(root, tl, t0, Object.assign({ still: true }, c.from, { dur: c.dur, out: c.swapAt })), s = t0 + c.swapAt + .03;
      tl.fromTo(ph, { x: 0, rotation: 0 }, { x: 900, rotation: 107, duration: .27, ease: E.rollOut }, s);
      tl.to(ph, { x: 1180, rotation: 128, duration: .2, ease: "power1.out" }, s + .27);
      const d = add(root, `<div class="cg-abs" style="left:228px;top:810px;width:624px;height:624px"></div>`);
      slot(d, c.disc, CG.calendarDisc(624));
      tl.fromTo(d, { x: -857, rotation: -92 }, { x: 0, rotation: 0, duration: .58, ease: E.rollIn }, s + .066);
      say(root, tl, t0, c.lines, { f: "ink" });
    },

    /** talk() plus a white icon that pops under the hero line */
    iconPop(root, tl, t0, c) {
      this.talk(root, tl, t0, c);
      const i = add(root, `<div class="cg-abs" style="left:${c.icon.x}px;top:${c.icon.y}px;width:${c.icon.w}px;height:${c.icon.h}px;filter:drop-shadow(0 4px 14px rgba(0,0,0,.35))"></div>`);
      slot(i, c.icon.src, CG.phoneIcon());
      tl.fromTo(i, { scale: 0 }, { scale: 1, duration: .26, ease: E.pop }, t0 + c.icon.at);
    },
  };
})();
