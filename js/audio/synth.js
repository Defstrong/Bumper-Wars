// Кирпичики звука: всё синтезируется, файлов нет.

export function createSynth() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createDynamicsCompressor(), sfx = ctx.createGain(), music = ctx.createGain();
  master.threshold.value = -14; master.ratio.value = 6;
  sfx.connect(master); music.connect(master); master.connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function envelope(out, at, dur, vol, attack = 0.002) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(out);
    return g;
  }
  function panned(out, pan) {
    if (!pan || !ctx.createStereoPanner) return out;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out);
    return p;
  }

  /** Тон со скольжением частоты f0 → f1 */
  function tone({ type = 'square', f0, f1 = f0, dur, vol, at = ctx.currentTime, out = sfx, pan = 0, attack }) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + dur);
    o.connect(envelope(panned(out, pan), at, dur, vol, attack));
    o.start(at); o.stop(at + dur + 0.02);
  }

  /** Шум через фильтр со скольжением среза */
  function hiss({ type = 'lowpass', f0, f1 = f0, q = 1, dur, vol, at = ctx.currentTime, out = sfx, pan = 0, attack }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    s.connect(f); f.connect(envelope(panned(out, pan), at, dur, vol, attack));
    s.start(at, Math.random()); s.stop(at + dur + 0.02);
  }

  /** Непрерывный источник с управляемыми громкостью и частотой */
  function drone({ type, freq, filter = 500, noisy = false }) {
    const src = noisy ? ctx.createBufferSource() : ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    if (noisy) { src.buffer = noise; src.loop = true; } else { src.type = type; src.frequency.value = freq; }
    f.type = 'lowpass'; f.frequency.value = filter; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(sfx); src.start();
    return {
      set(vol, hz, cut) {
        const t = ctx.currentTime;
        g.gain.setTargetAtTime(vol, t, 0.05);
        if (hz && !noisy) src.frequency.setTargetAtTime(hz, t, 0.05);
        if (cut) f.frequency.setTargetAtTime(cut, t, 0.05);
      },
      stop() { g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); src.stop(ctx.currentTime + 0.4); },
    };
  }
  return { ctx, sfx, music, tone, hiss, drone };
}
