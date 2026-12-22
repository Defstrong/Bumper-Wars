import highway from './highway.js';
import ice from './ice.js';
import industrial from './industrial.js';
import port from './port.js';

/**
 * Вид карты: ground(g, world, rnd) и walls(g, world) рисуются один раз,
 * under/over/objects(ctx, world, time) — каждый кадр под землёй, на земле и поверх неё,
 * sync(g, world, memo, rnd) — правки слоя земли по ходу раунда.
 */
export const THEMES = { industrial, port, ice, highway };
