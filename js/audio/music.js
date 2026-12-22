// Простой секвенсор: шаги по 1/16 планируются чуть вперёд, чтобы музыка не сбивалась вместе с кадрами.

const N = n => 440 * 2 ** ((n - 69) / 12);
const TRACKS = {
  menu: {
    bpm: 96, roots: [45, 41, 48, 43],
    bass: 'x...x...x...x.x.', kick: 'x.......x.......', hat: '..x...x...x...x.', snare: '................',
    lead: [0, 7, 12, 15, 12, 7, 3, 7], leadEvery: 2, leadVol: 0.05,
  },
  battle: {
    bpm: 138, roots: [40, 40, 43, 38, 40, 40, 45, 47],
    bass: 'x.xxx.xxx.xxx.xx', kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.xx', snare: '....x.......x...',
    lead: [12, 15, 19, 15, 12, 10, 12, 7], leadEvery: 2, leadVol: 0.035,
  },
};

export function createMusic({ ctx, music, tone, hiss }) {
  let track = null, step = 0, next = 0;
  const play = name => {
    if (track === TRACKS[name]) return;
    track = TRACKS[name] || null; step = 0; next = ctx.currentTime + 0.05;
  };
  const tick = () => {
    if (!track || ctx.state !== 'running') return;
    if (next < ctx.currentTime - 0.3) next = ctx.currentTime; // вкладка спала
    const len = 60 / track.bpm / 4;
    while (next < ctx.currentTime + 0.15) { schedule(track, step, next, len); next += len; step++; }
  };
  function schedule(tr, i, at, len) {
    const s = i % 16, bar = Math.floor(i / 16), root = tr.roots[bar % tr.roots.length], out = music;
    if (tr.bass[s] === 'x') tone({ type: 'sawtooth', f0: N(root), dur: len * 1.6, vol: 0.11, at, out });
    if (tr.kick[s] === 'x') tone({ type: 'sine', f0: 130, f1: 38, dur: 0.16, vol: 0.4, at, out });
    if (tr.snare[s] === 'x') hiss({ type: 'highpass', f0: 1400, dur: 0.12, vol: 0.13, at, out });
    if (tr.hat[s] === 'x') hiss({ type: 'highpass', f0: 7000, dur: 0.035, vol: 0.05, at, out });
    // мелодия вступает через четыре такта и делает паузы, чтобы не надоедать
    if (i % tr.leadEvery === 0 && bar % 8 >= 4) tone({ type: 'square', f0: N(root + 12 + tr.lead[(i / tr.leadEvery + bar) % tr.lead.length]), dur: len * 1.8, vol: tr.leadVol, at, out });
  }
  return { play, tick };
}
