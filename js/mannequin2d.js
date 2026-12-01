// 2D front-view mannequin drawn in SVG, proportioned from height, weight and build.

import { TYPES, BUILDS, SKIN } from './catalog.js';
import { patternFill, palette } from './replica.js';
import { shade } from './color.js';
import { formalityOf } from './engine.js';

const OUT = 'stroke="rgba(0,0,0,0.38)" stroke-width="1" stroke-linejoin="round"';

export function bodyMetrics(profile = {}) {
  const hcm = clamp(profile.heightCm || 175, 140, 210);
  const build = BUILDS.find(b => b.id === profile.build) || BUILDS[1];
  let w = build.w;
  if (profile.weightKg) {
    const bmi = profile.weightKg / (hcm / 100) ** 2;
    w *= clamp(Math.sqrt(bmi / 23.5), 0.85, 1.3);
  }
  const heads = clamp(7.2 + (hcm - 160) / 40 * 0.8, 7, 8.2);
  return { hcm, w, shoulder: build.shoulder || 1, heads, skin: SKIN[profile.skin ?? 0] };
}

function landmarks(m) {
  const top = 22, H = 650, u = H / m.heads, cx = 150;
  const L = {
    cx, u, top, H,
    headCy: top + u * 0.5, headRx: u * 0.38, headRy: u * 0.5,
    neckY: top + u * 1.0, shY: top + u * 1.35,
    chestY: top + u * 2.0, waistY: top + u * 3.0, hipY: top + H * 0.44,
    crotchY: top + H * 0.485, kneeY: top + H * 0.72, ankleY: top + H * 0.955, footY: top + H,
    sh: u * 0.98 * m.w * m.shoulder, chest: u * 0.8 * m.w, waist: u * 0.66 * m.w, hip: u * 0.74 * m.w,
    neckW: u * 0.2 * Math.sqrt(m.w),
  };
  L.wristY = L.crotchY + u * 0.15;
  L.elbowY = L.shY + (L.wristY - L.shY) * 0.46;
  L.armW = u * 0.27 * m.w; L.wristW = u * 0.16 * Math.sqrt(m.w);
  L.thigh = u * 0.36 * m.w; L.knee = u * 0.22 * Math.sqrt(m.w); L.ankle = u * 0.13 * Math.sqrt(m.w);
  return L;
}

// Arm polygon for one side (s = -1 left, +1 right), from shoulder down to yEnd.
function armPath(L, s, yEnd, pad = 0) {
  const sx = L.cx + s * (L.sh - L.armW * 0.35);
  const t = (yEnd - L.shY) / (L.wristY - L.shY);
  const ex = sx + s * L.u * 0.22 * t;
  const wTop = L.armW + pad, wEnd = (L.armW + (L.wristW - L.armW) * t) + pad;
  const innerTop = sx - s * (wTop * 0.55);
  return `M${L.cx + s * (L.sh + pad * 0.5)} ${L.shY + 2 - pad * 0.3} Q${sx + s * wTop * 0.75} ${L.shY + 6} ${ex + s * wEnd * 0.5} ${yEnd}
    L${ex - s * wEnd * 0.5} ${yEnd} L${innerTop} ${Math.min(L.chestY + L.u * 0.35, yEnd)} Z`;
}

function torsoPath(L, yBottom, pad = 0, bottomHalf = null) {
  const b = bottomHalf ?? (yBottom > L.waistY ? L.waist + (L.hip - L.waist) * Math.min(1, (yBottom - L.waistY) / (L.hipY - L.waistY)) : L.waist);
  const c = L.cx;
  return `M${c - L.neckW - pad * 0.3} ${L.neckY + L.u * 0.12} L${c - L.sh - pad} ${L.shY + 2} Q${c - L.chest - pad} ${L.chestY} ${c - L.waist - pad} ${L.waistY}
    L${c - b - pad} ${yBottom} L${c + b + pad} ${yBottom} L${c + L.waist + pad} ${L.waistY} Q${c + L.chest + pad} ${L.chestY} ${c + L.sh + pad} ${L.shY + 2}
    L${c + L.neckW + pad * 0.3} ${L.neckY + L.u * 0.12} Q${c} ${L.neckY + L.u * 0.32} ${c - L.neckW - pad * 0.3} ${L.neckY + L.u * 0.12} Z`;
}

