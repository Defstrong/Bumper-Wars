// Общие числа баланса. Характеристики машин и оружия — в cars.js и weapons.js.

export const CAR_R = 11;
export const BARREL_R = 5;
export const WALL = 8;

export const PHYS = {
  accel: 290, reverse: 170, brake: 420, nitroAccel: 330, drag: 1.7, turn: 3.3,
  grip: 9, gripNitro: 5, gripHandbrake: 1.6, handbrakeTurn: 1.35,
};

export const NITRO = {
  drain: 0.45,
  regen: 0.012,
  driftMin: 35,   // боковая скорость, с которой занос считается дрифтом
  driftGain: 0.9, // заряд в секунду при заносе 100 px/с
};

export const COLLISION = {
  restitution: 1.3,
  hurtSpeed: 130, wallDamage: 0.08,
  ramSpeed: 90, ramDamage: 0.18,
  creditTime: 6, // сколько секунд гибель без убийцы засчитывается последнему обидчику
};

// Подобрано автопрогоном ботов (tests/): медиана раунда 60–90 с
export const ZONE_PHASES = [
  { wait: 15, shrink: 14, to: 0.62, dps: 5 },
  { wait: 12, shrink: 12, to: 0.38, dps: 10 },
  { wait: 10, shrink: 10, to: 0.2, dps: 17 },
  { wait: 8, shrink: 10, to: 0.08, dps: 26 },
  { wait: 6, shrink: 12, to: 0, dps: 40 },
];
export const ZONE_FINAL_DPS = 50;

export const AIRDROP = { delay: 5, crushR: 16, crushDamage: 110, power: 1.6, ammo: 1.5 };

export const DRONE = { speed: 170, accel: 6, cooldown: 6, fall: 0.7, r: 30, dmg: 32 };

export const DEATH_BLAST = { r: 30, dmg: 18 };
export const BARREL = { hp: 15, fuse: 0.12, r: 46, dmg: 65 };

export const COUNTDOWN = 3;

// Поле растёт с числом машин, чтобы плотность боя не менялась
export const ARENA_SIZES = [
  { max: 4, w: 1024, h: 576 },
  { max: 8, w: 1280, h: 720 },
  { max: 12, w: 1600, h: 896 },
];
// Несколько игроков на одном экране: больше этого арена не помещается в кадр целиком
export const SHARED_ARENA_MAX = 8;

// fire/rest — длина очереди и паузы в секундах: без пауз боты стреляют точнее и плотнее любого человека
export const BOT_LOOT_TIME = 10; // в начале раунда боты собирают оружие и дерутся только вблизи
export const BOT_LEVELS = {
  easy:   { think: 0.55, aimErr: 0.34, arc: 0.25, lead: 0.3, drift: false, sight: 220, fire: 0.7, rest: 1.2 },
  normal: { think: 0.3,  aimErr: 0.2,  arc: 0.16, lead: 0.7, drift: true,  sight: 250, fire: 0.9, rest: 1.3 },
  hard:   { think: 0.16, aimErr: 0.08, arc: 0.12, lead: 1,   drift: true,  sight: 360, fire: 1.6, rest: 0.3 },
};
