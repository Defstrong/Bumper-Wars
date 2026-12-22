/**
 * Оружие целиком описано данными. fire выбирает поведение в sim/weapons.js:
 * bullet, rocket, flame, mine, rail. Новое оружие с тем же поведением — новая запись здесь.
 * range, projSpeed и prefer нужны ботам: дальность стрельбы, упреждение, желаемая дистанция.
 */
export const WEAPONS = {
  mg: {
    fire: 'bullet', cd: 0.12, ammo: Infinity, dmg: 3, count: 1, spread: 0.05, speed: [430, 430], life: 0.8,
    look: 'tracer', range: 330, projSpeed: 430, prefer: 150,
  },
  shotgun: {
    fire: 'bullet', cd: 0.75, ammo: 8, dmg: 8, count: 6, spread: 0.28, speed: [330, 430], life: 0.32, recoil: 35,
    look: 'pellet', range: 130, projSpeed: 380, prefer: 55,
  },
  rocket: {
    fire: 'rocket', cd: 0.9, ammo: 5, dmg: 44, blast: 34, maxSpeed: 300, life: 2.6,
    range: 380, projSpeed: 260, prefer: 190,
  },
  homing: {
    fire: 'rocket', cd: 0.4, ammo: 3, dmg: 32, blast: 34, maxSpeed: 230, life: 2.6, homing: 3.4,
    range: 400, projSpeed: 230, prefer: 210,
  },
  flame: {
    fire: 'flame', cd: 0.045, ammo: 90, dmg: 1.7, spread: 0.2, speed: [175, 215], life: 0.38, burn: 2,
    range: 60, projSpeed: 170, prefer: 40,
  },
  mines: {
    fire: 'mine', cd: 0.5, ammo: 4, dmg: 65, blast: 40, arm: 0.7, life: 45,
    range: 0, projSpeed: 1, prefer: 0,
  },
  ricochet: {
    fire: 'bullet', cd: 0.35, ammo: 12, dmg: 17, count: 1, spread: 0, speed: [330, 330], life: 2.4, bounces: 3,
    look: 'plasma', range: 330, projSpeed: 330, prefer: 160,
  },
  rail: {
    fire: 'rail', cd: 1.0, ammo: 3, dmg: 75, charge: 0.7, recoil: 60, knock: 120,
    range: 600, projSpeed: 1e9, prefer: 260,
  },
};
export const LOOT_WEAPONS = Object.keys(WEAPONS).filter(id => id !== 'mg');
// Что может упасть с аирдропом
export const DROP_WEAPONS = ['shotgun', 'rocket', 'homing', 'ricochet', 'rail'];
