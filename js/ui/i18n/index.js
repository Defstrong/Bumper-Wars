import en from './en.js';
import ru from './ru.js';

const DICTS = { ru, en };
export const LANGS = Object.keys(DICTS);
let current = ru;

export const setLang = lang => { current = DICTS[lang] || en; };

/** Строка по ключу; {name} заменяется из params */
export function t(key, params) {
  const s = current[key] ?? en[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (_, k) => params[k]) : s;
}
export const allStrings = () => Object.entries(DICTS).map(([lang, d]) => ({ lang, d }));
