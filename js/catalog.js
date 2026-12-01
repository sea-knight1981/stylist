// Garment types, occasions and moods. Formality: 1 = very casual, 5 = formal.

export const CATEGORIES = [
  { id: 'top', label: 'Tops' },
  { id: 'bottom', label: 'Trousers' },
  { id: 'outer', label: 'Jackets' },
  { id: 'shoes', label: 'Shoes' },
];

// sleeve: 'long' | 'short'; length: 'full' | 'knee'; shape keys drive the replica drawings
export const TYPES = {
  // tops
  dress_shirt: { cat: 'top', label: 'Dress shirt', formality: 4, sleeve: 'long', collar: 'shirt' },
  casual_shirt: { cat: 'top', label: 'Casual shirt', formality: 3, sleeve: 'long', collar: 'shirt' },
  short_sleeve_shirt: { cat: 'top', label: 'Short-sleeve shirt', formality: 2, sleeve: 'short', collar: 'shirt' },
  polo: { cat: 'top', label: 'Polo', formality: 2, sleeve: 'short', collar: 'polo' },
  tshirt: { cat: 'top', label: 'T-shirt', formality: 1, sleeve: 'short', collar: 'crew' },
  knit: { cat: 'top', label: 'Knit / sweater', formality: 3, sleeve: 'long', collar: 'crew', warm: true },
  gym_top: { cat: 'top', label: 'Gym top', formality: 0, sleeve: 'short', collar: 'crew', sport: true },
  // bottoms
  suit_trousers: { cat: 'bottom', label: 'Suit trousers', formality: 5, length: 'full', fit: 'tailored' },
  trousers: { cat: 'bottom', label: 'Trousers', formality: 4, length: 'full', fit: 'tailored' },
  chinos: { cat: 'bottom', label: 'Chinos', formality: 3, length: 'full', fit: 'regular' },
  jeans: { cat: 'bottom', label: 'Jeans', formality: 2, length: 'full', fit: 'regular' },
  shorts: { cat: 'bottom', label: 'Shorts', formality: 1, length: 'knee', fit: 'regular' },
  gym_shorts: { cat: 'bottom', label: 'Gym shorts / joggers', formality: 0, length: 'knee', fit: 'regular', sport: true },
  // outerwear
  suit_jacket: { cat: 'outer', label: 'Suit jacket', formality: 5, style: 'tailored' },
  blazer: { cat: 'outer', label: 'Blazer', formality: 4, style: 'tailored' },
  overshirt: { cat: 'outer', label: 'Overshirt', formality: 2, style: 'casual' },
  casual_jacket: { cat: 'outer', label: 'Casual jacket', formality: 2, style: 'casual', warm: true },
  // shoes
  oxford_shoe: { cat: 'shoes', label: 'Oxford / derby', formality: 5, shoe: 'dress' },
  loafer: { cat: 'shoes', label: 'Loafer', formality: 4, shoe: 'loafer' },
  boot: { cat: 'shoes', label: 'Boot', formality: 3, shoe: 'boot', warm: true },
  sneaker: { cat: 'shoes', label: 'Sneaker', formality: 2, shoe: 'sneaker' },
  sport_shoe: { cat: 'shoes', label: 'Sport shoe', formality: 0, shoe: 'sneaker', sport: true },
  sandal: { cat: 'shoes', label: 'Sandal', formality: 1, shoe: 'sandal' },
};

export const PATTERNS = [
  { id: 'solid', label: 'Solid' },
  { id: 'stripe', label: 'Stripe' },
  { id: 'check', label: 'Check' },
  { id: 'print', label: 'Print' },
];

// fmin/fmax = acceptable formality band; outer: 'no' | 'optional' | 'preferred' | 'required'
export const OCCASIONS = [
  { id: 'office', label: 'Office', fmin: 3, fmax: 4, target: 3.5, outer: 'optional' },
  { id: 'client', label: 'Client meeting', fmin: 4, fmax: 5, target: 4.3, outer: 'preferred' },
  { id: 'smart', label: 'Smart casual', fmin: 2, fmax: 4, target: 3, outer: 'optional' },
  { id: 'weekend', label: 'Weekend', fmin: 1, fmax: 3, target: 1.8, outer: 'optional' },
  { id: 'dinner', label: 'Dinner out', fmin: 3, fmax: 4, target: 3.3, outer: 'optional' },
  { id: 'formal', label: 'Formal / wedding', fmin: 4, fmax: 5, target: 5, outer: 'required' },
  { id: 'travel', label: 'Travel', fmin: 1, fmax: 3, target: 2.2, outer: 'optional' },
  { id: 'gym', label: 'Gym', fmin: 0, fmax: 1, target: 0, outer: 'no', sport: true },
];

export const MOODS = [
  { id: 'any', label: 'Any' },
  { id: 'confident', label: 'Confident' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'bold', label: 'Bold' },
  { id: 'understated', label: 'Understated' },
];

export const WEATHER = [
  { id: 'auto', label: 'Auto' },
  { id: 'hot', label: 'Hot' },
  { id: 'warm', label: 'Warm' },
  { id: 'mild', label: 'Mild' },
  { id: 'cool', label: 'Cool' },
];

export const BUILDS = [
  { id: 'slim', label: 'Slim', w: 0.88 },
  { id: 'regular', label: 'Regular', w: 1.0 },
  { id: 'athletic', label: 'Athletic', w: 1.06, shoulder: 1.1 },
  { id: 'broad', label: 'Broad', w: 1.16 },
];

export const SKIN = ['#c9c6c0', '#e6c3a0', '#c69a74', '#8d5d3f', '#5a3a28'];

export function typesFor(cat) {
  return Object.entries(TYPES).filter(([, t]) => t.cat === cat).map(([id, t]) => ({ id, ...t }));
}
