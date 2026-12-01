import { clamp } from '../core/util.js';

const STORAGE_KEY = 'bfg-v1';
export const DEFAULT_SETTINGS = { snd: 1, mus: 1, vol: .6, sens: 1, sh: 1, hq: 1, cyc: 1, tod: .2 };

const today = () => new Date().toDateString();
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function cleanStrings(v, fallback) {
  if (!Array.isArray(v)) return fallback;
  return v.filter((s) => typeof s === 'string').map((s) => s.slice(0, 40)).slice(0, 100);
}

// Copy a { key: value } map, keeping only sane keys and mapping each value.
function cleanMap(v, mapValue) {
  const out = {};
  if (!isObject(v)) return out;
  for (const k of Object.keys(v).slice(0, 64)) {
    if (k === '__proto__' || k.length > 32) continue;
    out[k] = mapValue(v[k]);
  }
  return out;
}

// Turn whatever was in localStorage into a well-formed save. Valid saves load
// exactly as before; wrong types, NaN, out-of-range values and prototype keys
// are replaced by defaults instead of crashing the UI later.
export function sanitizeSave(raw) {
  const q = {
    p: {}, c: {}, cp: 0, day: today(), name: 'Honey', fr: ['Mochi'], rq: ['Honey Bear'], sent: {}, fur: 0,
    set: { ...DEFAULT_SETTINGS },
  };
  if (!isObject(raw)) return q;
  q.p = cleanMap(raw.p, (x) => Math.max(0, num(x, 0)));
  q.c = cleanMap(raw.c, (x) => (x ? 1 : 0));
  q.cp = Math.max(0, num(raw.cp, 0));
  if (typeof raw.day === 'string') q.day = raw.day;
  if (typeof raw.name === 'string' && raw.name.length) q.name = raw.name.slice(0, 12);
  q.fr = cleanStrings(raw.fr, q.fr);
  q.rq = cleanStrings(raw.rq, q.rq);
  q.sent = cleanMap(raw.sent, (x) => (x ? 1 : 0));
  q.fur = Number.isInteger(raw.fur) && raw.fur >= 0 ? raw.fur : 0;
  if (isObject(raw.set)) {
    const s = raw.set, d = DEFAULT_SETTINGS;
    for (const k of ['snd', 'mus', 'sh', 'hq', 'cyc']) if (k in s) q.set[k] = s[k] ? 1 : 0;
    q.set.vol = clamp(num(s.vol, d.vol), 0, 1);
    q.set.sens = clamp(num(s.sens, d.sens), .5, 2);
    q.set.tod = clamp(num(s.tod, d.tod), 0, 1);
  }
  // Daily quests reset when the date changes.
  if (q.day !== today()) { q.p = {}; q.c = {}; q.day = today(); }
  return q;
}

// Progress, quests, care points, friends and settings, kept in localStorage.
// `data` is the single live object the rest of the game reads and mutates.
export class SaveManager {
  constructor({ account = null } = {}) {
    this.account = account;
    this._cloudRevision = Math.max(0, Number(account?.profile?.cloudSave?.revision) || 0);
    this._cloudTimer = null;
    this._writeQueue = Promise.resolve();
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (err) { /* corrupt or blocked */ }
    this.data = sanitizeSave(account?.profile?.cloudSave?.save_data || raw);
  }
  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch (err) { /* quota or blocked */ }
    if (!this.account?.client || !this.account?.user?.id) return;
    if (this._cloudTimer) clearTimeout(this._cloudTimer);
    this._cloudTimer = setTimeout(() => {
      this._cloudTimer = null;
      void this.flush();
    }, 750);
  }

  flush() {
    if (this._cloudTimer) {
      clearTimeout(this._cloudTimer);
      this._cloudTimer = null;
    }
    const client = this.account?.client;
    const userId = this.account?.user?.id;
    if (!client || !userId) return this._writeQueue;
    const snapshot = JSON.parse(JSON.stringify(this.data));
    this._writeQueue = this._writeQueue.then(async () => {
      if (this.account?.user?.id !== userId) return;
      const nextRevision = this._cloudRevision + 1;
      const { error } = await client.from('bear_friend_game_saves').upsert({
        user_id: userId,
        save_data: snapshot,
        revision: nextRevision,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) {
        console.warn('Bear-Friend cloud save failed; local progress is preserved:', error.message || error);
        return;
      }
      this._cloudRevision = nextRevision;
    }).catch((error) => {
      console.warn('Bear-Friend cloud save queue failed:', error?.message || error);
    });
    return this._writeQueue;
  }

  dispose() {
    return this.flush();
  }
}
