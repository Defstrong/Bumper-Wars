import { createMusic } from './music.js';
import { createSynth } from './synth.js';

const UI = {
  move: s => s.tone({ f0: 420, dur: 0.05, vol: 0.06 }),
  ok: s => { s.tone({ f0: 520, dur: 0.07, vol: 0.08 }); s.tone({ f0: 780, dur: 0.12, vol: 0.08, at: s.ctx.currentTime + 0.06 }); },
  back: s => s.tone({ f0: 400, f1: 220, dur: 0.12, vol: 0.07 }),
  join: s => [440, 554, 659].forEach((f, i) => s.tone({ f0: f, dur: 0.12, vol: 0.08, at: s.ctx.currentTime + i * 0.06 })),
};

const SHOT = {
  mg: (s, v, pan) => { s.hiss({ f0: 3200, f1: 700, dur: 0.06, vol: 0.16 * v, pan }); s.tone({ f0: 220, f1: 90, dur: 0.05, vol: 0.07 * v, pan }); },
  shotgun: (s, v, pan) => { s.hiss({ f0: 2600, f1: 200, dur: 0.26, vol: 0.5 * v, pan }); s.tone({ type: 'sine', f0: 160, f1: 45, dur: 0.2, vol: 0.4 * v, pan }); },
  rocket: (s, v, pan) => s.hiss({ type: 'bandpass', f0: 400, f1: 1800, dur: 0.4, vol: 0.4 * v, pan }),
  homing: (s, v, pan) => { s.hiss({ type: 'bandpass', f0: 700, f1: 2400, dur: 0.3, vol: 0.3 * v, pan }); s.tone({ f0: 900, f1: 1300, dur: 0.12, vol: 0.05 * v, pan }); },
  flame: (s, v, pan) => s.hiss({ type: 'bandpass', f0: 500, f1: 300, dur: 0.12, vol: 0.14 * v, pan }),
  mines: (s, v, pan) => { s.tone({ f0: 300, f1: 180, dur: 0.08, vol: 0.12 * v, pan }); s.tone({ f0: 900, dur: 0.05, vol: 0.06 * v, pan, at: s.ctx.currentTime + 0.12 }); },
  ricochet: (s, v, pan) => s.tone({ type: 'triangle', f0: 1200, f1: 300, dur: 0.16, vol: 0.2 * v, pan }),
  rail: (s, v, pan) => { s.tone({ type: 'sawtooth', f0: 2400, f1: 90, dur: 0.4, vol: 0.25 * v, pan }); s.hiss({ f0: 6000, f1: 300, dur: 0.3, vol: 0.35 * v, pan }); },
};

const EVENTS = {
  fire: (s, e, v, pan) => SHOT[e.weapon](s, v, pan),
  charge: (s, e, v, pan) => s.tone({ type: 'sawtooth', f0: 200, f1: 1600, dur: 0.7, vol: 0.08 * v, pan, attack: 0.3 }),
  explosion: (s, e, v, pan) => { const k = Math.min(1.3, e.r / 36); s.hiss({ f0: 1600, f1: 60, dur: 0.7 * k, vol: 0.75 * v, pan }); s.tone({ type: 'sine', f0: 110, f1: 28, dur: 0.5 * k, vol: 0.6 * v, pan }); },
  hit: (s, e, v, pan) => s.hiss({ type: 'bandpass', f0: 1800, q: 3, dur: 0.04, vol: Math.min(0.35, 0.1 + e.dmg / 90) * v, pan }),
  shield: (s, e, v, pan) => s.tone({ type: 'triangle', f0: 1500, f1: 1100, dur: 0.06, vol: 0.08 * v, pan }),
  crash: (s, e, v, pan) => { const k = Math.min(1, e.force / 260); s.hiss({ f0: 1400, f1: 200, dur: 0.16, vol: 0.45 * k * v, pan }); s.tone({ f0: 140, f1: 60, dur: 0.1, vol: 0.18 * k * v, pan }); },
  pickup: (s, e, v, pan) => [660, 880, e.power > 1 ? 1320 : 990].forEach((f, i) => s.tone({ f0: f, dur: 0.09, vol: 0.09 * v, pan, at: s.ctx.currentTime + i * 0.05 })),
  blockBroken: (s, e, v, pan) => s.hiss({ type: 'bandpass', f0: 900, f1: 250, dur: 0.3, vol: 0.45 * v, pan }),
  splash: (s, e, v, pan) => splash(s, v, pan),
  iceCrack: (s, e, v, pan) => s.hiss({ type: 'highpass', f0: 3500, f1: 1500, dur: 0.08, vol: 0.22 * v, pan }),
  iceBreak: (s, e, v, pan) => { s.hiss({ type: 'highpass', f0: 2500, f1: 800, dur: 0.2, vol: 0.4 * v, pan }); splash(s, v * 0.7, pan); },
  kill: (s, e, v, pan) => { if (e.cause === 'water') splash(s, v, pan); },
  bombDrop: (s, e, v, pan) => s.tone({ type: 'sine', f0: 1400, f1: 400, dur: 0.6, vol: 0.12 * v, pan }),
};
// Слышно всегда, где бы ни случилось
const GLOBAL = {
  zoneShrink: s => [220, 165].forEach((f, i) => s.tone({ type: 'sawtooth', f0: f, dur: 0.45, vol: 0.13, at: s.ctx.currentTime + i * 0.4, attack: 0.04 })),
  dropCalled: s => [880, 660, 880].forEach((f, i) => s.tone({ f0: f, dur: 0.12, vol: 0.08, at: s.ctx.currentTime + i * 0.14 })),
  dropLanded: s => s.tone({ type: 'sine', f0: 90, f1: 35, dur: 0.4, vol: 0.5 }),
  truckWarn: s => [0, 0.28].forEach(d => { for (const f of [233, 294]) s.tone({ type: 'sawtooth', f0: f, dur: 0.22, vol: 0.09, at: s.ctx.currentTime + d }); }),
  count: s => s.tone({ f0: 440, dur: 0.14, vol: 0.13 }),
  go: s => s.tone({ f0: 880, dur: 0.4, vol: 0.15 }),
  roundOver: s => [523, 659, 784, 1047].forEach((f, i) => s.tone({ type: 'triangle', f0: f, dur: 0.3, vol: 0.2, at: s.ctx.currentTime + i * 0.11 })),
};
const splash = (s, v, pan) => s.hiss({ type: 'bandpass', f0: 1200, f1: 300, dur: 0.5, vol: 0.5 * v, pan, attack: 0.02 });

