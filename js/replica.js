// Digital replica: each item is redrawn as a vector from its type, colours and pattern.

import { TYPES } from './catalog.js';
import { shade, luminance } from './color.js';

let pid = 0;

export function palette(item) {
  const base = item.colors[0]?.hex || '#888888';
  const accent = item.colors[1]?.hex || (luminance(base) > 0.4 ? shade(base, -0.35) : shade(base, 0.45));
  const third = item.colors[2]?.hex || accent;
  return { base, accent, third };
}

// Returns { defs, fill } for an SVG fill reflecting the item's pattern.
export function patternFill(item, scale = 1) {
  const { base, accent, third } = palette(item);
  const id = 'p' + (++pid);
  const s = 8 * scale;
  let body = '';
  switch (item.pattern) {
    case 'stripe':
      body = `<rect width="${s}" height="${s}" fill="${base}"/><rect width="${s * 0.3}" height="${s}" fill="${accent}"/>`;
      break;
    case 'check':
      body = `<rect width="${s * 1.5}" height="${s * 1.5}" fill="${base}"/>
        <rect width="${s * 0.6}" height="${s * 1.5}" fill="${accent}" opacity="0.55"/>
        <rect width="${s * 1.5}" height="${s * 0.6}" fill="${accent}" opacity="0.55"/>
        <rect x="${s * 1.0}" width="${s * 0.12}" height="${s * 1.5}" fill="${third}" opacity="0.6"/>`;
      return wrap(id, s * 1.5, body);
    case 'print':
      body = `<rect width="${s * 1.4}" height="${s * 1.4}" fill="${base}"/>
        <circle cx="${s * 0.35}" cy="${s * 0.35}" r="${s * 0.18}" fill="${accent}"/>
        <path d="M${s * 0.9} ${s * 0.8} q${s * 0.2} ${-s * 0.3} ${s * 0.4} 0 q${-s * 0.2} ${s * 0.3} ${-s * 0.4} 0z" fill="${third}"/>`;
      return wrap(id, s * 1.4, body);
    default:
      return { defs: '', fill: base };
  }
  return wrap(id, s, body);
}

function wrap(id, size, body) {
  return { defs: `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${size}" height="${size}">${body}</pattern>`, fill: `url(#${id})` };
}

const LINE = 'stroke="rgba(0,0,0,0.35)" stroke-width="0.8" fill="none" stroke-linejoin="round"';

const SHAPES = {
  top_long: 'M35 12 L65 12 L82 20 L94 70 L84 73 L74 38 L74 92 L26 92 L26 38 L16 73 L6 70 L18 20 Z',
  top_short: 'M35 12 L65 12 L84 20 L93 40 L77 45 L74 38 L74 92 L26 92 L26 38 L23 45 L7 40 L16 20 Z',
  outer: 'M34 10 L66 10 L84 18 L95 74 L84 77 L75 38 L75 94 L25 94 L25 38 L16 77 L5 74 L16 18 Z',
  trousers: 'M28 8 L72 8 L77 94 L56 94 L50 32 L44 94 L23 94 Z',
  slim_trousers: 'M30 8 L70 8 L72 94 L55 94 L50 32 L45 94 L28 94 Z',
  shorts: 'M28 8 L72 8 L79 58 L54 60 L50 30 L46 60 L21 58 Z',
};

