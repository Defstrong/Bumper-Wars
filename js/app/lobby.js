import { CAR_IDS } from '../content/cars.js';

const COLORS = 12;
export const MAX_PLAYERS = 8;

/** Кто играет на этом экране, на чём и чем управляет. Состав сохраняется между матчами. */
export function createLobby(app) {
  const players = [], remembered = new Map(); // выбор вышедшего телефона: связь моргнёт — машина останется прежней
  const lobby = { players, max: MAX_PLAYERS };
  const find = device => players.find(p => p.device === device);
  const freeColor = (from, d) => { let c = from; do c = (c + d + COLORS) % COLORS; while (players.some(p => p.color === c)); return c; };

  lobby.has = device => !!find(device);
  lobby.pointerDevice = () => (app.input.active === 'touch' ? 'touch' : 'kb1');
  lobby.join = (device, auto = false) => {
    if (players.length >= MAX_PLAYERS || find(device)) return;
    // клавиатура добавлена по умолчанию: если пришли с другими устройствами и её не трогали, место освобождаем
    if (device !== lobby.pointerDevice()) { const i = players.findIndex(p => p.auto); if (i >= 0) players.splice(i, 1); }
    const was = remembered.get(device);
    const color = was && !players.some(p => p.color === was.color) ? was.color : freeColor(-1, 1);
    players.push({ device, model: was ? was.model : CAR_IDS[players.length % CAR_IDS.length], color, auto });
    if (!auto) app.audio.ui('join');
  };
  lobby.leave = device => {
    const p = find(device);
    if (!p) return;
    remembered.set(device, p);
    players.splice(players.indexOf(p), 1);
    app.audio.ui('back');
  };
  lobby.pick = (device, x, y) => {
    const p = find(device);
    if (!p || (!x && !y)) return;
    p.auto = false;
    if (x) p.model = CAR_IDS[(CAR_IDS.indexOf(p.model) + x + CAR_IDS.length) % CAR_IDS.length];
    if (y) p.color = freeColor(p.color, y);
    app.audio.ui('move');
  };
  /** Отключённые устройства выпадают. Только вне матча: слоты машин ссылаются на места в этом списке. */
  lobby.prune = () => { for (const p of [...players]) if (!app.input.connected(p.device)) lobby.leave(p.device); };
  return lobby;
}