const AMBIENT = { industrial: [0.05, 140], port: [0.09, 420], ice: [0.08, 750], highway: [0.05, 260] };
const PER_FRAME = 6; // дробовик и цепочка бочек не должны запускать десятки голосов разом

export function createAudio(settings) {
  let s = null, music = null, engines = new Map(), wind = null, squeal = null, wanted = 'menu';

  const applyVolume = () => {
    if (!s) return;
    s.sfx.gain.setTargetAtTime((settings.sfx / 10) ** 1.5, s.ctx.currentTime, 0.02);
    s.music.gain.setTargetAtTime((settings.music / 10) ** 1.5 * 0.8, s.ctx.currentTime, 0.02);
  };

  /** Браузер разрешает звук только после действия человека; нажатие геймпада подходит не всегда */
  const unlock = () => {
    if (!s) {
      try { s = createSynth(); } catch { return; }
      music = createMusic(s); music.play(wanted); applyVolume();
    }
    if (s.ctx.state !== 'running') s.ctx.resume().catch(() => {});
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(ev, unlock);

  // в свёрнутой вкладке кадры не идут, и двигатель гудел бы без остановки
  document.addEventListener('visibilitychange', () => { if (s) (document.hidden ? s.ctx.suspend() : s.ctx.resume()).catch(() => {}); });

  const stopLoops = () => { for (const e of engines.values()) e.stop(); engines = new Map(); if (wind) wind.stop(); if (squeal) squeal.stop(); wind = squeal = null; };

  return {
    unlock, applyVolume, stopLoops,
    ui: name => { if (s) UI[name](s); },
    play: name => { wanted = name; if (music) music.play(name); },
    tick: () => { if (music) music.tick(); },
    /** Громкость и сторона — от положения события относительно ближайшей камеры */
    events(list, cams) {
      if (!s) return;
      const used = {};
      for (const e of list) {
        if (GLOBAL[e.type]) { GLOBAL[e.type](s); continue; }
        const make = EVENTS[e.type];
        if (!make || (used[e.type] = (used[e.type] || 0) + 1) > PER_FRAME) continue;
        const far = c => Math.hypot(e.x - c.x, e.y - c.y) * c.zoom, cam = cams.reduce((a, b) => (far(b) < far(a) ? b : a));
        const v = Math.max(0, 1 - far(cam) / 620) ** 1.5;
        if (v > 0.03) make(s, e, v, ((e.x - cam.x) * cam.zoom) / 320);
      }
    },
    engines(world, muted) {
      if (!s) return;
      if (!wind) { wind = s.drone({ noisy: true }); squeal = s.drone({ type: 'sawtooth', freq: 620, filter: 1400 }); }
      const [vol, cut] = AMBIENT[world.map.id];
      wind.set(muted ? 0 : vol, 0, cut);
      let slide = 0;
      for (const c of world.cars) {
        if (!c.human) continue;
        if (!engines.has(c.id)) engines.set(c.id, s.drone({ type: 'sawtooth', freq: 50 }));
        const sp = Math.hypot(c.vx, c.vy), on = c.alive && !muted;
        engines.get(c.id).set(on ? 0.05 + sp / 6000 + (c.nitroOn ? 0.04 : 0) : 0, 42 + sp * 0.42 + (c.nitroOn ? 40 : 0), 300 + sp * 3);
        if (on) slide = Math.max(slide, c.slide);
      }
      squeal.set(slide > 45 && world.map.id !== 'ice' ? Math.min(0.05, slide / 3000) : 0, 560 + slide);
    },
  };
}
