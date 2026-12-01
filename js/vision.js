// On-device photo analysis: dominant garment colours and pattern type.
// The photo is drawn to an off-screen canvas, analysed, and then dropped. Nothing is stored.

import { rgbToHex, rgbToHsl } from './color.js';

const MAX_SIDE = 160;

export async function analyzeFile(file) {
  const bmp = await loadBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(8, Math.round(bmp.width * scale));
  const h = Math.max(8, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  const { data } = ctx.getImageData(0, 0, w, h);
  const result = analyzePixels(data, w, h);
  canvas.width = canvas.height = 0; // release pixel memory
  return result;
}

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- pure analysis (testable without a browser) ----------

export function analyzePixels(data, w, h) {
  const n = w * h;
  const px = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { px[i * 3] = data[i * 4]; px[i * 3 + 1] = data[i * 4 + 1]; px[i * 3 + 2] = data[i * 4 + 2]; }

  const k = 6;
  const { centers, labels } = kmeans(px, n, k);

  // Border ring vs centre box tell background from garment.
  const bw = Math.max(1, Math.round(Math.min(w, h) * 0.08));
  const cx0 = Math.round(w * 0.25), cx1 = Math.round(w * 0.75), cy0 = Math.round(h * 0.25), cy1 = Math.round(h * 0.75);
  const count = new Array(k).fill(0), border = new Array(k).fill(0), centre = new Array(k).fill(0);
  let borderTotal = 0, centreTotal = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = labels[y * w + x];
    count[c]++;
    if (x < bw || y < bw || x >= w - bw || y >= h - bw) { border[c]++; borderTotal++; }
    if (x >= cx0 && x < cx1 && y >= cy0 && y < cy1) { centre[c]++; centreTotal++; }
  }
  const isBg = new Array(k).fill(false);
  for (let c = 0; c < k; c++) {
    const bShare = border[c] / borderTotal, cShare = centre[c] / centreTotal;
    if (bShare > 0.12 && bShare > cShare * 2.2) isBg[c] = true;
  }

  // Garment colours, weighted by presence in the centre box, merged if close.
  let groups = [];
  for (let c = 0; c < k; c++) {
    if (isBg[c]) continue;
    const wgt = centre[c] / centreTotal;
    if (wgt < 0.04) continue;
    groups.push({ rgb: centers[c].slice(), weight: wgt });
  }
  groups.sort((a, b) => b.weight - a.weight);
  const merged = [];
  for (const g of groups) {
    const m = merged.find(x => dist(x.rgb, g.rgb) < 70 || sameGrey(x.rgb, g.rgb));
    if (m) {
      const t = m.weight + g.weight;
      m.rgb = m.rgb.map((v, i) => (v * m.weight + g.rgb[i] * g.weight) / t);
      m.weight = t;
    } else merged.push({ ...g });
  }
  merged.sort((a, b) => b.weight - a.weight);
  const total = merged.reduce((s, g) => s + g.weight, 0) || 1;
  let colors = merged.slice(0, 3).map(g => ({ hex: rgbToHex(g.rgb), weight: +(g.weight / total).toFixed(2) })).filter(c => c.weight >= 0.08);
  if (!colors.length) colors = [{ hex: rgbToHex(centers[0]), weight: 1 }];

  const pattern = detectPattern(px, labels, isBg, w, h);
  return { colors, pattern };
}

function detectPattern(px, labels, isBg, w, h) {
  const x0 = Math.round(w * 0.3), x1 = Math.round(w * 0.7), y0 = Math.round(h * 0.3), y1 = Math.round(h * 0.7);
  const bw = x1 - x0, bh = y1 - y0;
  if (bw < 6 || bh < 6) return 'solid';
  const L = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = (y + y0) * w + (x + x0);
    L[y * bw + x] = 0.299 * px[i * 3] + 0.587 * px[i * 3 + 1] + 0.114 * px[i * 3 + 2];
  }
  // Strong-edge fraction separates solids (soft shading only) from patterns.
  let strong = 0, cells = 0, ax = 0, ay = 0;
  for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) {
    const gx = cdiff(px, (y + y0) * w + x + x0 + 1, (y + y0) * w + x + x0 - 1);
    const gy = cdiff(px, (y + y0 + 1) * w + x + x0, (y + y0 - 1) * w + x + x0);
    if (gx + gy > 80) {
      strong++;
      if (gy < gx * 0.35) ax++; else if (gx < gy * 0.35) ay++;
    }
    cells++;
  }
  const strongFrac = strong / cells;
  if (strongFrac < 0.05) return 'solid';
  // Edges mostly horizontal/vertical: stripes (one axis) or checks (both axes).
  if ((ax + ay) / strong > 0.75) {
    const hi = Math.max(ax, ay), lo = Math.min(ax, ay);
    return hi > lo * 3 ? 'stripe' : 'check';
  }

  // Separable structure: stripes vary along one axis, checks along both, prints along neither.
  const mean = L.reduce((s, v) => s + v, 0) / L.length;
  let vt = 0; for (const v of L) vt += (v - mean) ** 2; vt /= L.length;
  if (vt < 1e-6) return 'solid';
  const colMeans = new Float32Array(bw), rowMeans = new Float32Array(bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { colMeans[x] += L[y * bw + x] / bh; rowMeans[y] += L[y * bw + x] / bw; }
  const variance = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length; };
  const vc = variance(colMeans) / vt, vr = variance(rowMeans) / vt;
  const sep = vc + vr;
  if (sep > 0.45) {
    const hi = Math.max(vc, vr), lo = Math.min(vc, vr);
    return hi > lo * 3 ? 'stripe' : 'check';
  }
  return 'print';
}

function cdiff(px, i, j) {
  return Math.abs(px[i * 3] - px[j * 3]) + Math.abs(px[i * 3 + 1] - px[j * 3 + 1]) + Math.abs(px[i * 3 + 2] - px[j * 3 + 2]);
}

function sameGrey(a, b) {
  const p = rgbToHsl(a), q = rgbToHsl(b);
  return p.s < 0.12 && q.s < 0.12 && Math.abs(p.l - q.l) < 0.2;
}

function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

// Deterministic k-means++ (seeded) on RGB.
function kmeans(px, n, k, iters = 12) {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const centers = [];
  const first = Math.floor(rand() * n);
  centers.push([px[first * 3], px[first * 3 + 1], px[first * 3 + 2]]);
  const d2 = new Float32Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = (px[i * 3] - c[0]) ** 2 + (px[i * 3 + 1] - c[1]) ** 2 + (px[i * 3 + 2] - c[2]) ** 2;
      if (d < d2[i]) d2[i] = d;
      sum += d2[i];
    }
    if (sum === 0) { centers.push(c.slice()); continue; }
    let r = rand() * sum, idx = 0;
    for (; idx < n - 1; idx++) { r -= d2[idx]; if (r <= 0) break; }
    centers.push([px[idx * 3], px[idx * 3 + 1], px[idx * 3 + 2]]);
  }
  const labels = new Uint8Array(n);
  for (let it = 0; it < iters; it++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (px[i * 3] - centers[c][0]) ** 2 + (px[i * 3 + 1] - centers[c][1]) ** 2 + (px[i * 3 + 2] - centers[c][2]) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      labels[i] = best;
      const s = sums[best]; s[0] += px[i * 3]; s[1] += px[i * 3 + 1]; s[2] += px[i * 3 + 2]; s[3]++;
    }
    for (let c = 0; c < k; c++) if (sums[c][3]) centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
  }
  return { centers, labels };
}
