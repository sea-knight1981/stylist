// Styling engine: scores every top x bottom x shoes x (jacket | none) combination.
// Pure functions, no DOM access.

import { TYPES, OCCASIONS } from './catalog.js';
import { hsl, isNeutral, hueDist, hexToRgb } from './color.js';

const colourDist = (a, b) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

const DAY = 86400000;

export const formalityOf = it => it.formality ?? TYPES[it.type]?.formality ?? 2;
const primary = it => it.colors?.[0]?.hex || '#808080';
const patterned = it => it && it.pattern && it.pattern !== 'solid';

export function comboKey(o) {
  return [o.top?.id, o.bottom?.id, o.shoes?.id, o.outer?.id].filter(Boolean).sort().join('|');
}

export function tempToBand(c) {
  if (c == null || isNaN(c)) return 'warm';
  return c >= 32 ? 'hot' : c >= 26 ? 'warm' : c >= 18 ? 'mild' : 'cool';
}

function harmony(a, b, mood, why) {
  const ca = primary(a), cb = primary(b);
  const na = isNeutral(ca), nb = isNeutral(cb);
  if (na && nb) return 0.35;
  if (na || nb) return 0.45;
  const ha = hsl(ca), hb = hsl(cb);
  const d = hueDist(ha.h, hb.h);
  if (d < 25) {
    if (Math.abs(ha.l - hb.l) < 0.1) return -0.3; // same colour head to toe
    why.push([0.3, 'Tonal colours']);
    return 0.3;
  }
  if (d < 60) { why.push([0.4, 'Analogous colours']); return 0.4; }
  if (d >= 140) {
    if (mood === 'bold') { why.push([0.6, 'Complementary colour contrast']); return 0.6; }
    return -0.1;
  }
  return -0.6; // clashing mid-distance hues
}

export function scoreOutfit(o, ctx) {
  const occ = OCCASIONS.find(x => x.id === ctx.occasion) || OCCASIONS[0];
  const { mood = 'any', weather = 'warm', history = [], feedback = {}, now = Date.now() } = ctx;
  const why = [];
  let s = 0;
  const pieces = [o.top, o.bottom, o.shoes, o.outer].filter(Boolean);
  const clothes = [o.top, o.bottom, o.outer].filter(Boolean);

  // Formality: each piece within the occasion band, outfit average near target, pieces coherent.
  const fs = pieces.map(formalityOf);
  for (const f of fs) {
    const out = f < occ.fmin ? occ.fmin - f : f > occ.fmax ? f - occ.fmax : 0;
    if (out > 1.5) return null;
    s -= 1.5 * out;
  }
  const avgF = fs.reduce((a, b) => a + b, 0) / fs.length;
  s -= 0.6 * Math.abs(avgF - occ.target);
  const spread = Math.max(...fs) - Math.min(...fs);
  if (spread > 2) s -= 0.8 * (spread - 2);
  if (Math.abs(avgF - occ.target) < 0.5) why.push([0.5, `Right formality for ${occ.label.toLowerCase()}`]);

  // Jacket rules and weather.
  const warmPieces = pieces.filter(p => TYPES[p.type]?.warm);
  if (occ.outer === 'required' && !o.outer) return null;
  if (occ.outer === 'no' && o.outer) return null;
  if (o.outer) {
    if (occ.outer === 'preferred') { s += 0.8; why.push([0.6, 'Jacket adds polish']); }
    if (weather === 'hot') s -= (occ.outer === 'optional' ? 1.4 : 0.3);
    if (weather === 'warm') s -= (occ.outer === 'optional' ? 0.5 : 0);
    if (weather === 'cool') { s += 0.8; why.push([0.5, 'Extra layer for cooler weather']); }
    if (weather === 'mild') s += 0.2;
  } else if (weather === 'cool' && occ.outer !== 'no') s -= 0.4;
  if (weather === 'hot' || weather === 'warm') s -= warmPieces.length * (weather === 'hot' ? 1.0 : 0.4);
  if (weather === 'hot' && o.bottom.type === 'jeans') s -= 0.2;
  if (weather === 'hot' && TYPES[o.top.type]?.sleeve === 'short' && occ.fmax <= 3) { s += 0.3; why.push([0.3, 'Light and cool for the heat']); }

  // A suit jacket belongs with its matching trousers.
  if (o.outer?.type === 'suit_jacket') {
    const same = o.bottom.type === 'suit_trousers' && colourDist(primary(o.outer), primary(o.bottom)) < 40;
    if (same) { s += 0.6; why.push([0.9, 'Matched suit']); } else s -= 2.0;
  } else if (o.bottom.type === 'suit_trousers' && o.outer) s -= 0.4;

  // Colour harmony across visible pairs.
  s += harmony(o.top, o.bottom, mood, why);
  if (o.outer) { s += 0.7 * harmony(o.outer, o.top, mood, why); s += 0.7 * harmony(o.outer, o.bottom, mood, why); }
  if (o.shoes) {
    const sl = hsl(primary(o.shoes)).l;
    if (formalityOf(o.shoes) >= 4 && sl < 0.4) s += 0.3;
    s += 0.5 * harmony(o.shoes, o.bottom, mood, []);
  }

  // Light/dark contrast between top half and trousers.
  const upper = o.outer || o.top;
  const contrast = Math.abs(hsl(primary(upper)).l - hsl(primary(o.bottom)).l);
  const sats = clothes.map(p => hsl(primary(p)).s * (isNeutral(primary(p)) ? 0.3 : 1));
  const maxSat = Math.max(...sats), avgSat = sats.reduce((a, b) => a + b, 0) / sats.length;
  const nPat = clothes.filter(patterned).length;

  // Patterns: one is plenty.
  if (nPat > 1) {
    s -= mood === 'bold' ? 0.3 : 1.0;
    const types = clothes.filter(patterned).map(p => p.pattern);
    if (new Set(types).size < types.length) s -= 0.5;
  }

  switch (mood) {
    case 'confident':
      s += 1.0 * contrast + 0.3 * Math.max(-1, Math.min(1, avgF - occ.target));
      if (o.outer && TYPES[o.outer.type]?.style === 'tailored') { s += 0.4; why.push([0.7, 'Structured jacket projects confidence']); }
      if (hsl(primary(o.bottom)).l < 0.35) s += 0.3;
      if (contrast > 0.35) why.push([0.6, 'Strong light/dark contrast']);
      break;
    case 'relaxed':
      s += 0.5 * (1 - avgSat) - 0.3 * (avgF - occ.target);
      if (o.outer && TYPES[o.outer.type]?.style === 'tailored') s -= 0.4;
      if (avgSat < 0.35) why.push([0.6, 'Soft, easy colours']);
      break;
    case 'bold':
      s += 0.9 * maxSat + 0.6 * contrast + (nPat === 1 ? 0.4 : 0);
      if (maxSat > 0.45) why.push([0.7, 'A statement colour']);
      if (nPat === 1) why.push([0.5, 'Pattern as the focal point']);
      break;
    case 'understated':
      s += (clothes.every(p => isNeutral(primary(p))) ? 0.7 : 0) - 0.4 * nPat - 0.6 * maxSat - 0.5 * contrast;
      if (clothes.every(p => isNeutral(primary(p)))) why.push([0.7, 'All-neutral palette']);
      break;
    default:
      s += 0.3 * contrast;
  }

  // Rotation: avoid repeating recently worn pieces.
  for (const p of pieces) {
    const last = lastWorn(p.id, history);
    if (last != null) {
      const days = (now - last) / DAY;
      if (days < 7) s -= 1.2 * (1 - days / 7);
    } else s += 0.15;
    if (p.fav) s += 0.2;
  }

  // Feedback on whole outfits and on pairs.
  const key = comboKey(o);
  if (feedback[key] === -1) return null;
  if (feedback[key] === 1) { s += 1.0; why.push([0.8, 'You liked this before']); }
  const ids = pieces.map(p => p.id);
  for (const [k, v] of Object.entries(feedback)) {
    const kid = k.split('|');
    const overlap = ids.filter(id => kid.includes(id)).length;
    if (overlap >= 2 && k !== key) s += v === 1 ? 0.25 : -0.35;
  }

  if (ctx.jitter) s += ctx.jitter();
  return { ...o, score: s, reasons: dedupe(why) };
}

