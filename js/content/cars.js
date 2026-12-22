/**
 * slip — доля потери сцепления, которую машина чувствует на льду и масле (0 — не скользит).
 * @typedef {{hp:number,speed:number,turn:number,mass:number,ram:number,driftGain:number,ammo:number,slip:number}} CarModel
 * @type {Record<string, CarModel>}
 */
export const CARS = {
  muscle: { hp: 390, speed: 1.0,  turn: 0.95, mass: 1.2,  ram: 1.5, driftGain: 1,   ammo: 1,    slip: 1 },
  sport:  { hp: 375, speed: 1.18, turn: 1.05, mass: 0.85, ram: 1,   driftGain: 1.6, ammo: 1,    slip: 1 },
  truck:  { hp: 400, speed: 0.88, turn: 0.85, mass: 1.5,  ram: 1,   driftGain: 1,   ammo: 1.25, slip: 0.9 },
  buggy:  { hp: 360, speed: 1.0,  turn: 1.2,  mass: 0.8,  ram: 1,   driftGain: 1,   ammo: 1,    slip: 0.3 },
};
export const CAR_IDS = Object.keys(CARS);

export const MAX_CARS = 12;