function legsPath(L, yTop, yEnd, pad = 0, taper = 1) {
  const c = L.cx, gap = L.u * 0.04;
  const t = (yEnd - L.crotchY) / (L.ankleY - L.crotchY);
  const hem = (L.thigh + (L.ankle - L.thigh) * t) * (t > 0.6 ? taper : 1) + pad;
  const hemC = c + (L.hip * 0.52) * (1 - t * 0.35);
  const topHalf = yTop <= L.waistY + 2 ? L.waist + pad : L.hip + pad;
  return `M${c - topHalf} ${yTop} L${c + topHalf} ${yTop} L${c + L.hip + pad} ${L.hipY}
    L${hemC + hem * 0.95} ${yEnd} L${hemC - hem * 1.05} ${yEnd} L${c + gap} ${L.crotchY + 4}
    L${2 * c - hemC + hem * 1.05} ${yEnd} L${2 * c - hemC - hem * 0.95} ${yEnd} L${c - L.hip - pad} ${L.hipY} Z`;
}

function bodySVG(L, skin) {
  const sk = `fill="${skin}" stroke="${shade(skin, -0.25)}" stroke-width="1"`;
  return `
    <ellipse cx="${L.cx}" cy="${L.headCy}" rx="${L.headRx}" ry="${L.headRy}" ${sk}/>
    <rect x="${L.cx - L.neckW}" y="${L.headCy + L.headRy * 0.7}" width="${L.neckW * 2}" height="${L.shY - L.headCy - L.headRy * 0.5}" ${sk}/>
    <path d="${armPath(L, -1, L.wristY)}" ${sk}/><path d="${armPath(L, 1, L.wristY)}" ${sk}/>
    <ellipse cx="${L.cx - L.sh - L.u * 0.12}" cy="${L.wristY + L.u * 0.22}" rx="${L.wristW * 0.6}" ry="${L.u * 0.24}" ${sk}/>
    <ellipse cx="${L.cx + L.sh + L.u * 0.12}" cy="${L.wristY + L.u * 0.22}" rx="${L.wristW * 0.6}" ry="${L.u * 0.24}" ${sk}/>
    <path d="${torsoPath(L, L.crotchY)}" ${sk}/>
    <path d="${legsPath(L, L.hipY - 10, L.ankleY + 4)}" ${sk}/>`;
}

function shoesSVG(L, item) {
  const kind = TYPES[item.type]?.shoe || 'dress';
  const { base, accent } = palette(item);
  const { defs, fill } = patternFill(item, 1.2);
  const sole = kind === 'sneaker' ? '#f1f1f1' : kind === 'sandal' ? shade(base, -0.3) : '#221e1b';
  const ft = c => {
    const x = c, y = L.ankleY - 4, w = L.ankle * 1.25, h = L.footY - y;
    const upper = kind === 'boot'
      ? `M${x - w} ${y - L.u * 0.45} L${x + w} ${y - L.u * 0.45} L${x + w * 1.1} ${y + h} L${x - w * 1.1} ${y + h} Z`
      : kind === 'sandal'
        ? `M${x - w} ${y + h * 0.55} L${x + w} ${y + h * 0.55} L${x + w} ${y + h * 0.75} L${x - w} ${y + h * 0.75} Z`
        : `M${x - w * 0.85} ${y} Q${x} ${y - 4} ${x + w * 0.85} ${y} Q${x + w * 1.25} ${y + h * 0.6} ${x + w * 1.1} ${y + h} L${x - w * 1.1} ${y + h} Q${x - w * 1.25} ${y + h * 0.6} ${x - w * 0.85} ${y} Z`;
    const laces = kind === 'sneaker' ? `<path d="M${x - 4} ${y + 4} L${x + 4} ${y + 4} M${x - 4} ${y + 8} L${x + 4} ${y + 8}" stroke="${accent}" stroke-width="1.2"/>` : '';
    return `<path d="${upper}" fill="${fill}" ${OUT}/>${laces}<rect x="${x - w * 1.15}" y="${L.footY - (kind === 'sneaker' ? 5 : 3)}" width="${w * 2.3}" height="${kind === 'sneaker' ? 6 : 4}" rx="2" fill="${sole}"/>`;
  };
  const off = L.hip * 0.52 * 0.65;
  return { defs, g: ft(L.cx - off) + ft(L.cx + off) };
}