function dedupe(why) {
  const seen = new Set();
  return why.sort((a, b) => b[0] - a[0]).map(w => w[1]).filter(r => !seen.has(r) && seen.add(r)).slice(0, 3);
}

export function lastWorn(id, history) {
  let t = null;
  for (const h of history) if (h.itemIds.includes(id) && (t == null || h.ts > t)) t = h.ts;
  return t;
}

export function suggest(items, ctx, n = 3) {
  const occ = OCCASIONS.find(x => x.id === ctx.occasion) || OCCASIONS[0];
  const usable = items.filter(it => !!TYPES[it.type]?.sport === !!occ.sport || (occ.sport && formalityOf(it) <= 1));
  const by = cat => usable.filter(it => TYPES[it.type]?.cat === cat);
  let tops = by('top'), bottoms = by('bottom'), shoes = by('shoes'), outers = by('outer');
  const missing = [];
  if (!tops.length) missing.push('tops');
  if (!bottoms.length) missing.push('trousers');
  if (missing.length) return { outfits: [], missing };

  if (ctx.pinnedId) {
    const p = items.find(i => i.id === ctx.pinnedId);
    const cat = p && TYPES[p.type]?.cat;
    if (cat === 'top') tops = [p]; else if (cat === 'bottom') bottoms = [p]; else if (cat === 'shoes') shoes = [p]; else if (cat === 'outer') outers = [p];
  }
  const shoeOpts = shoes.length ? shoes : [null];
  const pinnedOuter = ctx.pinnedId && outers.length === 1 && outers[0].id === ctx.pinnedId;
  const outerOpts = pinnedOuter ? outers : [null, ...outers];

  let seed = ctx.seed || 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const jitter = ctx.seed ? () => (rand() - 0.5) * 0.5 : null;

  const scored = [];
  for (const top of tops) for (const bottom of bottoms) for (const sh of shoeOpts) for (const outer of outerOpts) {
    const r = scoreOutfit({ top, bottom, shoes: sh, outer }, { ...ctx, jitter });
    if (r) scored.push(r);
  }
  scored.sort((a, b) => b.score - a.score);

  // Keep suggestions varied: no two share more than one piece.
  const picks = [];
  for (const o of scored) {
    if (picks.length >= n) break;
    const ids = new Set([o.top, o.bottom, o.shoes, o.outer].filter(Boolean).map(p => p.id));
    if (picks.every(p => [p.top, p.bottom, p.shoes, p.outer].filter(Boolean).filter(x => ids.has(x.id)).length <= 1)) picks.push(o);
  }
  for (const o of scored) { if (picks.length >= n) break; if (!picks.includes(o)) picks.push(o); }
  const warn = !shoes.length ? 'Add shoes to complete outfits' : null;
  return { outfits: picks, missing: [], warn };
}
