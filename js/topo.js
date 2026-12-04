// Subtle topographic contour lines, drawn once per resize onto a 2D canvas (marching squares over fractal value noise).
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const lerp = (a, b, t) => a + (b - a) * t;
function vn(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v);
}
const fbm = (x, y, s) => vn(x, y, s) * 0.55 + vn(x * 2.1, y * 2.1, s + 3) * 0.3 + vn(x * 4.3, y * 4.3, s + 7) * 0.15;

export function drawTopo(canvas, w, h, seed = 7) {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, w, h);
  const cell = 14, cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1, sc = 1 / 430;
  const f = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) f[j * cols + i] = fbm(i * cell * sc, j * cell * sc, seed);
  const LEVELS = 15;
  for (let li = 0; li < LEVELS; li++) {
    const L = 0.2 + (0.62 * li) / (LEVELS - 1), major = li % 4 === 0;
    ctx.beginPath();
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], d = f[(j + 1) * cols + i];
      const idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const x0 = i * cell, y0 = j * cell;
      const T = () => [x0 + (cell * (L - a)) / (b - a), y0], R = () => [x0 + cell, y0 + (cell * (L - b)) / (c - b)];
      const B = () => [x0 + (cell * (L - d)) / (c - d), y0 + cell], Lf = () => [x0, y0 + (cell * (L - a)) / (d - a)];
      const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
      switch (idx) {
        case 1: case 14: seg(Lf(), B()); break;
        case 2: case 13: seg(B(), R()); break;
        case 3: case 12: seg(Lf(), R()); break;
        case 4: case 11: seg(T(), R()); break;
        case 5: seg(T(), Lf()); seg(B(), R()); break;
        case 6: case 9: seg(T(), B()); break;
        case 7: case 8: seg(T(), Lf()); break;
        case 10: seg(T(), R()); seg(Lf(), B()); break;
      }
    }
    ctx.strokeStyle = major ? 'rgba(147,22,22,0.14)' : 'rgba(147,22,22,0.07)';  // About-page red
    ctx.lineWidth = major ? 1.3 : 0.9; ctx.stroke();
  }
}
