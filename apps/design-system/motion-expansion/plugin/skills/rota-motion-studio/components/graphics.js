(() => {
  const {map, smooth, label, mask, mix} = window.RotaMotion;

  function numberAt(time, start, end, from, to, locale = 'pt-BR', options = {}) {
    return new Intl.NumberFormat(locale, options).format(mix(from, to, smooth(map(time, start, end))));
  }

  function words(ctx, tokens, time, x, y, {size = 32, active = '#f7ad4a', rest = '#ddd'} = {}) {
    ctx.save();
    ctx.font = '600 ' + size + 'px Arial';
    for (const token of tokens) {
      if (token.start <= time) {
        const inBeat = time < token.end;
        label(ctx, token.text, x, y, {size, weight: 600, color: inBeat ? active : rest});
      }
      x += ctx.measureText(token.text + ' ').width;
    }
    ctx.restore();
  }

  function matte(ctx, width, height, progress, paint) {
    mask(ctx, width * (1 - smooth(progress)), 0, width, height, paint);
  }

  function project(point, camera, focal, width, height) {
    const x = point.x - camera.x, y = point.y - camera.y, z = point.z - camera.z;
    const yaw = camera.yaw || 0, pitch = camera.pitch || 0;
    const lateral = Math.cos(yaw) * x - Math.sin(yaw) * z;
    const forward = Math.sin(yaw) * x + Math.cos(yaw) * z;
    const vertical = Math.cos(pitch) * y - Math.sin(pitch) * forward;
    const depth = Math.sin(pitch) * y + Math.cos(pitch) * forward;
    if (depth <= .01) return null;
    const scale = focal / depth;
    return {x: width * .5 + lateral * scale, y: height * .5 - vertical * scale, depth, scale};
  }

  function mesh(ctx, vertices, faces, camera, focal) {
    const screen = vertices.map(vertex =>
      project(vertex, camera, focal, ctx.canvas.width, ctx.canvas.height));
    const visible = faces.flatMap(({indices, color}) => {
      const polygon = indices.map(index => screen[index]);
      if (polygon.length < 3 || polygon.some(point => !point)) return [];
      const depth = polygon.reduce((sum, point) => sum + point.depth, 0) / polygon.length;
      return [{polygon, depth, color}];
    });
    visible.sort((a, b) => b.depth - a.depth).forEach(({polygon, color}) => {
      ctx.beginPath();
      ctx.moveTo(polygon[0].x, polygon[0].y);
      for (const point of polygon.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  function motionBlur(ctx, draw, time, {
    fps = 30, samples = 5, exposure = .5, end = Infinity,
  } = {}) {
    if (!Number.isInteger(samples) || samples < 1 || samples > 16 ||
        !Number.isFinite(fps) || fps <= 0 || !(0 <= exposure && exposure <= 1)) {
      throw new Error('Configuração de exposição inválida.');
    }
    if (samples === 1 || exposure === 0) {
      draw(ctx, time);
      return;
    }
    const {width, height} = ctx.canvas;
    const stage = new OffscreenCanvas(width, height);
    const sample = stage.getContext('2d', {alpha: false});
    ctx.save();
    try {
      ctx.resetTransform();
      for (let i = 0; i < samples; i += 1) {
        const offset = (((i + .5) / samples) - .5) * exposure / fps;
        sample.save();
        try {
          sample.clearRect(0, 0, width, height);
          draw(sample, Math.min(end, Math.max(0, time + offset)));
        } finally {
          sample.restore();
        }
        ctx.globalAlpha = 1 / (i + 1);
        ctx.drawImage(stage, 0, 0);
      }
    } finally {
      ctx.restore();
    }
  }

  window.RotaGraphics = {numberAt, words, matte, project, mesh, motionBlur};
})();
