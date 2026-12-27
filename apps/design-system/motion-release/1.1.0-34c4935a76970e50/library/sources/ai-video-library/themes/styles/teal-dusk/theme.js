/* Teal Dusk: shared drawing + motion helpers. Load after gsap.min.js.
   Every scene is a function of time, so it can be seeked to any frame. */
(function () {
  // photos sit next to this file. The presenter and the three friends are generated, fictional people.
  const HERE = new URL(".", document.currentScript.src).href;
  const PHOTO = { a: ["assets/presenter-a-room.webp", "assets/presenter-a.webp"], b: ["assets/presenter-b-room.webp", "assets/presenter-b.webp"], c: ["assets/presenter-c-room.webp", "assets/presenter-c.webp"], d: ["assets/presenter-d-room.webp", "assets/presenter-d.webp"], e: ["assets/presenter-e-room.webp", "assets/presenter-e.webp"] };
  const FRIENDS = ["assets/friend-1.jpg", "assets/friend-2.jpg", "assets/friend-3.jpg"].map((f) => HERE + f);
  const NS = "http://www.w3.org/2000/svg", K = "#0B2E33", CR = "#FBF3E6";
  const cl = (x) => Math.max(0, Math.min(1, x)), lerp = (a, b, k) => a + (b - a) * k, sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
  const out = (x) => 1 - Math.pow(1 - cl(x), 3), io = (x) => { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const back = (x) => { x = cl(x); return x <= 0 ? 0 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2); };
  const amber = '<stop offset="0" stop-color="#FFD06E"/><stop offset="1" stop-color="#FF8A5C"/>';
  const defs = `<svg width="0" height="0" style="position:absolute"><defs>
<linearGradient id="td-ag" x1="0" y1="0" x2="1" y2="1">${amber}</linearGradient>
<linearGradient id="td-agv" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1300">${amber}</linearGradient>
<linearGradient id="td-agh" gradientUnits="userSpaceOnUse" x1="140" y1="0" x2="940" y2="0">${amber}</linearGradient>
<linearGradient id="td-agf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC35A" stop-opacity=".62"/><stop offset="1" stop-color="#FF8A5C" stop-opacity=".05"/></linearGradient>
<linearGradient id="td-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14565B"/><stop offset="1" stop-color="#0A2C31"/></linearGradient>
<linearGradient id="td-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A8C92"/><stop offset=".55" stop-color="#14565B"/><stop offset="1" stop-color="#0A2C31"/></linearGradient>
<linearGradient id="td-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B3A40"/><stop offset=".5" stop-color="#19737A"/><stop offset=".78" stop-color="#E9A66B"/></linearGradient>
<linearGradient id="td-lamp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7AE"/><stop offset="1" stop-color="#FFB54E"/></linearGradient>
<radialGradient id="td-orb" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#FFE09A"/><stop offset=".5" stop-color="#FFB357"/><stop offset="1" stop-color="#FF7F55"/></radialGradient>
<radialGradient id="td-glow"><stop offset="0" stop-color="#FFD98A" stop-opacity=".75"/><stop offset="1" stop-color="#FFB357" stop-opacity="0"/></radialGradient>
<filter id="td-sh" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#1A0F04" flood-opacity=".32"/></filter></defs></svg>`;
  // stand-in speaker: swap for your footage and its matte. data-room / data-subject take a pose: a talking, b pointing, c calm, d quiet, e smiling
  const room = (p) => `<div class="td-room" style='background-image:url("${HERE + PHOTO[p][0]}")'></div>`, subject = (p) => `<img class="td-subject" src="${HERE + PHOTO[p][1]}" alt="">`;
  const tx = (s, x, y, sz, c = CR, a = "middle", w = 600, e = "") => `<text x="${x}" y="${y}" font-size="${sz}" fill="${c}" text-anchor="${a}" font-weight="${w}" letter-spacing="${(-.035 * sz).toFixed(1)}" ${e}>${s}</text>`;
  window.TD = {
    K, CR, cl, lerp, sm, out, io, back, tx, room, subject, friends: FRIENDS,
    q: (s) => document.querySelector(s), qq: (s) => Array.from(document.querySelectorAll(s)),
    init() { document.body.insertAdjacentHTML("afterbegin", defs); document.querySelectorAll("[data-room]").forEach((e) => (e.innerHTML = room(e.dataset.room || "a"))); document.querySelectorAll("[data-subject]").forEach((e) => (e.innerHTML = subject(e.dataset.subject || "a"))); },
    el(tag, at, parent) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent && parent.appendChild(e); return e; },
    // call fn(local seconds) on every frame between t and t + d
    drive(tl, t, d, fn) { const o = { p: 0 }; fn(0); tl.to(o, { p: 1, duration: d, ease: "none", onUpdate: () => fn(o.p * d) }, t); },
    // words settle up out of soft focus, one by one
    words(tl, sel, lines, t, gap = .16) { let n = 0; const e = document.querySelector(sel); e.innerHTML = lines.map((l) => l.split(" ").map((w) => `<span class="td-w">${w}</span>`).join(" ")).join("<br>"); e.querySelectorAll(".td-w").forEach((w) => tl.fromTo(w, { opacity: 0, y: 34, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: .55, ease: "power3.out" }, t + gap * n++)); },
    cap(tl, sel, a, b) { tl.fromTo(sel, { opacity: 0, y: 34, scale: .95 }, { opacity: 1, y: 0, scale: 1, duration: .42, ease: "power3.out" }, a); if (b) tl.to(sel, { opacity: 0, y: -12, duration: .18, ease: "sine.in" }, b - .18); },
  };
})();
