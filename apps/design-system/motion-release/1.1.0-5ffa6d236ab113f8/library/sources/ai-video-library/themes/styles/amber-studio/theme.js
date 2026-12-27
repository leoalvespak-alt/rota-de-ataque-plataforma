/* Amber Studio: stand-in speaker and caption helper. Load after gsap.min.js. */
window.AS = (() => {
  // photos sit next to this file. The presenter is generated: a fictional person.
  const HERE = new URL(".", document.currentScript.src).href;
  const PHOTO = { a: ["assets/presenter-a-room.webp", "assets/presenter-a.webp"], b: ["assets/presenter-b-room.webp", "assets/presenter-b.webp"], c: ["assets/presenter-c-room.webp", "assets/presenter-c.webp"], d: ["assets/presenter-d-room.webp", "assets/presenter-d.webp"] };
  const img = (f, c) => `<img class="as-ph ${c}" src="${HERE + f}" alt="">`;
  return {
    /** fill placeholders. data-speaker = pose (a talking, b pointing, c calm, d smiling), data-shot = wide | close | left | right, or data-pip for the small circle.
        data-layer="room" or "cut" gives one half, so type can sit behind the head. Swap for your footage and its cutout. */
    fill() {
      document.querySelectorAll("[data-speaker]").forEach((e) => {
        const p = PHOTO[e.dataset.speaker || "a"], l = e.dataset.layer; e.classList.add("as-spk"); e.insertAdjacentHTML("afterbegin", `<div class="as-cam as-${e.dataset.shot || "wide"}">${l === "cut" ? "" : img(p[0], "")}${l === "room" ? "" : img(p[1], "")}</div>`);
      });
    },
    /** slow push on the speaker so nothing freezes */
    push(tl, d, sel = ".as-push") { tl.fromTo(sel, { scale: 1 }, { scale: 1.035, duration: d, ease: "none" }, 0); },
    /** caption under the chin: small white setup, big slanted amber punch */
    cap(tl, host, sm, big, t, { top = 1230, end = null, size = 116 } = {}) {
      const d = document.createElement("div"); d.style.cssText = `position:absolute;left:0;width:1080px;text-align:center;top:${top}px;z-index:6`; const w = (s) => s.split(" ").map((x) => `<span class="w">${x}</span>`).join(" ");
      d.innerHTML = `<div class="sm">${w(sm)}</div><div class="big" style="font-size:${size}px">${w(big)}</div>`; document.querySelector(host).appendChild(d); let q = t;
      d.querySelectorAll(".sm .w").forEach((e) => { tl.fromTo(e, { opacity: 0, y: 16, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.32, ease: "power3.out" }, q); q += 0.13; });
      d.querySelectorAll(".big .w").forEach((e) => { tl.fromTo(e, { opacity: 0, y: 30, scale: 1.2, filter: "blur(14px)" }, { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.5, ease: "expo.out" }, q); q += 0.24; });
      if (end !== null) tl.to(d, { opacity: 0, duration: 0.12 }, end); return d;
    },
    grain: HERE + "assets/grain.webp",
  };
})();
