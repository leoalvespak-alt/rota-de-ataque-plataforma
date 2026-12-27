/* Cobalt Grid stand-ins: photo-real people and props that fill every image slot until your own media goes in.
   Everyone here is generated and fictional; no one from the reference appears. The calendar disc and the phone are icons, so those stay drawn.
   Swap anything through CONFIG: speaker, people[].src, object, photo, disc, figures, icon.src. */
(() => {
  const HERE = new URL(".", document.currentScript.src).href;
  const img = (f, style = "") => `<img src="${HERE + f}" alt="" style="${style}">`;

  /* ---------- people ---------- */
  /** presenter poses: a talking, b hand up, c listening, d smiling. Same frame every time, so a pose change reads as a jump cut */
  const POSES = { a: "assets/presenter-a.webp", b: "assets/presenter-b.webp", c: "assets/presenter-c.webp", d: "assets/presenter-d.webp" };
  /** cut-outs, cropped at the hips so a card or a disc edge can hide the end */
  const CAST = { lead: "assets/person-lead.webp", left: "assets/person-left.webp", right: "assets/person-right.webp", reader: "assets/person-reader.webp", partner: "assets/person-partner.webp", solo: "assets/person-solo.webp" };
  /** src for a pose letter, or your own path untouched */
  const face = (s) => (!s ? HERE + POSES.a : POSES[s] ? HERE + POSES[s] : s);
  const person = (name) => img(CAST[name] || CAST.solo);
  /** three backlit figures for the ringed circle */
  const silhouettes = () => img("assets/silhouettes.webp");

  /* ---------- props ---------- */
  /** burlap sack; the symbol is printed on the cloth, so any currency works */
  const moneyBag = (sym = "$") => `<div class="cg-abs" style="left:0;bottom:0;width:586px;height:748px">${img("assets/sack.webp")}<b class="cg-abs" style="left:0;width:100%;top:318px;text-align:center;font-size:300px;line-height:1;font-weight:700;color:#2a211a;opacity:.82;mix-blend-mode:multiply">${sym}</b></div>`;
  const cashPhoto = () => img("assets/cash.webp");
  /** alarm clock with depth: dark copies of the photo stacked behind it, so rotationY shows a side wall. size = width of the clock */
  const clock = (size = 436) => {
    const h = size * 930 / 691, at = (z) => `position:absolute;left:${-size / 2}px;top:${-h * .612}px;width:${size}px;height:${h}px;transform:translateZ(${z}px)`;
    let s = ""; for (let i = 0; i < 14; i++) s += img("assets/clock-side.webp", at(-56 + i * 4));
    return `<div style="position:absolute;transform-style:preserve-3d">${s}${img("assets/clock.webp", at(0))}</div>`;
  };

  /** film grain: one tile hopping 12 times a second, linear so it seeks cleanly */
  const grain = (tl, host, at, dur, o = .07) => {
    host.insertAdjacentHTML("beforeend", `<div class="cg-abs cg-grain" style='inset:-480px 0 0 -480px;opacity:${o};background-image:url("${HERE + "assets/grain.webp"}")'></div>`);
    const n = Math.max(1, Math.round(dur * 12)), hop = (k) => (p) => (Math.floor(p * n) * k) % 1;
    tl.fromTo(host.lastElementChild, { x: 0 }, { x: 480, duration: dur, ease: hop(.377) }, at);
    tl.fromTo(host.lastElementChild, { y: 0 }, { y: 480, duration: dur, ease: hop(.619) }, at);
  };

  /** glossy disc with a calendar knocked out of it, so the paper and its grid show through */
  const calendarDisc = (size = 624) => {
    let cells = ""; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) cells += `M${190 + c * 68} ${281 + r * 69}h38v37h-38z`;
    const cut = `M312 0A312 312 0 1 1 311.9 0ZM156 146H196V166A39 39 0 0 0 274 166V146H349V166A39 39 0 0 0 427 166V146H468Q483 146 483 160V220H142V160Q142 146 156 146ZM142 250H483V478Q483 492 468 492H156Q142 492 142 478Z${cells}`;
    const m = `url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 624 624"><path fill-rule="evenodd" d="${cut}"/></svg>`)}&quot;) 0 0/100% 100%`;
    return `<div class="cg-abs" style="width:${size}px;height:${size}px;background:conic-gradient(#4fa8f8 0,#2d88de 34deg,#2a82da 70deg,#3f9af0 98deg,#6cc8ff 118deg,#86d8ff 138deg,#4fa9fb 166deg,#3f9af4 190deg,#2a84d8 226deg,#3690e6 270deg,#5cb4fb 294deg,#82d6ff 314deg,#5cb4fb 340deg,#4fa8f8 360deg);-webkit-mask:${m};mask:${m}"></div>
      <svg class="cg-abs" style="left:0;top:0" viewBox="0 0 624 624" width="${size}" height="${size}"><rect x="219" y="108" width="33" height="68" rx="16.5" fill="#f7f8f6"/><rect x="371" y="108" width="33" height="68" rx="16.5" fill="#f7f8f6"/></svg>`;
  };
  const phoneIcon = () => `<svg viewBox="0 0 138 146" width="100%" height="100%" fill="none" style="display:block"><path d="M9 22C0 33 1 56 16 84C32 113 58 138 78 144C86 146 91 142 92 140L67 101C58 106 54 106 48 98C39 86 34 74 35 64C36 59 39 57 44 56L31 10C22 10 14 15 9 22Z" fill="#fff"/><path d="M37 6L48 1C52 0 55 1 57 4L70 36C71 40 70 43 67 45L53 53Z" fill="#fff"/><path d="M74 97L88 89C92 87 95 88 98 91L110 116C112 120 111 123 108 126L98 136Z" fill="#fff"/><path d="M75 47C86 52 92 62 91 76M82 24C104 32 114 52 109 82M92 3C124 14 140 46 130 89" stroke="#fff" stroke-width="10.5"/></svg>`;

  Object.assign(window.CG, { POSES, CAST, face, person, silhouettes, moneyBag, cashPhoto, calendarDisc, clock, grain, phoneIcon });
})();
