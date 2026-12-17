const PHOTOS = Array.from({ length: 55 }, (_, i) =>
  `../images/gallery-thumbs/photo-${String(i + 1).padStart(2, '0')}.jpg`
);

const PHOTOS_FULL = Array.from({ length: 55 }, (_, i) =>
  `../images/gallery/photo-${String(i + 1).padStart(2, '0')}.jpg`
);

const MODELS = Array.from({ length: 59 }, (_, i) =>
  `../images/models/model-${String(i + 1).padStart(2, '0')}.jpg`
);

const FLAVORS = [
  { id: 'vanille', colors: ['#f7e8c8', '#efd9a7'] },
  { id: 'chocolat', colors: ['#6b4429', '#4a2d18'] },
  { id: 'fraise', colors: ['#f2a0b5', '#e56a86'] },
  { id: 'caramel', colors: ['#e0a45c', '#c07f2e'] },
  { id: 'kinder-bueno', colors: ['#a9703c', '#7c4c22'] },
  { id: 'pistache', colors: ['#bcd49a', '#96b56e'] },
  { id: 'autre', colors: ['#cfcfcf', '#a8a8a8'] }
];

const OCCASIONS = ['anniversaire', 'mariage', 'fiancailles', 'bapteme', 'autre'];
