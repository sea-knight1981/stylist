// Optional sample wardrobe for trying the app. Each item can be deleted.
const I = (name, type, hexes, pattern = 'solid') => ({
  name, type, pattern, fav: false,
  colors: hexes.map((hex, i) => ({ hex, weight: i === 0 ? 0.7 : 0.3 / (hexes.length - 1) })),
});

export const SAMPLE_ITEMS = [
  I('White oxford shirt', 'casual_shirt', ['#f4f4f2']),
  I('Light blue dress shirt', 'dress_shirt', ['#a9c4e8']),
  I('Blue Bengal stripe', 'dress_shirt', ['#5b86c9', '#f7f7f7'], 'stripe'),
  I('Burgundy check shirt', 'casual_shirt', ['#7e2a2e', '#1d2540'], 'check'),
  I('Navy polo', 'polo', ['#1f2a4a']),
  I('White T-shirt', 'tshirt', ['#fafafa']),
  I('Grey merino knit', 'knit', ['#7a7a7a']),
  I('Navy trousers', 'trousers', ['#1d2540']),
  I('Charcoal suit trousers', 'suit_trousers', ['#3a3a3c']),
  I('Khaki chinos', 'chinos', ['#c2a878']),
  I('Olive chinos', 'chinos', ['#5c6236']),
  I('Indigo jeans', 'jeans', ['#34507a']),
  I('Navy shorts', 'shorts', ['#22304f']),
  I('Navy blazer', 'blazer', ['#1c2742']),
  I('Charcoal suit jacket', 'suit_jacket', ['#3a3a3c']),
  I('Tan overshirt', 'overshirt', ['#8b6f47']),
  I('Brown suede loafers', 'loafer', ['#5a3a22']),
  I('Black oxfords', 'oxford_shoe', ['#151515']),
  I('White leather sneakers', 'sneaker', ['#f5f5f5', '#c9c9c9']),
];
