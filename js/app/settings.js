import { LANGS } from '../ui/i18n/index.js';

const KEY = 'bumper-wars:settings';
const DEFAULTS = {
  lang: (navigator.language || 'en').startsWith('ru') ? 'ru' : 'en',
  sfx: 7, music: 5, shake: true, flashes: true, rumble: true,
  match: { map: 'random', bots: 5, level: 'normal', wins: 3, drones: true },
};

/** Хранилище может быть запрещено (инкогнито, встроенное окно) или содержать старый формат — тогда берём умолчания */
export function loadSettings() {
  const s = structuredClone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const k in DEFAULTS) if (k !== 'match' && typeof saved[k] === typeof DEFAULTS[k]) s[k] = saved[k];
    for (const k in DEFAULTS.match) if (saved.match && typeof saved.match[k] === typeof DEFAULTS.match[k]) s.match[k] = saved.match[k];
  } catch { /* остаются умолчания */ }
  if (!LANGS.includes(s.lang)) s.lang = 'en';
  return s;
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* играть можно и без сохранения */ }
}
