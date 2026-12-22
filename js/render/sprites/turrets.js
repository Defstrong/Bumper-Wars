import { TAU } from '../../sim/math.js';
import { PAL } from '../palette.js';
import { cached, frameOf, gridSprite, makeCanvas, rotated } from '../pixels.js';

// Башни смотрят вправо, ось вращения — столбец px, средняя строка.
const FRAMES = 64;
const MAP = {
  k: PAL.ink, g: '#6b6680', s: '#b4b1c4', w: '#e8e6f0', d: '#3b3552', r: PAL.red, o: PAL.orange, y: PAL.yellow, c: PAL.cyan, C: '#24767a', b: PAL.brown, G: PAL.green,
};

const GUNS = {
  mg: { px: 4, rows: [
    '.kkkkk........',
    'kdssdkkkkkkkk.',
    'kswgdkggsggsyk',
    'ksgggksssssssk',
    'kdgddkggsggsyk',
    'kdddkkkkkkkkk.',
    '.kkkkk........'] },
  shotgun: { px: 4, rows: [
    '.kkkkkk.......',
    'kdssddkkkkkkk.',
    'kswgbbksssssgk',
    'ksggbbkkkkkkkk',
    'kdgdbbksssssgk',
    'kdddddkkkkkkk.',
    '.kkkkkk.......'] },
  rocket: { px: 4, rows: [
    '.kkkkkkkkkkk..',
    'kdssddddddddk.',
    'kswgGGGGGGGkrk',
    'ksggGyGGGyGkwr',
    'kdgdGGGGGGGkrk',
    'kddddddddddsk.',
    '.kkkkkkkkkkk..'] },
  homing: { px: 4, rows: [
    'kkkkkkkkkkk...',
    'ksssssssskok..',
    'kwgdddddkkook.',
    'ksgdkkdddkkkk.',
    'kdgdddddkkook.',
    'ksssssssskok..',
    'kkkkkkkkkkk...'] },
  flame: { px: 4, rows: [
    'kkkkkk........',
    'kroorkkkkk....',
    'kroogkgggkkk..',
    'kkggsssssskyo.',
    'kroogkgggkkk..',
    'kroorkkkkk....',
    'kkkkkk........'] },
  mines: { px: 5, rows: [
    '.kkkkkkkk.',
    'kykykykykk',
    'kksssssgdk',
    'krsdddsgdk',
    'kksssssgdk',
    'kykykykykk',
    '.kkkkkkkk.'] },
  ricochet: { px: 4, rows: [
    '.kkkkk.........',
    'kdssdkkkCkkCk..',
    'kswCCkscCscCkk.',
    'ksCccCccccccccw',
    'kdgCCkgcCgcCkk.',
    'kdddkkkkCkkCk..',
    '.kkkkk.........'] },
  rail: { px: 4, rows: [
    '.kkkkkkkkkkkkkkkk.',
    'kdsssssssssssssssk',
    'kswgkCkCkCkCkCkkkk',
    'ksggccccccccccccck',
    'kdgdkCkCkCkCkCkkkk',
    'kdggggggggggggggdk',
    '.kkkkkkkkkkkkkkkk.'] },
};

const base = id => cached('gun:' + id, () => gridSprite(GUNS[id].rows, MAP));

export function turretFrame(id, angle) {
  const f = frameOf(angle, FRAMES);
  return cached(`gun:${id}:${f}`, () => rotated(base(id), GUNS[id].px, 3.5, (f / FRAMES) * TAU));
}

/** Значок оружия для ящиков и HUD — сама пушка без поворота */
export const gunIcon = base;

export function whiteIcon(id) {
  return cached('gunw:' + id, () => {
    const s = base(id), c = makeCanvas(s.width, s.height), g = c.getContext('2d');
    g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = PAL.ink; g.fillRect(0, 0, c.width, c.height);
    return c;
  });
}
export const GUN_GRIDS = GUNS;
