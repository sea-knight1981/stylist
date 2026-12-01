// Colour helpers: hex/rgb/hsl conversion, naming, neutral detection.

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

export const hsl = hex => rgbToHsl(hexToRgb(hex));

// Neutrals pair with anything: greys, black, white, navy, beige/khaki, brown, olive (muted), denim.
export function isNeutral(hex) {
  const { h, s, l } = hsl(hex);
  if (s < 0.18 || l < 0.14 || l > 0.9) return true;            // grey, black, white
  if (h >= 200 && h <= 235 && l < 0.38) return true;             // navy / dark denim
  if (h >= 20 && h <= 50 && s < 0.55) return true;               // beige, khaki, tan, brown
  if (h >= 50 && h <= 90 && s < 0.35 && l < 0.45) return true;  // olive
  if (h >= 195 && h <= 225 && s < 0.45 && l < 0.6) return true;  // mid denim / slate
  return false;
}

export function hueDist(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export function colorName(hex) {
  const { h, s, l } = hsl(hex);
  if (l < 0.12) return 'Black';
  if (l > 0.92) return 'White';
  if (s < 0.12) return l < 0.35 ? 'Charcoal' : l < 0.65 ? 'Grey' : 'Light grey';
  if (h >= 200 && h <= 240 && l < 0.3) return 'Navy';
  if (h >= 20 && h <= 50 && s < 0.55) return l < 0.35 ? 'Brown' : l < 0.65 ? 'Tan' : 'Beige';
  if (h >= 50 && h <= 90 && s < 0.35 && l < 0.45) return 'Olive';
  const names = [[15, 'Red'], [40, 'Orange'], [65, 'Yellow'], [160, 'Green'], [195, 'Teal'], [250, 'Blue'], [290, 'Purple'], [335, 'Pink'], [360, 'Red']];
  const base = names.find(([max]) => h < max)[1];
  return (l > 0.72 ? 'Light ' : l < 0.3 ? 'Dark ' : '') + base.toLowerCase().replace(/^./, c => c.toUpperCase());
}

export function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  const f = v => amt < 0 ? v * (1 + amt) : v + (255 - v) * amt;
  return rgbToHex([f(r), f(g), f(b)]);
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