export function mannequin2D(outfit, profile) {
  const m = bodyMetrics(profile);
  const L = landmarks(m);
  let defs = '', layers = '';
  const add = ({ defs: d, g }) => { defs += d; layers += g; };

  const top = outfit.top, bottom = outfit.bottom, outer = outfit.outer;
  const tucked = top && formalityOf(top) >= 3 && TYPES[top.type]?.collar === 'shirt';

  const drawBottom = () => {
    if (!bottom) return;
    const t = TYPES[bottom.type] || {};
    const pf = patternFill(bottom, 1.4);
    const yEnd = t.length === 'knee' ? L.kneeY + L.u * 0.05 : L.ankleY;
    const taper = t.fit === 'tailored' ? 0.85 : 1;
    let g = `<path d="${legsPath(L, L.waistY + L.u * 0.12, yEnd, 3, taper)}" fill="${pf.fill}" ${OUT}/>`;
    g += `<path d="M${L.cx - L.waist - 3} ${L.waistY + L.u * 0.24} L${L.cx + L.waist + 3} ${L.waistY + L.u * 0.24}" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>`;
    if (t.fit === 'tailored' && t.length === 'full') {
      const off = L.hip * 0.52;
      g += `<path d="M${L.cx - off} ${L.hipY + 6} L${L.cx - off * 0.68} ${yEnd - 4} M${L.cx + off} ${L.hipY + 6} L${L.cx + off * 0.68} ${yEnd - 4}" stroke="rgba(0,0,0,0.18)" stroke-width="1"/>`;
    }
    if (bottom.type === 'jeans') g += `<path d="M${L.cx} ${L.waistY + L.u * 0.25} L${L.cx} ${L.crotchY - 6}" stroke="#c99a3c" stroke-width="1"/>`;
    add({ defs: pf.defs, g });
  };

  const drawTop = () => {
    if (!top) return;
    const t = TYPES[top.type] || {};
    const pf = patternFill(top, 1.3);
    const yBottom = tucked ? L.waistY + L.u * 0.3 : L.hipY + L.u * 0.12;
    const sleeveEnd = t.sleeve === 'short' ? L.shY + (L.elbowY - L.shY) * 0.75 : L.wristY - 2;
    let g = `<path d="${armPath(L, -1, sleeveEnd, 3)}" fill="${pf.fill}" ${OUT}/><path d="${armPath(L, 1, sleeveEnd, 3)}" fill="${pf.fill}" ${OUT}/>`;
    g += `<path d="${torsoPath(L, yBottom, 2)}" fill="${pf.fill}" ${OUT}/>`;
    const c = L.cx, ny = L.neckY + L.u * 0.12;
    if (t.collar === 'shirt') {
      g += `<path d="M${c - L.neckW - 2} ${ny - 6} L${c - L.neckW * 1.6} ${ny + L.u * 0.22} L${c} ${ny + L.u * 0.2} L${c + L.neckW * 1.6} ${ny + L.u * 0.22} L${c + L.neckW + 2} ${ny - 6}" fill="${pf.fill}" ${OUT}/>`;
      g += `<path d="M${c} ${ny + L.u * 0.2} L${c} ${yBottom}" stroke="rgba(0,0,0,0.28)" stroke-width="1"/>`;
      for (let y = ny + L.u * 0.45; y < yBottom - 6; y += L.u * 0.42) g += `<circle cx="${c + 1.5}" cy="${y}" r="1.4" fill="rgba(0,0,0,0.35)"/>`;
    } else if (t.collar === 'polo') {
      g += `<path d="M${c - L.neckW - 2} ${ny - 5} L${c - L.neckW * 1.5} ${ny + L.u * 0.2} L${c} ${ny + L.u * 0.1} L${c + L.neckW * 1.5} ${ny + L.u * 0.2} L${c + L.neckW + 2} ${ny - 5}" fill="${pf.fill}" ${OUT}/>`;
      g += `<path d="M${c} ${ny + L.u * 0.1} L${c} ${ny + L.u * 0.55}" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>`;
    }
    if (top.type === 'knit') g += `<path d="M${c - L.hip} ${yBottom - 6} L${c + L.hip} ${yBottom - 6}" stroke="rgba(0,0,0,0.25)" stroke-width="2"/>`;
    add({ defs: pf.defs, g });
  };

  const drawOuter = () => {
    if (!outer) return;
    const t = TYPES[outer.type] || {};
    const pf = patternFill(outer, 1.4);
    const yBottom = t.style === 'tailored' ? L.crotchY + L.u * 0.2 : L.hipY + L.u * 0.25;
    let g = `<path d="${armPath(L, -1, L.wristY - 6, 6)}" fill="${pf.fill}" ${OUT}/><path d="${armPath(L, 1, L.wristY - 6, 6)}" fill="${pf.fill}" ${OUT}/>`;
    g += `<path d="${torsoPath(L, yBottom, 6, L.hip + 6)}" fill="${pf.fill}" ${OUT}/>`;
    const c = L.cx, ny = L.neckY + L.u * 0.1, btn = L.waistY - L.u * 0.05;
    if (top) {
      const tp = patternFill(top, 1.3);
      defs += tp.defs;
      g += `<path d="M${c - L.neckW * 1.7} ${ny} L${c} ${btn} L${c + L.neckW * 1.7} ${ny} Z" fill="${tp.fill}" ${OUT}/>`;
      if (TYPES[top.type]?.collar === 'shirt') g += `<path d="M${c - L.neckW - 1} ${ny - 4} L${c - L.neckW * 1.3} ${ny + L.u * 0.2} L${c} ${ny + L.u * 0.18} L${c + L.neckW * 1.3} ${ny + L.u * 0.2} L${c + L.neckW + 1} ${ny - 4}" fill="${tp.fill}" ${OUT}/>`;
    }
    if (t.style === 'tailored') {
      const lap = shade(palette(outer).base, -0.12);
      g += `<path d="M${c - L.neckW * 1.7} ${ny} L${c - L.neckW * 2.6} ${L.chestY - L.u * 0.1} L${c - L.neckW * 1.9} ${L.chestY + L.u * 0.05} L${c} ${btn} Z" fill="${lap}" ${OUT}/>`;
      g += `<path d="M${c + L.neckW * 1.7} ${ny} L${c + L.neckW * 2.6} ${L.chestY - L.u * 0.1} L${c + L.neckW * 1.9} ${L.chestY + L.u * 0.05} L${c} ${btn} Z" fill="${lap}" ${OUT}/>`;
      g += `<path d="M${c} ${btn} L${c - L.u * 0.12} ${yBottom}" stroke="rgba(0,0,0,0.35)" stroke-width="1"/>`;
      g += `<circle cx="${c}" cy="${btn + L.u * 0.12}" r="2.2" fill="${shade(palette(outer).base, -0.4)}"/><circle cx="${c}" cy="${btn + L.u * 0.5}" r="2.2" fill="${shade(palette(outer).base, -0.4)}"/>`;
      g += `<path d="M${c - L.hip * 0.8} ${L.hipY - L.u * 0.05} L${c - L.hip * 0.25} ${L.hipY - L.u * 0.05} M${c + L.hip * 0.8} ${L.hipY - L.u * 0.05} L${c + L.hip * 0.25} ${L.hipY - L.u * 0.05}" stroke="rgba(0,0,0,0.3)" stroke-width="1.2"/>`;
    } else {
      g += `<path d="M${c} ${btn} L${c} ${yBottom}" stroke="rgba(0,0,0,0.35)" stroke-width="1"/>`;
      g += `<rect x="${c - L.chest * 0.75}" y="${L.chestY - L.u * 0.15}" width="${L.u * 0.32}" height="${L.u * 0.28}" fill="none" ${OUT}/>`;
      g += `<rect x="${c + L.chest * 0.75 - L.u * 0.32}" y="${L.chestY - L.u * 0.15}" width="${L.u * 0.32}" height="${L.u * 0.28}" fill="none" ${OUT}/>`;
    }
    add({ defs: pf.defs, g });
  };

  // Layer order: tucked shirts go under the trousers.
  if (tucked) { drawTop(); drawBottom(); } else { drawBottom(); drawTop(); }
  drawOuter();
  if (outfit.shoes) add(shoesSVG(L, outfit.shoes));

  return `<svg viewBox="0 0 300 690" xmlns="http://www.w3.org/2000/svg" class="mannequin2d" role="img" aria-label="Outfit on mannequin">
    <defs>${defs}</defs>
    <ellipse cx="150" cy="${L.footY + 6}" rx="${L.hip * 1.4}" ry="6" fill="rgba(0,0,0,0.08)"/>
    ${bodySVG(L, m.skin)}${layers}
  </svg>`;
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