export function itemSVG(item, size = 100) {
  const t = TYPES[item.type] || {};
  const { base, accent } = palette(item);
  const { defs, fill } = patternFill(item, 0.8);
  let g = '';
  if (t.cat === 'top') {
    g += `<path d="${t.sleeve === 'short' ? SHAPES.top_short : SHAPES.top_long}" fill="${fill}" ${LINE.replace('fill="none"', '')}/>`;
    if (t.collar === 'shirt') g += `<path d="M38 12 L50 24 L62 12 M50 24 L50 92" ${LINE}/>` + dots(50, [32, 46, 60, 74]);
    else if (t.collar === 'polo') g += `<path d="M38 12 L46 22 L50 16 L54 22 L62 12 M50 16 L50 36" ${LINE}/>` + dots(50, [24, 32]);
    else g += `<path d="M38 12 Q50 22 62 12" ${LINE}/>`;
    if (item.type === 'knit') g += `<path d="M26 87 L74 87" ${LINE}/>`;
  } else if (t.cat === 'bottom') {
    const shape = t.length === 'knee' ? SHAPES.shorts : t.fit === 'tailored' ? SHAPES.slim_trousers : SHAPES.trousers;
    g += `<path d="${shape}" fill="${fill}" ${LINE.replace('fill="none"', '')}/>`;
    g += `<path d="M${t.fit === 'tailored' ? 30 : 28} 14 L${t.fit === 'tailored' ? 70 : 72} 14" ${LINE}/>`;
    if (item.type === 'jeans') g += `<path d="M32 16 Q36 26 42 22 M68 16 Q64 26 58 22" stroke="#d9a441" stroke-width="0.8" fill="none"/>`;
    if (t.fit === 'tailored' && t.length === 'full') g += `<path d="M39 34 L37 92 M61 34 L63 92" stroke="rgba(0,0,0,0.18)" stroke-width="0.6"/>`;
  } else if (t.cat === 'outer') {
    g += `<path d="${SHAPES.outer}" fill="${fill}" ${LINE.replace('fill="none"', '')}/>`;
    if (t.style === 'tailored') {
      g += `<path d="M42 10 L50 60 L58 10" fill="#f4f2ee" stroke="rgba(0,0,0,0.3)" stroke-width="0.6"/>`;
      g += `<path d="M42 10 L38 30 L46 36 L50 60 M58 10 L62 30 L54 36 L50 60" ${LINE}/>` + dots(50, [66, 76]);
      g += `<path d="M30 70 L42 70 M58 70 L70 70" ${LINE}/>`;
    } else {
      g += `<path d="M40 10 L50 20 L60 10 M50 20 L50 94" ${LINE}/>`;
      g += `<rect x="30" y="34" width="12" height="10" ${LINE}/><rect x="58" y="34" width="12" height="10" ${LINE}/>`;
    }
  } else if (t.cat === 'shoes') {
    g += shoeSVG(t.shoe, base, accent, fill);
  }
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${g}</svg>`;
}

function dots(x, ys) { return ys.map(y => `<circle cx="${x}" cy="${y}" r="1.2" fill="rgba(0,0,0,0.35)"/>`).join(''); }

export function shoeSVG(kind, base, accent, fill = base, x = 0, y = 0, sc = 1) {
  const tr = `transform="translate(${x} ${y}) scale(${sc})"`;
  const sole = kind === 'sneaker' ? '#f2f2f2' : kind === 'sandal' ? shade(base, -0.3) : '#2b2622';
  let upper;
  switch (kind) {
    case 'boot': upper = 'M14 74 L14 30 L42 30 L46 52 Q74 52 88 64 Q92 68 92 74 Z'; break;
    case 'sneaker': upper = 'M8 72 Q8 52 26 50 L48 46 Q72 48 86 60 Q94 64 93 72 Z'; break;
    case 'loafer': upper = 'M8 72 Q10 58 26 58 L52 56 Q72 56 86 64 Q93 68 92 72 Z'; break;
    case 'sandal': upper = 'M20 70 Q40 52 60 60 M40 70 Q60 54 82 66'; break;
    default: upper = 'M8 72 Q10 56 28 55 L52 53 Q72 53 86 62 Q93 66 92 72 Z';
  }
  if (kind === 'sandal') {
    return `<g ${tr}><rect x="8" y="70" width="86" height="6" rx="3" fill="${sole}"/><path d="${upper}" stroke="${base}" stroke-width="5" fill="none" stroke-linecap="round"/></g>`;
  }
  let extra = '';
  if (kind === 'loafer') extra = `<path d="M46 58 Q56 64 66 58" stroke="${shade(base, -0.35)}" stroke-width="2" fill="none"/>`;
  if (kind === 'sneaker') extra = `<path d="M40 50 L44 60 M48 48 L52 58 M56 49 L60 59" stroke="${accent}" stroke-width="1.5"/>`;
  if (kind === 'dress') extra = `<path d="M40 56 Q46 52 54 54" stroke="rgba(0,0,0,0.35)" stroke-width="1" fill="none"/>`;
  return `<g ${tr}><path d="${upper}" fill="${fill}" stroke="rgba(0,0,0,0.35)" stroke-width="0.8"/>${extra}<rect x="6" y="72" width="88" height="${kind === 'sneaker' ? 7 : 4}" rx="2" fill="${sole}"/></g>`;
}

// Canvas texture for the 3D view.
export function patternCanvas(item, px = 256, repeats = 8) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d');
  const { base, accent, third } = palette(item);
  ctx.fillStyle = base; ctx.fillRect(0, 0, px, px);
  const cell = px / repeats;
  if (item.pattern === 'stripe') {
    ctx.fillStyle = accent;
    for (let i = 0; i < repeats; i++) ctx.fillRect(i * cell, 0, cell * 0.3, px);
  } else if (item.pattern === 'check') {
    ctx.globalAlpha = 0.55; ctx.fillStyle = accent;
    for (let i = 0; i < repeats; i++) { ctx.fillRect(i * cell, 0, cell * 0.4, px); ctx.fillRect(0, i * cell, px, cell * 0.4); }
    ctx.globalAlpha = 0.6; ctx.fillStyle = third;
    for (let i = 0; i < repeats; i++) ctx.fillRect(i * cell + cell * 0.7, 0, cell * 0.08, px);
    ctx.globalAlpha = 1;
  } else if (item.pattern === 'print') {
    for (let i = 0; i < repeats; i++) for (let j = 0; j < repeats; j++) {
      ctx.fillStyle = (i + j) % 2 ? accent : third;
      ctx.beginPath(); ctx.arc(i * cell + cell * 0.3 + (j % 2) * cell * 0.4, j * cell + cell * 0.4, cell * 0.16, 0, Math.PI * 2); ctx.fill();
    }
  }
  return c;
}
