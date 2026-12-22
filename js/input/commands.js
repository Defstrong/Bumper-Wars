import { segmentBlocked } from '../sim/arena.js';
import { emptyCommand } from '../sim/car.js';
import { angDiff, clamp, dist2 } from '../sim/math.js';

// Устройство игрока → Command. Имена устройств: kb1 (WASD+мышь), kb2 (стрелки), padN.

const manualAim = {}; // kb2 крутил пушку сам: автоприцел ждёт, пока не пройдёт пауза

/** @param {{x:number,y:number}} cursor положение мыши в координатах мира */
export function readCommand(input, device, world, car, cursor) {
  const cmd = emptyCommand();
  if (device === 'kb1') readMouseKeys(input.keys, car, cursor, cmd);
  else if (device === 'kb2') readArrows(input.keys, world, car, cmd);
  else {
    const pad = input.pad(+device.slice(3));
    if (pad) readPad(pad, car, cmd);
  }
  return cmd;
}

const axis = (keys, plus, minus) => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);

function readMouseKeys(k, car, cursor, cmd) {
  cmd.mx = axis(k, 'KeyD', 'KeyA'); cmd.my = axis(k, 'KeyS', 'KeyW');
  cmd.throttle = -cmd.my; cmd.steer = cmd.mx;
  cmd.fire = !!cursor.down;
  cmd.nitro = k.has('ShiftLeft');
  cmd.brake = k.has('Space');
  cmd.aim = Math.atan2(cursor.y - car.y, cursor.x - car.x);
}

function readArrows(k, world, car, cmd) {
  cmd.mx = axis(k, 'ArrowRight', 'ArrowLeft'); cmd.my = axis(k, 'ArrowDown', 'ArrowUp');
  cmd.throttle = -cmd.my; cmd.steer = cmd.mx;
  cmd.turn = axis(k, 'Period', 'Comma');
  cmd.fire = k.has('Slash');
  cmd.nitro = k.has('ShiftRight');
  cmd.brake = k.has('ControlRight') || k.has('KeyM');
  if (cmd.turn) manualAim[car.id] = world.time + 1.5;
  if (!cmd.turn && !(manualAim[car.id] > world.time && manualAim[car.id] < world.time + 2)) cmd.aim = autoAim(world, car);
}

function autoAim(world, c) {
  let best = c.a, bd = 260 * 260;
  for (const o of world.cars) {
    if (o === c || !o.alive) continue;
    const d = dist2(c.x, c.y, o.x, o.y), a = Math.atan2(o.y - c.y, o.x - c.x);
    if (d < bd && Math.abs(angDiff(a, c.a)) < 1.3 && !segmentBlocked(world, c.x, c.y, o.x, o.y)) { bd = d; best = a; }
  }
  return best;
}

function readPad(pad, car, cmd) {
  const dz = v => (Math.abs(v || 0) < 0.2 ? 0 : v);
  const [lx, ly, rx, ry] = [0, 1, 2, 3].map(i => dz(pad.axes[i]));
  const val = i => (pad.buttons[i] ? pad.buttons[i].value || (pad.buttons[i].pressed ? 1 : 0) : 0);
  cmd.mx = lx; cmd.my = ly;
  // Левый стик задаёт желаемое направление, машина сама доворачивает к нему
  const lm = Math.hypot(lx, ly);
  if (lm > 0.25) {
    const want = Math.atan2(ly, lx), diff = angDiff(want, car.a), braking = val(1) > 0.5;
    if (Math.abs(diff) > 2.4 && !braking) {
      cmd.throttle = -Math.min(1, lm);
      cmd.steer = clamp(-angDiff(want, car.a + Math.PI) * 3, -1, 1);
    } else {
      cmd.throttle = Math.min(1, lm) * (Math.abs(diff) > 1.2 && !braking ? 0.6 : 1);
      cmd.steer = clamp(diff * 3, -1, 1);
    }
  }
  if (val(6) > 0.2) cmd.throttle = -val(6);
  // Пушка только на правом стике: отпустил — стоит, где была
  if (Math.hypot(rx, ry) > 0.35) cmd.aim = Math.atan2(ry, rx);
  cmd.fire = val(7) > 0.3 || val(5) > 0.5;
  cmd.nitro = val(0) > 0.5 || val(4) > 0.5;
  cmd.brake = val(1) > 0.5;
}
