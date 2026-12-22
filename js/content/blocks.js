/**
 * Препятствия. round — столкновение по кругу, вписанному в w×h. Без hp блок вечный.
 * size(rng) возвращает [ширина, высота] в пикселях, кратно 8.
 */
export const BLOCKS = {
  container: { size: r => [8 * r.int(7, 10), 24], flip: true, looks: 4 },
  building:  { size: r => [8 * r.int(4, 8), 8 * r.int(4, 7)] },
  jersey:    { size: r => [8 * r.int(5, 9), 8], flip: true, hp: 90 },
  tree:      { size: () => [24, 24], round: true, hp: 70 },
  tires:     { size: () => [16, 16], round: true, hp: 45 },
  rock:      { size: r => { const s = 8 * r.int(3, 5); return [s, s]; }, round: true },
};
