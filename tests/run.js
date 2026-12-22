import { COUNTDOWN } from '../js/content/balance.js';
import { CARS } from '../js/content/cars.js';
import { MAPS, MAP_IDS } from '../js/content/maps/index.js';
import { WEAPONS } from '../js/content/weapons.js';
import { addBlock, solidAt } from '../js/sim/arena.js';
import { emptyCommand } from '../js/sim/car.js';
import { explode } from '../js/sim/combat.js';
import { giveWeapon } from '../js/sim/crates.js';
import { createWorld, stepWorld } from '../js/sim/world.js';
import { hasGlyph, textWidth } from '../js/render/font.js';
import { CAR_GRIDS } from '../js/render/sprites/cars.js';
import { GUN_GRIDS } from '../js/render/sprites/turrets.js';
import { allStrings } from '../js/ui/i18n/index.js';
import { DT, batch, botSlots } from './simulate.js';

const out = document.getElementById('out');
const log = (text, cls = '') => { const d = document.createElement('div'); d.className = cls; d.textContent = text; out.append(d); };
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: ожидали ${b}, получили ${a}`); };
const ok = (v, what) => { if (!v) throw new Error(what); };

/** Пустая карта с людьми вместо ботов: ничего не движется само */
function sandbox(n = 2, map = { id: 'empty', build() {} }, opts = {}) {
  const slots = botSlots(n).map((s, i) => ({ ...s, human: true, player: i, model: 'muscle' }));
  const w = createWorld({ map, slots, seed: 7, countdown: false, ...opts });
  w.crates = []; w.crateTimer = 1e9; w.airdrop = { landed: true };
  w.cars.forEach((c, i) => Object.assign(c, { x: 300 + i * 120, y: 300, a: 0, turret: 0 }));
  return w;
}
const step = (w, n, cmds = {}) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepWorld(w, cmds, DT)); return ev; };

const TESTS = {
  'взрыв за стеной не наносит урон'() {
    const w = sandbox();
    addBlock(w, 'container', 326, 280, 24, 40);
    const [c] = w.cars, hp = c.hp;
    explode(w, 356, 300, 60, 50, 1);
    eq(c.hp, hp, 'HP');
  },
  'взрыв без стены наносит урон'() {
    const w = sandbox(), [c] = w.cars, hp = c.hp;
    explode(w, 340, 300, 60, 50, 1);
    ok(c.hp < hp, 'урона нет'); ok(c.vx < 0, 'нет отбрасывания');
  },
  'разрушенный блок пропускает машину, вечный — нет'() {
    const w = sandbox(1 + 1);
    const soft = addBlock(w, 'tires', 340, 292, 16, 16), hard = addBlock(w, 'container', 340, 400, 24, 40);
    explode(w, 335, 300, 30, 200, 1); explode(w, 335, 420, 30, 9999, 1);
    ok(!solidAt(w, soft.x + 8, soft.y + 8), 'шины остались'); ok(solidAt(w, hard.x + 8, hard.y + 8), 'контейнер исчез');
  },
  'упавший в воду засчитывается толкнувшему'() {
    const w = sandbox(3, { id: 'sea', build() {}, isVoid: (_w, x) => x > 460 });
    const [a, b, c] = w.cars; // b у края, a его таранит
    Object.assign(a, { x: 400, y: 300, vx: 300 }); Object.assign(b, { x: 430, y: 300 }); Object.assign(c, { x: 100, y: 100 });
    step(w, 60);
    ok(!b.alive, 'не упал'); eq(a.kills, 1, 'очки'); 
  },
  'гибель победителя после конца раунда невозможна'() {
    const w = sandbox();
    explode(w, w.cars[1].x, w.cars[1].y, 20, 9999, 0); step(w, 1);
    eq(w.phase, 'over', 'фаза'); eq(w.winner, 0, 'победитель');
    explode(w, w.cars[0].x, w.cars[0].y, 20, 9999, 1);
    ok(w.cars[0].alive, 'победитель погиб');
  },
  'одновременная гибель: побеждает нанёсший больше урона'() {
    const w = sandbox();
    w.cars[1].damageDealt = 50;
    w.cars[1].x = 330;
    explode(w, 315, 300, 60, 99999, -1); step(w, 0); w.tick++; 
    for (const c of w.cars) c.diedTick = w.tick + 1;
    step(w, 1); eq(w.winner, 1, 'победитель');
  },
  'дрифт заряжает нитро, езда прямо почти нет'() {
    const run = brake => {
      const w = sandbox(2), c = w.cars[0]; c.nitro = 0; Object.assign(w.cars[1], { x: 900, y: 100 });
      step(w, 50, { 0: { ...emptyCommand(), throttle: 1 } });
      step(w, 60, { 0: { ...emptyCommand(), throttle: 1, steer: brake ? 1 : 0, brake } });
      return c.nitro;
    };
    ok(run(true) > 0.25, `дрифт дал ${run(true).toFixed(2)}`); ok(run(false) < 0.05, 'прямо дало слишком много');
  },
  'на льду заносит сильнее, багги держится лучше'() {
    const slide = (grip, model) => {
      const w = sandbox(2, { id: 'x', grip, build() {} }), c = w.cars[0]; c.model = model; Object.assign(w.cars[1], { x: 900, y: 100 });
      c.vx = 200; c.a = Math.PI / 2; step(w, 20); return Math.abs(c.vx);
    };
    ok(slide(0.2, 'muscle') > slide(1, 'muscle') * 3, 'лёд не скользит'); ok(slide(0.2, 'buggy') < slide(0.2, 'muscle') * 0.6, 'багги скользит как все');
  },
  'аирдроп падает и даёт усиленное оружие'() {
    const w = sandbox(); w.airdrop = null; w.zone.shrinking = true;
    const ev = step(w, 60 * 6).map(e => e.type);
    ok(ev.includes('dropCalled') && ev.includes('dropLanded'), 'событий нет');
    const cr = w.crates[0]; ok(cr.power > 1, 'не усилено');
    Object.assign(w.cars[0], { x: cr.x, y: cr.y, vx: 0, vy: 0 }); step(w, 1);
    eq(w.cars[0].weapon, cr.weapon, 'оружие'); ok(w.cars[0].power > 1, 'сила не передалась');
  },
  'дрон появляется после смерти, бомба ранит, победить нельзя'() {
    const w = sandbox(3);
    explode(w, w.cars[0].x, w.cars[0].y, 10, 9999, 1); step(w, 1);
    // урон до шага: дрон выдаётся в тик гибели
    if (!w.drones.length) { w.cars[0].alive = true; w.cars[0].hp = 1; w.cars[0].burn = 5; step(w, 60); }
    eq(w.drones.length, 1, 'дронов');
    const d = w.drones[0], t = w.cars[1]; d.cd = 0; d.x = t.x; d.y = t.y; const hp = t.hp;
    step(w, 60, { 0: { ...emptyCommand(), fire: true } });
    ok(t.hp < hp, 'бомба не ранила'); ok(!w.cars[0].alive, 'дрон жив как машина');
  },
  'каждое оружие наносит урон'() {
    for (const id of Object.keys(WEAPONS)) {
      const w = sandbox(), [a, b] = w.cars; b.x = 350; giveWeapon(a, id); if (id === 'mines') { a.a = Math.PI; b.x = 318; }
      const hp = b.hp; step(w, 120, { 0: { ...emptyCommand(), fire: true, aim: 0 } });
      ok(b.hp < hp || !b.alive, `${id} без урона`);
    }
  },
  'грузовик сбивает машину на полосе'() {
    const w = sandbox(3, MAPS.highway); w.blocks = []; w.barrels = [];
    const l = w.mapState.lanes[0]; l.t = 0; Object.assign(w.cars[0], { x: 400, y: l.y + l.h / 2 });
    const hp = w.cars[0].hp; step(w, 240); ok(w.cars[0].hp < hp - 50, 'не сбил');
  },
  'стоящая машина проваливается под лёд'() {
    const w = sandbox(3, MAPS.ice); w.blocks = []; w.barrels = []; w.mapState.solid.fill(0); Object.assign(w.cars[0], { x: 400, y: 300 });
    step(w, 60 * 12); ok(!w.cars[0].alive, 'лёд держит вечно');
  },
  'отсчёт держит машины на месте'() {
    const w = createWorld({ map: MAPS.port, slots: botSlots(4), seed: 3 }), x = w.cars.map(c => c.x);
    step(w, Math.floor((COUNTDOWN - 0.1) * 60)); ok(w.cars.every((c, i) => c.x === x[i]), 'поехали раньше'); step(w, 30); eq(w.phase, 'play', 'фаза');
  },
  'точки появления безопасны на всех картах'() {
    for (const id of MAP_IDS) for (let n = 2; n <= 12; n += 5) for (let seed = 1; seed < 15; seed++) {
      const w = createWorld({ map: MAPS[id], slots: botSlots(n), seed });
      for (const s of w.spawns) ok(!solidAt(w, s.x, s.y) && !(w.map.isVoid && w.map.isVoid(w, s.x, s.y)), `${id} #${seed}, ${n} машин`);
    }
  },
  'одинаковый seed — одинаковый мир после 3000 шагов'() {
    const run = () => {
      const w = createWorld({ map: MAPS.ice, slots: botSlots(8), seed: 42, countdown: false });
      step(w, 3000);
      return JSON.stringify([w.cars, w.blocks, w.crates, w.projectiles, w.zone]);
    };
    eq(run(), run(), 'состояние');
  },
  'переводы: ключи совпадают, все символы есть в шрифте, строки влезают'() {
    const [a, b] = allStrings(), bad = [];
    for (const k of new Set([...Object.keys(a.d), ...Object.keys(b.d)])) if (!(k in a.d) || !(k in b.d)) bad.push(`нет перевода ${k}`);
    // ширина в пикселях, доступная подписям по префиксу ключа
    const LIMIT = { car_: 100, perk_: 106, w_: 70, k1_: 108, k2_: 108, kp_: 100, st_: 50, h_: 100, tip_: 470, dev_: 82, phone_: 104, pad_: 470, ts_: 320, map_: 150, join_hint: 104 };
    for (const { lang, d } of [a, b]) for (const [k, v] of Object.entries(d)) {
      for (const ch of v.replace(/\{\w+\}|\|/g, '')) if (!hasGlyph(ch)) bad.push(`${lang}.${k}: нет символа «${ch}»`);
      const lim = Object.entries(LIMIT).find(([p]) => k.startsWith(p));
      if (lim && textWidth(v) > lim[1]) bad.push(`${lang}.${k}: ${textWidth(v)} > ${lim[1]}`);
      if (k.startsWith('rule_')) for (const l of v.split('|')) if (textWidth(l) > 160) bad.push(`${lang}.${k}: строка «${l}»`);
    }
    ok(!bad.length, bad.join('; '));
  },
  'сетки спрайтов ровные'() {
    for (const [id, rows] of Object.entries(CAR_GRIDS)) ok(rows.length === 8 && rows.every(r => r.length === 28), id);
    for (const [id, g] of Object.entries(GUN_GRIDS)) ok(g.rows.length === 7 && g.rows.every(r => r.length === g.rows[0].length), id);
  },
  'у каждой машины есть полный набор характеристик'() {
    for (const [id, m] of Object.entries(CARS)) for (const k of ['hp', 'speed', 'turn', 'mass', 'ram', 'driftGain', 'ammo', 'slip']) ok(Number.isFinite(m[k]), `${id}.${k}`);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(TESTS)) {
  try { fn(); log(`✓ ${name}`, 'ok'); } catch (e) { failed++; log(`✗ ${name}: ${e.message}`, 'bad'); }
}
log(failed ? `Упало: ${failed}` : 'Точечные тесты прошли', failed ? 'bad' : 'ok');

const rounds = +new URLSearchParams(location.search).get('rounds') || 50;
const wins = {};
for (const map of rounds > 1 ? MAP_IDS : []) {
  await new Promise(r => setTimeout(r));
  try {
    const b = batch({ map, rounds });
    for (const k in b.wins) wins[k] = (wins[k] || 0) + b.wins[k];
    log(`${map}: раунд ${b.p10}–${b.median}–${b.p90} с, ничьих ${b.draws}, причины ${JSON.stringify(b.causes)}, застревание до ${b.stuck} с`, b.over5 > rounds * 0.02 ? 'bad' : 'ok');
  } catch (e) { failed++; log(`✗ ${e.message}`, 'bad'); }
}
const total = Object.values(wins).reduce((a, b) => a + b, 0);
if (total) log('Победы: ' + Object.entries(wins).map(([k, v]) => `${k} ${(v / total * 100).toFixed(0)}%`).join(', '));
document.title = failed ? `ПРОВАЛ ${failed}` : 'OK';
