// Связь телефона с игрой: шлёт стики, получает состояние машины.

const RATE = 33, KEEP = 250, RETRY = 1000;
const GONE = 4004, FULL = 4001;

function deviceKey() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
  try { return sessionStorage.pad || (sessionStorage.pad = make()); } catch { return make(); }
}

/** @param {{code:string, touch:object, onState:(s:object)=>void, onStatus:(s:'connecting'|'open'|'gone'|'full')=>void}} cfg */
export function connectPad({ code, touch, onState, onStatus }) {
  const key = deviceKey();
  let ws = null, last = '', sentAt = 0, stopped = false;

  function connect() {
    if (stopped || (ws && ws.readyState <= WebSocket.OPEN)) return;
    onStatus('connecting');
    const url = new URL('ws', location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    url.search = '?room=' + encodeURIComponent(code);
    url.hash = '';
    const sock = ws = new WebSocket(url);
    sock.onopen = () => { sock.send('h' + key); last = ''; onStatus('open'); };
    sock.onmessage = e => onState(JSON.parse(e.data));
    sock.onclose = e => {
      if (e.code === GONE || e.code === FULL) { stopped = true; onStatus(e.code === GONE ? 'gone' : 'full'); return; }
      onStatus('connecting');
      setTimeout(connect, RETRY);
    };
  }
  const send = text => { if (ws.readyState === WebSocket.OPEN) ws.send(text); };
  const n = v => Math.round(Math.max(-1, Math.min(1, v)) * 100);

  setInterval(() => {
    const { left: l, right: r } = touch, now = performance.now();
    const text = `i${n(l.dx)},${n(l.dy)},${+r.on},${n(r.dx)},${n(r.dy)},${+touch.button('nitro') + 2 * touch.button('brake')}`;
    // без изменений шлём реже, но шлём: по молчанию игра понимает, что телефон пропал
    if (text === last && now - sentAt < KEEP) return;
    last = text; sentAt = now;
    send(text);
  }, RATE);
  // телефон после блокировки экрана: не ждём таймера, который браузер мог усыпить
  document.addEventListener('visibilitychange', () => { if (!document.hidden) connect(); });
  connect();
  return { pick: (x, y) => send(`k${x},${y}`), pause: () => send('p') };
}
