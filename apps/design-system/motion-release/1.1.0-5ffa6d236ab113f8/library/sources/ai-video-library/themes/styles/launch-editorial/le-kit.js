/* Launch Editorial kit: shared builders + scene timelines for the animation pack and preview.html.
   Every scene is LE.<name>(root, tl, t0, cfg): it adds DOM to `root` and paused, seek-safe tweens to `tl` from t0.
   Positions are 1080x1920 px measured off the reference video; times are its real frame timings. */
window.LE = (() => {
  const A = new URL("assets/", document.currentScript.src).href;
  const el = (cls, html, parent, css) => { const d = document.createElement("div"); d.className = cls; if (html != null) d.innerHTML = html; if (css) d.style.cssText = css; parent && parent.appendChild(d); return d; };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const url = (p) => (/^(\.|\/|https?:|data:)/.test(p) ? p : A + p);   // bare names load from the theme's assets/
  const img = (cls, src, parent) => { const i = new Image(); i.className = cls; i.src = url(src); i.alt = ""; parent.appendChild(i); return i; };
  const m3 = (h, u) => { const k = 1 / u; return `matrix3d(${h[0][0]*k},${h[1][0]*k},0,${h[2][0]*k},${h[0][1]*k},${h[1][1]*k},0,${h[2][1]*k},0,0,1,0,${h[0][2]},${h[1][2]},0,1)`; };

  /* ---- caption words ----  spec: {t, x, y (baseline), s (font px), k: white|ink|gold|flat|red, w, ls, hl, at} */
  function word(parent, o) {
    const gold = o.k === "gold" || o.k === "flat" || o.k === "red";
    const d = el(`le-w ${o.k || "white"}`, `<span>${esc(o.t)}</span>`, parent,
      `left:${o.x}px;top:${o.y - 1.138 * o.s}px;font-size:${o.s}px;font-weight:${o.w || (gold ? 700 : 400)};letter-spacing:${o.ls ?? -0.02}em;` + (o.hl ? `--hl:${o.hl}%;` : "") + (o.dim ? `--dim:${o.dim};` : "") + (o.center ? "left:0;right:0;margin:0;text-align:center;" : ""));
    d._gold = gold; return d;
  }
  // White words: whole word un-blurs in place. Gold/red words: soft left-to-right wipe + rise + un-blur.
  function reveal(tl, d, at) {
    if (d._gold) {
      d.classList.add("le-wipe");
      tl.fromTo(d, { "--p": "0%" }, { "--p": "170%", duration: 0.42, ease: "power1.out" }, at);
      tl.fromTo(d, { y: 38, filter: "blur(10px)", autoAlpha: 0 }, { y: 0, filter: "blur(0px)", autoAlpha: 1, duration: 0.36, ease: "power2.out" }, at);
    } else {
      tl.fromTo(d, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, ease: "none" }, at);
      tl.fromTo(d, { y: 14, filter: "blur(22px)" }, { y: 0, filter: "blur(0px)", duration: 0.34, ease: "power2.out" }, at);
    }
  }
  const words = (parent, tl, t0, list) => list.map((o) => { const d = word(parent, o); if (o.at != null) reveal(tl, d, t0 + o.at); if (o.out != null) tl.to(d, { autoAlpha: 0, duration: 0.16, ease: "none" }, t0 + o.out); return d; });
  const hardWord = (tl, d, a, b) => { tl.set(d, { autoAlpha: 0 }, 0); tl.set(d, { autoAlpha: 1 }, a); if (b != null) tl.set(d, { autoAlpha: 0 }, b); };

  /* speaker plate, optional cutout on top; `between` receives the graphics that sit behind the speaker */
  function speaker(root, o) {
    const s = { bg: img("le-plate", o.bg, root), between: el("le-layer", null, root) };
    if (o.fg) s.fg = img("le-cutout", o.fg, root);
    s.front = el("le-layer", null, root);
    s.both = [s.bg, s.fg].filter(Boolean); return s;
  }

  /* ---- Amazon listing row / storefront ---- */
  const STAR = "M7 .8l1.9 4 4.4.6-3.2 3 .8 4.4L7 10.7l-3.9 2.1.8-4.4-3.2-3 4.4-.6z";
  const stars = (n, c) => `<svg class="st" viewBox="0 0 74.5 15">${[0,1,2,3,4].map((i) => `<path transform="translate(${i * 14.9} .5)" d="${STAR}" ${i < n ? `fill="${c}"` : `fill="none" stroke="${c}" stroke-width=".8" opacity=".75"`}/>`).join("")}</svg>`;
  const IMGBOX = { "prod-speaker.png": [56.5, 25.5, 83, 122], "prod-bottle.png": [75, 14.5, 46, 141], "prod-charger.png": [46.5, 29, 103, 103] };
  function listing(p, star = "#F4A11F") {
    const b = p.box || IMGBOX[p.img] || [47, 30, 103, 103], cls = p.img.replace(/^.*\/|\.\w+$/g, "");
    return `<img class="${cls}" src="${url(p.img)}" alt="" style="left:calc(var(--u)*${b[0]});top:calc(var(--u)*${b[1]});width:calc(var(--u)*${b[2]});height:calc(var(--u)*${b[3]});object-fit:contain">
      <div class="ti">${p.title.map(esc).join("\n")}</div>${stars(p.stars, star)}<div class="rv">${esc(p.rating)}</div>
      <div class="pr"><i>$</i>${esc(p.price[0])}<i>${esc(p.price[1])}</i></div>
      <div class="pm"><svg viewBox="0 0 10 10"><path d="M1 5.6L3.9 8.6 9 1.4" fill="none" stroke="#F0A020" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(p.badge || "prime")}</div>`;
  }
  function storefront(parent, products, H, logo) {
    const s = el("le-store", `<div class="shell"></div><div class="paper"></div><img class="logo" src="${url(logo)}" alt="">`, parent);
    s.style.transform = m3(H, 1.2);
    s.rows = products.map((p, i) => el("le-row", listing(p, "#F3C32B"), s, `top:calc(var(--u)*${i * 194.5})`));
    return s;
  }
  const H_WIDE = [[0.803986, -0.154183, 675.18573], [-0.051055, 0.82965, 357.027322], [-0.000124, -4.7e-05, 1]];
  const H_TIGHT = [[1.144333, -0.207922, 781.144688], [-0.070244, 1.160449, 489.995602], [-0.000124, -4.7e-05, 1.0]];

  /* 1. Hook: tight shot, storefront builds behind the head, whip-zoom out to the wide shot */
  function storefrontHook(root, tl, t0, c) {
    const A1 = el("le-scene", null, root), B1 = el("le-scene", null, root), T = (f) => t0 + (f - 1) / 29.97;
    const a = speaker(A1, { bg: c.bg, fg: c.tightFg }), b = speaker(B1, { bg: c.bg, fg: c.wideFg });
    gsap.set(a.bg, { transformOrigin: "0 0", scale: 1.3982, x: -162.9, y: -9.2 });
    const sa = storefront(a.between, c.products, H_TIGHT, c.logo), sb = storefront(b.between, c.products, H_WIDE, c.logo);
    words(a.between, tl, t0, c.words.behind); words(a.front, tl, t0, c.words.front);
    const wrap = sa.parentNode.insertBefore(el("le-layer"), sa); wrap.appendChild(sa);
    tl.fromTo(wrap, { y: -150, scale: 1.12, transformOrigin: "85% 25%" }, { y: 0, scale: 1, duration: 0.42, ease: "power3.out" }, T(1));
    tl.fromTo([a.bg], { y: -60 }, { y: -9.2, duration: 0.36, ease: "power3.out" }, T(1));
    tl.fromTo([a.fg], { y: -46, scale: 1.03 }, { y: 0, scale: 1, duration: 0.36, ease: "power3.out" }, T(1));
    sa.rows.forEach((r, i) => tl.fromTo(r, { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.44, ease: "expo.out" }, T(5 + i * 3.4)));
    if (c.prop) {   // tossed product box: leaves the top of frame, drops back on the left
      const p = img("", c.prop, a.front); p.style.cssText = "position:absolute;left:0;top:0;width:340px";
      tl.set(p, { autoAlpha: 1 }, 0);
      tl.fromTo(p, { x: 560, y: 640, rotation: 70, filter: "blur(9px)" }, { x: 600, y: 60, rotation: 24, filter: "blur(5px)", duration: 0.17, ease: "power1.out" }, T(3));
      tl.to(p, { x: 470, y: -330, rotation: -40, duration: 0.14, ease: "power1.out" }, T(8));
      tl.set(p, { x: 110 }, T(12.6));
      tl.to(p, { x: -20, y: -30, rotation: -78, duration: 0.17, ease: "power1.in" }, T(13.5));
      tl.to(p, { x: -150, y: 900, rotation: -120, filter: "blur(7px)", duration: 0.15, ease: "none" }, T(18.5));
    }
    // whip zoom-out (frames 23 to 28)
    tl.fromTo(A1, { scale: 1, filter: "blur(0px)" }, { scale: 0.74, y: 20, filter: "blur(15px)", duration: 0.13, ease: "power2.in", transformOrigin: "50% 42%" }, T(22.6));
    tl.set(A1, { autoAlpha: 0 }, T(26));
    tl.fromTo(B1, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.07, ease: "none" }, T(24));
    tl.fromTo(B1, { scale: 1.24, filter: "blur(15px)" }, { scale: 1, filter: "blur(0px)", duration: 0.24, ease: "power3.out", transformOrigin: "50% 42%" }, T(24));
    words(b.front, tl, t0, c.words.wide);
  }

  /* 2. Listing card with left-to-right focus rack */
  function focusCard(root, tl, t0, c) {
    const s = speaker(root, { bg: c.bg });
    const k = el("le-listing", `<div class="soft"><div class="le-row">${listing(c.product)}</div></div><div class="sharp"><div class="le-row">${listing(c.product)}</div></div>`, s.front);
    k.querySelectorAll("img").forEach((i) => (i.style.filter = "none"));
    tl.fromTo(s.bg, { scale: 1 }, { scale: 1.035, duration: 2.6, ease: "none" }, t0);
    tl.fromTo(k, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.2, ease: "power2.out" }, t0 + 0.03);
    tl.fromTo(k, { "--f": "30%" }, { "--f": "42%", duration: 0.42, ease: "power2.out" }, t0 + 0.05);
    tl.to(k, { "--f": "67%", duration: 1.3, ease: "sine.inOut" }, t0 + 0.47);
    words(s.front, tl, t0, c.words);
  }

  /* 3. Plate + words, some behind the cutout (captions, giant stats, danger word, b-roll captions, CTA) */
  function captions(root, tl, t0, c) {
    const s = speaker(root, c), z = c.zoom || [1, 1.035];
    tl.fromTo(s.both, { scale: z[0] }, { scale: z[1], duration: c.zoomDur || 3, ease: c.zoomEase || "none" }, t0);
    let back = s.between;
    if (c.plane) { back = el("le-layer", null, s.between, "width:0;height:0;inset:auto;left:0;top:0;transform-origin:0 0"); back.style.transform = m3(c.plane, 1); }
    words(back, tl, t0, c.behind || []); words(s.front, tl, t0, c.front || []);
    if (c.grow) tl.fromTo(s.front, { scale: c.grow[0], transformOrigin: "50% 58%" }, { scale: c.grow[1], duration: 2.2, ease: "sine.out" }, t0);
    return s;
  }

  /* ---- Seller Central dashboard (SVG, 1246 x 1730 units) ---- */
  function dashboard(d) {
    const F = 'font-family="LE Poppins, sans-serif"', X = -57, Y = -47;
    const t = (x, cy, s, w, f, txt, a = "", ls = 0) => `<text x="${x + X}" y="${cy + Y + s * 0.35}" font-size="${s}" font-weight="${w}" fill="${f}" ${ls ? `letter-spacing="${ls}"` : ""} ${a}>${esc(txt)}</text>`;
    const r = (x, y, w, h, rx, f, a = "") => `<rect x="${x + X}" y="${y + Y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${a}/>`;
    const up = (x, y, f) => `<path d="M${x + X} ${y + Y + 5}h12l-6-10z" fill="${f}"/>`;
    const K = '#17151C', G = '#9B97A3', EM = "#2A7C50", mint = 'url(#leMint)';
    const card = (x, y, w, h) => `<rect x="${x + X}" y="${y + Y}" width="${w}" height="${h}" rx="14" fill="#FEFAFF" stroke="#EAE7F0" stroke-width="2"/>`;
    const k = d.kpis, P = d.phases, pill = (x0, x1, y0, y1, f, txt, s) => r(x0, y0, x1 - x0, y1 - y0, (y1 - y0) / 2, f) + t((x0 + x1) / 2, (y0 + y1) / 2, s, 800, "#fff", txt, 'text-anchor="middle"');
    const px = [417, 512, 525, 634, 725, 853, 986, 1120];
    const cols = [131, 573.5, 720.3, 909, 1098];
    return `<svg width="1246" height="1730" viewBox="0 0 1246 1730" ${F}>
    <defs><linearGradient id="leNav" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#41414C"/><stop offset=".35" stop-color="#31323D"/><stop offset="1" stop-color="#232430"/></linearGradient>
    <filter id="leMB" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <clipPath id="leDC"><rect width="1246" height="1730" rx="38"/></clipPath></defs>
    <rect x="-5" y="4" width="1256" height="1732" rx="42" fill="#1a1830" opacity=".07"/>
    <g clip-path="url(#leDC)"><rect width="1246" height="1730" fill="#F3F2F8"/>
    <rect width="1246" height="105" fill="url(#leNav)"/>
    <text x="44" y="${104 + Y}" font-family="Arial, Helvetica, sans-serif" font-size="35" font-weight="700" letter-spacing="-1" fill="#fff">${esc(d.brand)}</text>
    <path d="M46 68q68 14 136-1" fill="none" stroke="#E9A33B" stroke-width="4.5" stroke-linecap="round"/>
    <rect x="230" y="34" width="2" height="38" fill="#555663"/>
    ${t(332, 78, 30.5, 700, "#FBF9FF", d.nav[0][0])}${t(332, 122, 30.5, 700, "#FBF9FF", d.nav[0][1])}
    ${t(551, 78, 30.5, 700, "#F2A530", d.nav[1][0])}${t(551, 122, 30.5, 700, "#F2A530", d.nav[1][1])}<rect x="471" y="101" width="160" height="5" rx="2" fill="#F2A530"/>
    ${t(797, 100, 28.2, 400, "#BEBDC8", d.nav[2])}<circle cx="974" cy="53" r="13" fill="#1fbf74" opacity=".2"/><circle cx="974" cy="53" r="8" fill="#36C98A"/>${t(1052, 100, 25.6, 400, "#D8D7E0", d.status)}
    <rect y="105" width="1246" height="90" fill="#FCF9FD"/><rect y="194" width="1246" height="2" fill="#E8E5EE"/>
    ${t(109, 196, 30.8, 700, K, d.tabs[0])}${t(488.7, 196, 30.4, 500, G, d.tabs[1])}${t(705, 196, 30.4, 500, G, d.tabs[2])}${t(882.8, 196, 29.6, 500, G, d.tabs[3])}<rect x="53" y="191" width="324" height="6" fill="#EC9A2C"/>
    ${card(94, 283, 372, 252)}${card(498, 283, 369, 252)}${card(898, 283, 366, 252)}
    ${t(127, 331, 28.2, 700, K, k[0].title[0])}${t(127, 373, 28.2, 700, K, k[0].title[1])}${t(529, 331, 28.6, 700, K, k[1].title[0])}${t(928, 331, 28.6, 700, K, k[2].title[0])}
    ${[[127, 427, 0], [530, 386, 1], [930, 386, 2]].map(([x, y, i]) => `<text x="${x + X}" y="${y + Y + 8}" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="#A9A6AF" text-decoration="line-through">${esc(k[i].was)}</text>`).join("")}
    ${t(126, 481, 45, 700, K, k[0].now)}${t(529, 439, 45.3, 700, K, k[1].now)}${t(929, 439, 45.3, 700, K, k[2].now)}
    ${[[312, 435, 453, 505], [713, 835, 411, 464], [1103, 1230, 411, 464]].map(([a, b, c, e], i) => `<rect x="${a + X}" y="${c + Y}" width="${b - a}" height="${e - c}" rx="10" fill="#D6F8E4" filter="url(#leMB)"/><rect x="${a + X + 3}" y="${c + Y + 3}" width="${b - a - 6}" height="${e - c - 6}" rx="8" fill="#E1FBEC"/>` + up(a + 16, (c + e) / 2 - 1, EM) + t([348, 755.4, 1148][i], (c + e) / 2, [25.5, 25.5, 25.5][i], 700, EM, k[i].delta)).join("")}
    ${card(94, 565, 1170, 782)}${t(131, 622, 31.7, 700, K, d.chart.title)}${t(131, 670, 24.6, 400, G, d.chart.sub)}
    ${r(242, 803, 191, 310, 0, "#FFF4F0")}${r(433, 803, 64, 310, 0, "#FFF3E6")}${r(497, 803, 164, 310, 0, "#FFE6DE")}${r(661, 803, 256, 310, 0, "#FCD8C5")}${r(917, 803, 273, 310, 0, "#D6F3EC")}
    ${[857, 985].map((y) => r(242, y, 948, 2, 0, "#6b4a4a", 'opacity=".08"')).join("")}
    ${[857, 985, 1113].map((y, i) => t(226, y, 26.6, 600, "#5E5A66", d.chart.axis[i], 'text-anchor="end"')).join("")}
    <path d="M${433 + X} ${797 + Y}V${1113 + Y}" stroke="#C25A35" stroke-width="3.5" stroke-dasharray="8 7"/>
    ${t(336, 904, 23.4, 600, "#A5A1AB", d.chart.pre[0], 'text-anchor="middle"')}${t(338, 938, 18.6, 400, "#A5A1AB", d.chart.pre[1], 'text-anchor="middle"')}
    <path d="M185 1065L290 1061 345 1058Q366 1054 378 1041L470 950 543 895 635 841 735 805 848 785 950 774 1060 766" fill="none" stroke="#CF6A33" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="185" cy="1065" r="9.5" fill="#fff" stroke="#B4233B" stroke-width="5"/><circle cx="1060" cy="766" r="12.5" fill="#fff" stroke="#E06C2C" stroke-width="5.5"/>
    ${r(332, 751, 203, 45, 22, "#EC6A16")}<g transform="translate(289 714) scale(1.02)"><path d="M16 1C9 3 5 8 4 13l5 5c5-1 10-5 12-12 .6-2 .6-4 .4-5.400-1.700-.2-3.600 0-5.400.4z" fill="#E9ECF2"/><circle cx="14.500" cy="7.500" r="2.400" fill="#4A79B8"/><path d="M6 8L1 10l3 2.500zM14 16l-2 5-2.500-3z" fill="#C93B3B"/><path d="M4 15c-2 .8-3 3-3 6 3 0 5-1 6-3z" fill="#FFC94A"/></g>${t(378.8, 773.5, 20.8, 800, "#FFF6EF", d.chart.launch)}
    ${r(949, 861, 196, 44, 22, EM)}${t(963.7, 883, 22.6, 800, "#EAFBF1", d.chart.end)}<path d="M1060 836l5 6 9-12" fill="none" stroke="#BFEBD2" stroke-width="3" stroke-linecap="round"/>
    ${r(150, 1138, 185, 42, 5, "#FBDFE4")}${t(162.5, 1158.500, 24, 700, "#B0203B", d.chart.start)}
    ${P.map((p, i) => pill(px[i * 2], px[i * 2 + 1], 1161, 1199, i === 3 ? EM : "#EC6A16", p, 20.2)).join("")}
    ${r(134, 1243, 1090, 2, 0, "#EEEBF2")}
    <circle cx="97" cy="1248" r="13" fill="#D7263F"/>${t(185, 1294, 29.8, 500, "#5E5A66", d.foot[0])}<circle cx="1148" cy="1248" r="13" fill="#1F7D50"/>${t(1070.7, 1294, 30, 500, "#5E5A66", d.foot[4])}
    ${t(444.6, 1294, 28.4, 700, "#D9692E", d.foot[1])}${t(592, 1294, 28, 700, "#8d8994", "·")}${t(612.6, 1294, 28, 700, K, d.foot[2])}${t(742, 1294, 28, 700, "#8d8994", "·")}${t(761.6, 1294, 27.6, 700, EM, d.foot[3])}
    ${card(94, 1374, 1170, 560)}${t(130.9, 1433, 33.4, 700, K, d.table.title)}<rect x="801" y="1359" width="225" height="56" rx="10" fill="#DFF9EA"/><circle cx="826" cy="1388" r="10" fill="${EM}"/>${t(899.8, 1433, 27, 600, EM, d.table.badge)}${t(1108.6, 1435, 27, 600, "#3D55B4", d.table.link)}
    ${d.table.head.map((h, i) => t([132.2, 575, 720.3, 909, 1099][i], 1521, 23.500, 600, G, h)).join("")}${r(130, 1560, 1094, 3, 0, "#EAE7EF")}
    ${d.table.rows.map((q, i) => { const y = [1606, 1721][i], two = q[2].includes("\n");
      return t(cols[0], y, 29, 700, K, q[0]) + t(cols[1], y, 29.500, 500, "#78747F", q[1]) + (two ? q[2].split("\n").map((s, j) => t(cols[2], y - 22 + j * 41, 29, 700, "#B8243F", s)).join("") : t(cols[2], y, 30.500, 700, "#B8243F", q[2])) + t(cols[3], y, 30.500, 700, EM, q[3]) +
        `<rect x="${[1045, 1045][i]}" y="${y - 72}" width="${[83, 93][i]}" height="50" rx="9" fill="#DFF9EA"/>` + t([1086.500, 1148][i] + (i ? 0 : 57), y, 26.500, 700, EM, q[4], 'text-anchor="middle"') + (i ? "" : r(130, 1652, 1094, 2, 0, "#EEEBF2")); }).join("")}
    </g><rect x="1" y="1" width="1244" height="1728" rx="37" fill="none" stroke="#DCD9E6" stroke-width="3"/></svg>`;
  }

  /* 4. Mist + dashboard rise */
  function dashboardRise(root, tl, t0, c) {
    const T = (f) => t0 + (f - 319) / 29.97, D = 1.77;
    const s = speaker(root, { bg: c.bg }), open = img("le-plate", c.bgOpen, s.between);
    const bed = el("le-layer", `<div class="le-mist"></div>`, s.front), dash = el("le-dash", dashboard(c.dashboard), bed), svg = dash.firstElementChild;
    svg.style.marginLeft = "-623px";
    tl.fromTo(s.bg, { y: 0 }, { y: -286.300, duration: D, ease: "expo.out" }, T(321));
    tl.fromTo(open, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1, ease: "none" }, T(354));
    tl.fromTo(bed, { y: 2225 }, { y: 1092, duration: D, ease: "expo.out" }, T(321));
    tl.fromTo(dash, { scale: 0.4405, y: 0 }, { scale: 0.645, y: 13, duration: 1.05, ease: "expo.out" }, T(354));
    c.captions.forEach((w, i) => { const d = word(s.front, { t: w.t, y: 983, s: 76.5, w: 700, center: true, k: "white" }); hardWord(tl, d, t0 + w.at, c.captions[i + 1] && t0 + c.captions[i + 1].at); });
  }

  /* ---- analytics proof (SVG, 1456 x 838) ---- */
  const BSR = [[117,92],[121,100],[122,115],[125,118],[131,163],[134,164],[137,168],[143,168],[146,156],[149,155],[152,156],[158,165],[161,197],[170,199],[173,230],[176,241],[179,235],[185,232],[188,233],[191,230],[203,224],[209,223],[212,231],[218,237],[221,238],[230,234],[239,237],[245,236],[251,224],[254,224],[257,238],[266,238],[272,240],[275,256],[293,257],[296,249],[299,249],[302,245],[305,257],[311,259],[320,266],[329,267],[332,274],[338,274],[353,279],[371,279],[389,290],[398,288],[401,281],[407,276],[416,273],[419,269],[422,268],[425,280],[428,283],[434,282],[437,278],[446,276],[467,276],[473,293],[476,293],[479,289],[488,284],[512,292],[515,299],[527,297],[542,291],[551,291],[557,293],[563,299],[590,296],[611,296],[617,299],[629,298],[635,300],[644,300],[662,305],[725,304],[800,310],[908,310],[983,315],[1004,315],[1007,317],[1031,317],[1037,315]], REV = [[308,755],[376,756],[380,750],[416,750],[420,744],[448,745],[456,734],[492,735],[500,724],[508,724],[512,718],[528,719],[532,718],[536,713],[544,714],[548,709],[572,709],[576,703],[580,703],[584,698],[588,698],[592,693],[600,693],[604,687],[624,688],[628,682],[636,683],[640,677],[672,678],[676,672],[684,672],[688,667],[704,667],[708,661],[728,662],[732,656],[736,656],[740,662],[768,662],[772,656],[784,657],[788,651],[840,651],[844,641],[848,641],[852,636],[856,636],[860,630],[884,631],[888,625],[900,625],[904,620],[924,620],[928,615],[948,615],[952,609],[976,610],[980,604],[992,604],[996,599],[1012,600],[1016,599],[1020,594],[1036,594],[1040,589]];
  function keepa(k) {
    const R = 'font-family="LE Roboto, sans-serif"', L = 'font-family="LE Lato, sans-serif" font-weight="700" fill="#0B090C"', g = "#57545C";
    const t = (x, cy, s, f, txt, a = "") => `<text ${R} x="${x}" y="${cy + s * 0.35}" font-size="${s}" fill="${f}" stroke="${f}" stroke-width=".35" ${a}>${esc(txt)}</text>`;
    const pts = (p) => p.map((q) => q.join(" ")).join("L"), dash = (y) => `<path d="M1133 ${y}h19" stroke="#B9B7BE" stroke-width="1.800"/>`;
    const step = (p) => p.reduce((s, q, i) => s + (i ? `H${q[0]}V${q[1]}` : `M${q[0]} ${q[1]}`), "");
    const lens = (y) => `<circle cx="1140" cy="${y - 2}" r="6" fill="none" stroke="#2F2D33" stroke-width="2.200"/><path d="M1144.500 ${y + 3}l5.500 6" stroke="#2F2D33" stroke-width="2.600" stroke-linecap="round"/>` + t(1158, y, 14.500, g, k.close) + `<rect x="1270" y="${y - 5.500}" width="17" height="11" rx="5.500" fill="none" stroke="#6E6B73" stroke-width="1.600"/><path d="M1275.500 ${y - 5.500}h4v11h-4a5.500 5.500 0 010-11z" fill="#55525A"/>`;
    const truck = (x, y) => `<g transform="translate(${x} ${y - 8})"><path d="M0 2h12v10H0z" fill="#F08A1D"/><path d="M12 4.500h5l3 4V12h-8z" fill="#C9571A"/><path d="M13.500 6h3l2 2.600h-5z" fill="#FFE2B8"/><circle cx="5" cy="13" r="2.400" fill="#3a2a22"/><circle cx="15.500" cy="13" r="2.400" fill="#3a2a22"/></g>`;
    const tree = (x, y, f) => `<path d="M${x + 5} ${y - 6}h4v4h-4zM${x} ${y + 2}h4v4h-4zM${x + 10} ${y + 2}h4v4h-4zM${x + 5} ${y + 2}h4v4h-4z" fill="${f}"/><path d="M${x + 7} ${y - 2}v4M${x + 2} ${y + 2}v-2h10v2" stroke="${f}" fill="none"/>`;
    const s = k.side, off = 299, b2 = BSR.map(([x, y]) => [x, 381 + (y - 92) * 0.626]);
    return `<svg width="1456" height="838" viewBox="0 0 1456 838">
    <defs><linearGradient id="leKA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BDEFC9"/><stop offset="1" stop-color="#F1FBF3"/></linearGradient><filter id="leKS"><feGaussianBlur stdDeviation="5"/></filter>
    <marker id="leR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7.400" markerHeight="7.400" orient="auto"><path d="M0 0l10 5-10 5z" fill="#DD6A50"/></marker><marker id="leB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.400" markerHeight="6.400" orient="auto"><path d="M0 0l10 5-10 5z" fill="#2A18C4"/></marker></defs>
    <rect x="40" y="14" width="1376" height="800" rx="34" fill="#F4F2F6" filter="url(#leKS)"/><rect x="84" y="50" width="1288" height="722" fill="#FCF9FD"/>
    ${[239, 376, 512, 648, 784, 920].map((x) => `<path d="M${x} 66V320M${x} 557V757" stroke="#ECEAF0" stroke-width="1.500"/>`).join("")}
    <path d="${step(BSR)}V317" fill="none" stroke="#A9C8B8" stroke-width="2.400"/>
    <rect x="107" y="65" width="939" height="256" fill="none" stroke="#97959C" stroke-width="2.400"/><path d="M150 87L1028 250" stroke="#DD6A50" stroke-width="3.600" marker-end="url(#leR)"/>
    <text ${L} x="724.500" y="138.500" font-size="31.600" stroke="#0B090C" stroke-width=".7">${esc(k.title1)}</text>
    ${k.ranks.map((q, i) => t(1051, 67 + i * 51, 16.800, "#3C3A40", q)).join("")}${k.dates.map((q, i) => t(239 + i * 136.200, 336, 16.800, "#3C3A40", q, 'text-anchor="middle"')).join("")}
    <path d="${step(b2)}V527H${b2[0][0]}Z" fill="url(#leKA)"/><path d="${step(b2)}" fill="none" stroke="#A6DDBB" stroke-width="2.200"/><rect x="107" y="363" width="939" height="166" fill="none" stroke="#97959C" stroke-width="2.400"/>
    <rect x="250" y="388" width="776" height="110" rx="13" fill="#FFF7F4" stroke="#DD8775" stroke-width="2.600"/>
    <text ${L} x="274" y="432" font-size="24.500">${esc(k.note[0])}</text><text ${L} x="274" y="471" font-size="24.500">${esc(k.note[1])}</text>
    <path d="M${pts(REV)}" fill="none" stroke="#A9BE4B" stroke-width="2.700"/><path d="M577 709V735" stroke="#8FA935" stroke-width="3.200"/>
    <rect x="107" y="555" width="939" height="204" fill="none" stroke="#97959C" stroke-width="2.400"/><path d="M138 733L1042 578" stroke="#2A18C4" stroke-width="3.800" marker-end="url(#leB)"/>
    <text ${L} x="161" y="625" font-size="31.500" stroke="#0B090C" stroke-width=".7">${esc(k.title2)}</text>${[["00", 598], ["50", 678], ["0", 758]].map(([q, y]) => t(101, y, 16.500, "#3C3A40", q, 'text-anchor="end"')).join("")}
    <circle cx="1142" cy="67" r="8.500" fill="#7DBE9A"/><circle cx="1142" cy="67" r="4" fill="#9AB7A7"/>${t(1158, 67, 15.600, g, s.rank[0])}<path d="M1252 59v15m-3-4l3 4 3-4M1260 74V60" stroke="#77747c" stroke-width="1.600" fill="none"/>${tree(1276, 67, "#2FCB62")}${t(1298, 67, 15.600, "#2FCB62", s.rank[1], 'font-style="italic"')}
    ${[99, 121, 141, 165, 187, 221].map((y, i) => dash(y) + t(1158, y, 14.700, g, s.offers[i])).join("")}${truck(1223, 98)}${truck(1309, 164)}${lens(257)}
    ${t(1133, 343, 14.700, "#8CC3A8", s.cat[0])}<circle cx="1142" cy="367" r="8.500" fill="#86C9A9"/>${t(1158, 367, 14.700, g, s.cat[1])}${tree(1283, 367, "#57545C")}${t(1304, 367, 14.700, g, "1")}${dash(387)}${t(1158, 387, 14.700, g, s.cat[2])}${tree(1361, 387, "#57545C")}${lens(425)}
    ${dash(560)}${t(1158, 560, 14.700, g, s.rev[0])}<circle cx="1142" cy="580" r="8.500" fill="#9DBB1E"/>${t(1158, 580, 14.700, g, s.rev[1])}${dash(606)}${t(1158, 606, 14.700, g, s.rev[2])}${lens(644)}
    <rect x="1133" y="661" width="18" height="16" rx="2" fill="none" stroke="#4d4a52" stroke-width="2.400"/><path d="M1133 666h18M1138 658v5M1146 658v5M1139 666v11M1145 666v11M1133 671.500h18" stroke="#4d4a52" stroke-width="1.600"/>${t(1158, 669, 14.700, g, s.range[0])}${s.range.slice(1).map((q, i) => t(1226, 669 + i * 20, 14.700, g, q)).join("")}
    </svg>`;
  }

  /* 5. Checklist pops and focuses row by row, then slides up while the proof card scales in */
  function checklist(parent, c) {
    const tick = `<svg viewBox="0 0 24 24"><path d="M4.500 13l5 5.500L20 6" fill="none" stroke="#F0A63A" stroke-width="2.700" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const k = el("le-check", `<div class="hd">${esc(c.title)}</div><div class="bd"></div>`, parent, "left:60px;top:511px");
    k.rows = c.items.map((r, i) => el("rw", `<b>${tick}</b><span>${r.map(esc).join("\n")}</span>`, k.querySelector(".bd"), `top:${44 + i * 136.500}px`));
    return k;
  }
  function checklistProof(root, tl, t0, c) {
    const T = (f) => t0 + (f - 375) / 29.97;
    root.style.background = "var(--le-light)";
    const k = checklist(root, c.checklist);
    const p = el("le-keepa", keepa(c.proof), root, "left:-188px;top:545px");
    tl.set(k, { transformOrigin: "50% 50%" }, 0);
    tl.fromTo(k, { scale: 0.001, autoAlpha: 1 }, { scale: 0.606, duration: 1.54, ease: "expo.out" }, T(376.4));
    k.rows.forEach((r, i) => {
      tl.fromTo(r, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.14, ease: "none" }, T(378 + i * 1.6));
      tl.fromTo(r, { filter: "blur(11px)" }, { filter: "blur(0px)", duration: 0.36, ease: "power1.in" }, T(381 + i * 2.1));
    });
    // handoff
    tl.fromTo(k, { y: 0, scale: 0.606 }, { y: -466, scale: 0.4405, duration: 2.25, ease: "expo.out", immediateRender: false, overwrite: "auto" }, T(409));
    tl.set(p, { autoAlpha: 0 }, 0); tl.set(p, { autoAlpha: 1 }, T(409.2));
    tl.fromTo(p, { scale: 0.001, y: 450 }, { scale: 0.575, y: 1, duration: 2.15, ease: "expo.out" }, T(409));
    c.captions.forEach((w, i) => { const d = word(root, { t: w.t, y: 1400, s: 74.5, w: 800, center: true, k: "ink" }); hardWord(tl, d, t0 + w.at, c.captions[i + 1] && t0 + c.captions[i + 1].at); });
  }

  /* 6. Phase stack over defocusing desk b-roll */
  const WM = {
    search: `<circle cx="327" cy="103" r="78"/><path d="M382 160l52 58"/>`,
    eye: `<path d="M246 123c34-44 70-62 108-62s62 24 92 58c-28 40-58 64-96 64s-74-22-104-60z"/><circle cx="352" cy="122" r="33"/>`,
    trend: `<path d="M300 148l38-40 30 24 56-50M392 80h34v32"/>`,
    badge: `<path d="M352 32l16 12 20-5 10 18 20 5 1 21 16 14-8 19 8 19-16 13-2 21-20 4-11 18-20-6-14 13-16-13-20 6-10-18-21-4-1-21-16-13 8-19-8-19 16-14 1-21 20-5 10-18 20 5z"/><circle cx="352" cy="117" r="42"/><path d="M300 184l-16 34 24-4 12 20 18-36M402 184l16 34-24-4-12 20-18-36"/>`,
  };
  function phaseStack(root, tl, t0, c) {
    const bg = img("le-plate", c.bg, root), shade = el("le-layer", null, root, "background:#0c0706");
    tl.fromTo(bg, { scale: 1.02, filter: "blur(0px)" }, { scale: 1.045, filter: "blur(2.5px)", duration: 0.75, ease: "power2.out" }, t0 + 0.02);
    tl.fromTo(shade, { opacity: 0 }, { opacity: 0.4, duration: 0.6, ease: "power1.out" }, t0 + 0.05);
    c.phases.forEach((p, i) => {
      const k = el("le-phase", `<svg class="wm" viewBox="0 0 469 227" fill="none" stroke="#7F9CC4" stroke-opacity=".058" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">${WM[p.icon] || p.icon || ""}</svg><div class="tx le-wipe"><div class="n">${esc(p.num)}</div><div class="l">${esc(p.name)}</div></div>`, root, `top:${468.500 + i * 251.200}px`);
      const at = t0 + 0.05 + i * 0.067;
      tl.set(k, { autoAlpha: 0 }, 0); tl.set(k, { autoAlpha: 1 }, at);
      tl.fromTo(k, { scale: 0.02 }, { scale: 1, duration: 0.92, ease: "expo.out" }, at);
      tl.fromTo(k.querySelector(".tx"), { "--p": "34%" }, { "--p": "170%", duration: 0.95, ease: "sine.inOut" }, at);
      tl.fromTo(k.querySelector(".wm"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, at + 0.08);
    });
  }

  return { assets: A, word, words, reveal, speaker, storefront, dashboard, keepa, checklist, storefrontHook, focusCard, captions, dashboardRise, checklistProof, phaseStack };
})();
