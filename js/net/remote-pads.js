import { clamp } from '../sim/math.js';

// Телефоны-джойстики со стороны игры. Устройство называется net:<ключ>: ключ хранит телефон, поэтому после обрыва он возвращается в свою машину.

const SILENT = 1000; // телефон молчит — отпускаем газ и огонь, иначе машина уедет сама
const PING = 3000, RETRY = 3000;

const idle = () => ({ left: { dx: 0, dy: 0 }, right: { on: false, dx: 0, dy: 0 }, buttons: 0, button(id) { return !!(this.buttons & (id === 'nitro' ? 1 : id === 'brake' ? 2 : 0)); } });
const IDLE = idle();

/** @param {{onJoin:(d:string)=>void,onLeave:(d:string)=>void,onPick:(d:string,x:number,y:number)=>void,onPause:(d:string)=>void}} on */
export function createRemotePads(on) {
  const peers = new Map(), devices = new Map(); // id соединения → устройство; устройство → {peer, state, heard}
  let ws = null, started = false;
  const remote = { room: null };

  const drop = peer => {
    const d = peers.get(peer);
    peers.delete(peer);
    if (d && devices.get(d).peer === peer) { devices.delete(d); on.onLeave(d); }
  };

  function hello(peer, key) {
    if (!/^[a-z0-9]{8,16}$/.test(key) || peers.has(peer)) return;
    const d = 'net:' + key;
    peers.set(peer, d);
    devices.set(d, { peer, state: idle(), heard: performance.now() });
    on.onJoin(d);
  }

  function receive(peer, text) {
    if (text[0] === 'h') { hello(peer, text.slice(1)); return; }
    const d = peers.get(peer), dev = devices.get(d);
    if (!dev || dev.peer !== peer) return;
    dev.heard = performance.now();
    if (text === 'p') { on.onPause(d); return; }
    const v = text.slice(1).split(',').map(Number);
    if (v.some(n => !Number.isFinite(n))) return;
    if (text[0] === 'k' && v.length === 2) on.onPick(d, Math.sign(v[0]), Math.sign(v[1]));
    if (text[0] === 'i' && v.length === 6) {
      const a = v.map(n => clamp(n / 100, -1, 1));
      Object.assign(dev.state, { left: { dx: a[0], dy: a[1] }, right: { on: v[2] === 1, dx: a[3], dy: a[4] }, buttons: v[5] });
    }
  }

  function connect(base) {
    const url = new URL('ws?role=host', base);
    url.protocol = url.protocol.replace('http', 'ws');
    ws = new WebSocket(url);
    ws.onmessage = ({ data }) => {
      if (data.startsWith('room:')) { remote.room = { code: data.slice(5), url: `${remote.joinBase}/p#${data.slice(5)}` }; return; }
      if (data[0] === '-') { drop(+data.slice(1)); return; }
      const i = data.indexOf(':');
      if (i > 0) receive(+data.slice(0, i), data.slice(i + 1));
    };
    ws.onclose = () => {
      remote.room = null;
      for (const p of [...peers.keys()]) drop(p);
      setTimeout(() => connect(base), RETRY);
    };
  }

  /** Без своего сервера (например, на itch.io) телефоны просто не предлагаются */
  remote.start = async base => {
    if (started) return;
    started = true;
    try {
      const r = await fetch(new URL('api/info', base));
      if (!r.ok) return;
      remote.joinBase = (await r.json()).joinBase;
      if (!remote.joinBase) return;
      connect(base);
      setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send(''); }, PING);
    } catch { /* сервера нет */ }
  };
  remote.connected = d => devices.has(d);
  remote.devices = () => [...devices.keys()];
  /** Состояние стиков в том же виде, что у input/touch.js */
  remote.get = d => { const v = devices.get(d); return v && performance.now() - v.heard < SILENT ? v.state : IDLE; };
  remote.send = (d, message) => { const v = devices.get(d); if (v && ws.readyState === WebSocket.OPEN) ws.send(`${v.peer}:${JSON.stringify(message)}`); };
  return remote;
}
