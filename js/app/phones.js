import { createRemotePads } from '../net/remote-pads.js';

const RATE = 0.1;

/** Связывает телефоны-джойстики с лобби и матчем и показывает на каждом состояние его машины */
export function createPhones(app) {
  const { lobby } = app, sent = new Map();
  const inMatch = () => !!(app.screen && app.screen.status);
  let timer = 0;

  const remote = createRemotePads({
    onJoin: d => { sent.delete(d); lobby.join(d); },
    onLeave: d => { if (!inMatch()) lobby.leave(d); },
    onPick: (d, x, y) => { if (!lobby.has(d)) lobby.join(d); else if (!inMatch()) lobby.pick(d, x, y); },
    onPause: d => { if (inMatch() && slotOf(d) >= 0) app.input.touch.pauseHit = true; },
  });

  const indexOf = d => lobby.players.findIndex(p => p.device === d);
  const slotOf = d => { const i = indexOf(d); return i < 0 ? -1 : app.session.slots.findIndex(s => s.human && s.player === i); };

  function stateFor(d) {
    const i = indexOf(d), l = app.settings.lang;
    if (i < 0) return { s: 'full', l };
    const p = lobby.players[i], base = { l, n: `P${i + 1}`, m: p.model, c: p.color };
    if (!inMatch()) return { s: 'lobby', ...base };
    const slot = slotOf(d);
    if (slot < 0) return { s: 'wait', ...base };
    const w = app.session.world, c = w.cars[slot], drone = w.drones.find(o => o.owner === slot);
    return {
      s: app.screen.status(), ...base, hp: Math.ceil((c.hp / c.maxHp) * 50) * 2, ni: Math.round(c.nitro * 20) * 5, w: c.weapon,
      am: c.ammo === Infinity ? -1 : c.ammo, k: c.kills, a: c.alive ? 1 : 0, d: drone ? (drone.cd > 0 ? 1 : 2) : 0,
    };
  }

  remote.tick = dt => {
    if ((timer += dt) < RATE) return;
    timer = 0;
    for (const d of remote.devices()) {
      const s = stateFor(d), text = JSON.stringify(s);
      if (sent.get(d) !== text) { sent.set(d, text); remote.send(d, s); }
    }
  };
  return remote;
}
