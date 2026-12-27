/* Local adapters for the pinned source recipes. See catalog.json for each upstream file. */
window.RotaScene = (() => {
  function node(parent, tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
  }
  function create(host, item, p) {
    if (item.kind === "template") return RotaTemplate.create(host,item,p);
    if (item.kind === "native") return RotaNative.create(host,item,p);
    const tl = gsap.timeline({ paused: true });
    host.classList.add("motion-scene");
    host.style.setProperty("--bg", p.background || "#171717");
    host.style.setProperty("--fg", p.foreground || "#f4f1eb");
    host.style.setProperty("--accent", p.accent || "#c1121f");
    host.style.setProperty("--scene-font", p.font || "Rajdhani");
    if (p.media && !host.querySelector(".footage")) {
      const media = node(
        host,
        /\.(mp4|webm|mov)$/i.test(p.media) ? "video" : "img",
        "footage",
      );
      media.src = p.media;
      if (media.tagName === "VIDEO") {
        media.muted = true;
        media.setAttribute("data-start", "0");
        media.setAttribute("data-duration", p.duration);
        media.setAttribute("data-track-index", "1");
      }
    }
    const content = node(host, "div", "content");
    if (p.demo) node(host, "div", "demo", p.demo);
    const enter = (element, at = 0.08, y = 64) =>
      tl.fromTo(
        element,
        { opacity: 0, y },
        { opacity: 1, y: 0, duration: 0.42, ease: "power3.out" },
        at,
      );
    const title = (value) => node(content, "div", "headline", value);
    const eyebrow = (value) => node(content, "div", "eyebrow", value);
    const sub = (value) => node(content, "div", "sub", value);
    const line = () => node(content, "div", "rule");
    const draw = (el, at = 0.52) =>
      tl.fromTo(
        el,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.36, ease: "power3.inOut" },
        at,
      );
    switch (item.kind) {
      case "hook": {
        const first = eyebrow(p.kicker),
          second = title(p.text),
          strike = line(),
          caption = sub(p.subtitle);
        enter(first, 0, 26);
        enter(second, 0.12, 34);
        draw(strike, 0.52);
        enter(caption, 0.65);
        break;
      }
      case "number": {
        const label = eyebrow(p.kicker),
          number = node(content, "div", "metric accent", p.text),
          detail = sub(p.subtitle);
        enter(label, 0);
        tl.fromTo(
          number,
          { opacity: 0, scale: 1.26, filter: "blur(24px)" },
          {
            opacity: 1,
            scale: 1,
            filter: "blur(0px)",
            duration: 0.4,
            ease: "power4.out",
          },
          0.1,
        );
        enter(detail, 0.52);
        break;
      }
      case "document": {
        const paper = node(content, "article", "paper");
        node(paper, "div", "eyebrow", p.kicker);
        node(paper, "h2", "", p.text);
        const paragraph = node(paper, "p", "", p.subtitle + " "),
          mark = node(paragraph, "span", "mark", p.highlight),
          fill = node(mark, "i", "");
        tl.fromTo(
          paper,
          { scale: 0.92, rotation: -3, y: 100 },
          { scale: 1, rotation: 0, y: 0, duration: 0.8, ease: "power3.out" },
          0,
        );
        draw(fill, 0.65);
        break;
      }
      case "compare": {
        enter(eyebrow(p.kicker), 0);
        const pair = node(content, "div", "pair");
        for (const [i, label, value] of [
          [0, p.text, p.subtitle],
          [1, p.second, p.secondValue],
        ]) {
          const row = node(pair, "div", "");
          node(row, "span", "", label);
          node(row, "b", "", value);
          enter(row, 0.15 + i * 0.3, 26);
        }
        draw(line(), 0.8);
        break;
      }
      case "caption": {
        const words = node(content, "div", "words caption");
        p.text
          .trim()
          .split(/\s+/)
          .forEach((word, i) => {
            const span = node(words, "span", "", word);
            tl.fromTo(
              span,
              { opacity: 0, scale: 0.8 },
              { opacity: 1, scale: 1, duration: 0.2, ease: "back.out(1.5)" },
              i * 0.2,
            );
          });
        break;
      }
      case "fade": {
        const words = node(content, "div", "headline words");
        for (const word of p.text.split(/\s+/)) node(words, "span", "", word);
        tl.fromTo(
          words.children,
          { opacity: 0, y: 22, scale: 0.92, filter: "blur(5px)" },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            filter: "blur(0px)",
            duration: 0.3,
            stagger: 0.055,
            ease: "power3.out",
          },
          0,
        );
        break;
      }
      case "typewriter": {
        const display = title("");
        const schedule = window.typewriterTiming({ text: p.text }, p.duration);
        // A set for each cumulative string makes backwards seeking deterministic.
        schedule.events.forEach((event, i) =>
          tl.set(
            display,
            { textContent: schedule.textUnits.slice(0, i + 1).join("") },
            event.at,
          ),
        );
        draw(line(), 0.1);
        break;
      }
      case "slide": {
        const text = title(p.text);
        text.style.fontSize = "98px";
        tl.fromTo(
          text,
          { x: 200, opacity: 0 },
          { x: 0, opacity: 1, duration: 1, ease: "back.out(1.05)" },
          0,
        );
        break;
      }
      case "wipe": {
        const text = title(p.text),
          sheet = node(host, "div", "wipe");
        enter(text, 0);
        tl.fromTo(
          sheet,
          { x: -1900 },
          { x: 1900, duration: 0.9, ease: "power3.inOut" },
          0.2,
        );
        break;
      }
      case "background": {
        const grid = node(host, "div", "grid");
        host.prepend(grid);
        tl.fromTo(
          grid,
          { scale: 1.1, opacity: 0.4 },
          { scale: 1.45, opacity: 1, duration: p.duration, ease: "none" },
          0,
        );
        enter(title(p.text), 0.1);
        break;
      }
      case "theme": {
        enter(eyebrow(p.kicker), 0);
        enter(node(content, "div", "theme-plate", p.text), 0.1);
        enter(node(content, "div", "theme-plate", p.subtitle), 0.35);
        break;
      }
      case "chart": {
        enter(eyebrow(p.kicker), 0);
        for (const [index, label, value] of [
          [0, p.text, p.value],
          [1, p.second, p.secondValue],
        ]) {
          const row = node(content, "div", "chart-row");
          node(row, "div", "", `${label}  ${value}`);
          const bar = node(row, "div", "bar");
          bar.style.width = `${value}%`;
          draw(bar, 0.15 + index * 0.28);
        }
        break;
      }
    }
    if (item.kind === "hook")
      tl.fromTo(
        content,
        { scale: 1 },
        { scale: 1.025, duration: p.duration - 0.8, ease: "none" },
        0.8,
      );
    if (tl.duration() > p.duration) tl.duration(p.duration);
    if (tl.duration() < p.duration)
      tl.to({}, { duration: p.duration - tl.duration() }, tl.duration());
    return tl;
  }
  return { create };
})();
