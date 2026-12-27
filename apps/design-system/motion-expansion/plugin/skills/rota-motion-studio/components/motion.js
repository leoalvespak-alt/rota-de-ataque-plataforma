(() => {
  const unit = (x) => Math.max(0, Math.min(1, x));
  const cubic = (x) => 1 - (1 - unit(x)) ** 3;
  const smooth = (x) => {
    const t = unit(x);
    return t * t * (3 - 2 * t);
  };
  const map = (x, a, b) => unit((x - a) / (b - a));
  const mix = (a, b, x) => a + (b - a) * x;
  const spring = (s, stiffness = 13, damping = 7) =>
    s <= 0 ? 0 : 1 - Math.exp(-damping * s) * Math.cos(stiffness * s);

  function label(ctx, value, x, y, {size = 24, font = 'Arial', color = '#fff',
    weight = 400, align = 'left'} = {}) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }

  function line(ctx, points, color, width = 1) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function disc(ctx, x, y, rx, ry, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function mask(ctx, x, y, w, h, draw) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    draw();
    ctx.restore();
  }

  function caption(ctx, cues, t, x, y, width, color) {
    const cue = cues.find(({start, end}) => start <= t && t < end);
    if (!cue) return;
    ctx.save();
    ctx.font = '600 26px Arial';
    const words = cue.text.split(/\s+/);
    const lines = [''];
    for (const word of words) {
      const last = lines.length - 1;
      const candidate = (lines[last] + ' ' + word).trim();
      if (ctx.measureText(candidate).width > width && lines[last]) lines.push(word);
      else lines[last] = candidate;
    }
    lines.forEach((text, i) => label(ctx, text, x, y + i * 31, {size: 26, color, weight: 600}));
    ctx.restore();
  }

  window.RotaMotion = {unit, cubic, smooth, map, mix, spring, label, line, disc, mask, caption};
})();
