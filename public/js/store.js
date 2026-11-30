// Local copy of the player's data (localStorage) plus sync with the Worker.
// Logs are one row per (day, habit). Settings and game state are small documents.

import { newSettings } from './rules.js';
import { migrateGame } from './combat.js';
import { todayStr } from './dates.js';

const LAST_USER = 'journey:lastUser';
const keyFor = uid => `journey:v1:${uid}`;

export const store = {
  user: null,          // { id, email, name } or { id: 'guest' }
  settings: null,
  logs: {},
  game: null,
  dirtyLogs: new Set(),
  dirtySettings: false,
  dirtyGame: false,
  lastSync: 0,
  syncing: false,
  syncState: 'idle',   // idle | ok | offline | error
  listeners: new Set(),
};

export const isGuest = () => !store.user || store.user.id === 'guest';

export function lastUser() { try { return JSON.parse(localStorage.getItem(LAST_USER) || 'null'); } catch { return null; } }
export function setLastUser(u) { try { localStorage.setItem(LAST_USER, JSON.stringify(u)); } catch { /* storage blocked */ } }

export function load(user) {
  store.user = user;
  setLastUser(user);
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(keyFor(user.id)) || 'null'); } catch { raw = null; }
  if (!raw && user.id !== 'guest') raw = adoptGuest();
  store.settings = raw?.settings || newSettings(todayStr());
  store.logs = raw?.logs || {};
  store.game = migrateGame(raw?.game);
  store.dirtyLogs = new Set(raw?.dirtyLogs || []);
  store.dirtySettings = !!raw?.dirtySettings;
  store.dirtyGame = !!raw?.dirtyGame;
  store.lastSync = raw?.lastSync || 0;
  store.resetAt = raw?.resetAt || 0;
}

// First sign-in on a device that was used without an account: carry the device-only data into the account.
// Everything is marked unsynced so the next sync uploads it; the server keeps the newer copy of each row.
// The guest copy is kept under a backup key, not deleted.
function adoptGuest() {
  let g = null;
  try { g = JSON.parse(localStorage.getItem(keyFor('guest')) || 'null'); } catch { return null; }
  if (!g?.settings?.onboarded && !Object.keys(g?.logs || {}).length) return null;
  const now = Date.now();
  const touch = o => (o ? { ...o, updatedAt: Math.max(o.updatedAt || 0, 1) } : o);
  const out = {
    settings: touch(g.settings), logs: g.logs || {}, game: touch(g.game),
    dirtyLogs: Object.keys(g.logs || {}), dirtySettings: !!g.settings, dirtyGame: !!g.game, lastSync: 0,
  };
  try {
    localStorage.setItem(`${keyFor('guest')}:imported:${now}`, JSON.stringify(g));
    localStorage.removeItem(keyFor('guest'));
  } catch { /* storage blocked: the import still happens for this session */ }
  return out;
}

export function persist() {
  if (!store.user) return;
  try {
    localStorage.setItem(keyFor(store.user.id), JSON.stringify({
      settings: store.settings, logs: store.logs, game: store.game,
      dirtyLogs: [...store.dirtyLogs], dirtySettings: store.dirtySettings, dirtyGame: store.dirtyGame, lastSync: store.lastSync, resetAt: store.resetAt || 0,
    }));
  } catch { /* storage full or blocked: the server copy still syncs */ }
}

export function onChange(fn) { store.listeners.add(fn); return () => store.listeners.delete(fn); }
const emit = () => { for (const fn of store.listeners) fn(); };

export function getLog(day, habit) {
  const r = store.logs[`${day}|${habit}`];
  return r && !r.deleted ? r.value : null;
}

export function setLog(day, habit, value) {
  const k = `${day}|${habit}`;
  store.logs[k] = { day, habit, value: value == null ? 0 : value, deleted: value == null ? 1 : 0, updatedAt: Date.now() };
  store.dirtyLogs.add(k);
  persist(); emit(); scheduleSync();
}

export function updateSettings(fn) {
  fn(store.settings);
  store.settings.updatedAt = Date.now();
  store.dirtySettings = true;
  persist(); emit(); scheduleSync();
}

export function setGame(g) {
  store.game = { ...g, updatedAt: Date.now() };
  store.dirtyGame = true;
  persist(); emit(); scheduleSync();
}

// ---- server ----
export async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) { const e = new Error(data?.error || res.statusText); e.status = res.status; e.data = data; throw e; }
  return data;
}

let timer = null;
export function scheduleSync(ms = 1200) {
  if (isGuest()) return;
  clearTimeout(timer);
  timer = setTimeout(() => sync(), ms);
}

export async function sync() {
  if (isGuest() || store.syncing) return;
  store.syncing = true;
  const sentLogs = [...store.dirtyLogs].map(k => ({ ...store.logs[k] })).filter(r => r.day);
  const sentSettings = store.dirtySettings ? store.settings.updatedAt : null;
  const sentGame = store.dirtyGame ? store.game.updatedAt : null;
  try {
    const res = await api('/api/sync', {
      body: {
        since: store.lastSync, resetAt: store.resetAt || 0,
        logs: sentLogs,
        settings: sentSettings != null ? { value: store.settings, updatedAt: sentSettings } : null,
        game: sentGame != null ? { value: store.game, updatedAt: sentGame } : null,
      },
    });
    // The account was wiped on the server since this device last synced: drop the local copy and start over.
    if ((res.resetAt || 0) > (store.resetAt || 0)) {
      store.settings = newSettings(todayStr()); store.logs = {}; store.game = migrateGame(null);
      store.dirtyLogs = new Set(); store.dirtySettings = false; store.dirtyGame = false;
      store.lastSync = 0; store.resetAt = res.resetAt; store.syncState = 'ok';
      persist(); store.syncing = false; location.reload(); return;
    }
    // Clear what we sent, unless it changed again while the request was out.
    for (const r of sentLogs) { const k = `${r.day}|${r.habit}`; if (store.logs[k]?.updatedAt === r.updatedAt) store.dirtyLogs.delete(k); }
    if (sentSettings != null && store.settings.updatedAt === sentSettings) store.dirtySettings = false;
    if (sentGame != null && store.game.updatedAt === sentGame) store.dirtyGame = false;
    // Merge newer server rows.
    let changed = false;
    for (const r of res.logs || []) {
      const k = `${r.day}|${r.habit}`, mine = store.logs[k];
      if (!mine || (r.updatedAt > mine.updatedAt && !store.dirtyLogs.has(k))) { store.logs[k] = r; changed = true; }
    }
    if (res.settings && res.settings.updatedAt > (store.settings.updatedAt || 0) && !store.dirtySettings) { store.settings = res.settings.value; changed = true; }
    if (res.game && res.game.updatedAt > (store.game.updatedAt || 0) && !store.dirtyGame) { store.game = migrateGame(res.game.value); changed = true; }
    store.lastSync = res.now;
    store.syncState = 'ok';
    persist();
    if (changed) emit();
  } catch (e) {
    store.syncState = e.status === 401 ? 'signedOut' : (e.status ? 'error' : 'offline');
    if (e.status === 401) emit();
  } finally {
    store.syncing = false;
  }
  if (store.dirtyLogs.size || store.dirtySettings || store.dirtyGame) scheduleSync(15000);
}

export function exportData() {
  return JSON.stringify({ exportedAt: new Date().toISOString(), settings: store.settings, game: store.game, logs: Object.values(store.logs).filter(r => !r.deleted) }, null, 2);
}
