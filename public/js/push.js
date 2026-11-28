// Evening reminders through Web Push. On iPhone this only works once Journey is added to the Home Screen.
import { store, api, isGuest, updateSettings } from './store.js';
import { esc, toast } from './ui.js';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let subscribed = null; // null = unknown

const DISMISS = 'journey:pushBannerDismissed';

function b64ToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, c => c.charCodeAt(0));
}

export async function refresh(app) {
  if (!supported() || isGuest()) { subscribed = false; return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    subscribed = !!sub && Notification.permission === 'granted';
    if (sub) await syncPrefs(app, sub);
  } catch { subscribed = false; }
  app.render();
}

function prefs() {
  const r = store.settings.reminders;
  return { on: r.on, time: r.time, streak: r.streak, recap: r.recap, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

export async function syncPrefs(app, sub) {
  if (isGuest() || !supported()) return;
  try {
    sub = sub || await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (!sub) return;
    await api('/api/push/subscribe', { body: { subscription: sub.toJSON(), prefs: prefs() } });
  } catch { /* retried next time the app opens */ }
}

export async function enable(app) {
  if (!supported()) { toast(isIOS() && !standalone() ? 'On iPhone, add Journey to your Home Screen first.' : 'This browser cannot show reminders.'); return; }
  if (!app.config.vapidPublicKey) { toast('Reminders are not set up on this server yet.'); return; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications are blocked for Journey.'); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(app.config.vapidPublicKey) });
    await api('/api/push/subscribe', { body: { subscription: sub.toJSON(), prefs: prefs() } });
    subscribed = true;
    toast(`Reminders on. Check-in at ${fmtTime(store.settings.reminders.time)}.`);
  } catch (e) { toast('Could not turn on reminders: ' + (e.message || 'unknown error')); }
  app.render();
}

export async function unsubscribe() {
  if (!supported()) return;
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await api('/api/push/unsubscribe', { body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
  } catch { /* nothing to undo */ }
  subscribed = false;
}

export function fmtTime(t) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function bannerHtml(app) {
  if (isGuest() || subscribed !== false || !store.settings.reminders.on) return '';
  let dismissed = false; try { dismissed = localStorage.getItem(DISMISS) === '1'; } catch { /* ignore */ }
  if (dismissed) return '';
  if (isIOS() && !standalone()) return `<div class="banner"><span class="grow">For reminders on iPhone, tap Share, then <b>Add to Home Screen</b>, and open Journey from there.</span><button class="linkbtn" data-pushdismiss>Not now</button></div>`;
  if (!supported()) return '';
  return `<div class="banner"><span class="grow">Turn on your evening check-in at ${esc(fmtTime(store.settings.reminders.time))}?</span><button class="btn primary" data-pushon>Turn on</button><button class="linkbtn" data-pushdismiss>Not now</button></div>`;
}

export function bindBanner(app, el) {
  el.querySelector('[data-pushon]')?.addEventListener('click', () => enable(app));
  el.querySelector('[data-pushdismiss]')?.addEventListener('click', () => { try { localStorage.setItem(DISMISS, '1'); } catch { /* ignore */ } app.render(); });
}

export function settingsHtml(app) {
  const r = store.settings.reminders;
  let status = '';
  if (isGuest()) status = 'Reminders need an account (they are sent by the server).';
  else if (isIOS() && !standalone()) status = 'On iPhone, reminders only work after you add Journey to your Home Screen and open it from there.';
  else if (!supported()) status = 'This browser cannot show reminders.';
  else if (subscribed) status = 'This device will get reminders.';
  else status = 'This device is not set up for reminders yet.';
  return `<section class="group"><h2>Reminders</h2>
    <label class="toggle"><span>Evening check-in<br><span class="small muted">Skipped if everything planned for the day is logged.</span></span><input type="checkbox" id="r-on" ${r.on ? 'checked' : ''}></label>
    <div class="field"><label for="r-time">Check-in time</label><input type="time" id="r-time" value="${esc(r.time)}" step="900"></div>
    <label class="toggle"><span>Streak-at-risk nudge<br><span class="small muted">Added when a streak needs a log every day left this week.</span></span><input type="checkbox" id="r-streak" ${r.streak ? 'checked' : ''}></label>
    <label class="toggle"><span>Sunday recap</span><input type="checkbox" id="r-recap" ${r.recap ? 'checked' : ''}></label>
    <p class="small muted" style="margin:6px 0 10px">${esc(status)} At most 2 reminders a day, and none while resting.</p>
    <div class="rowbtns">${!isGuest() && supported() && !subscribed ? '<button class="btn primary" id="r-enable">Set up this device</button>' : ''}
    ${!isGuest() && subscribed ? '<button class="btn" id="r-test">Send a test now</button><button class="btn ghost" id="r-off">Stop on this device</button>' : ''}</div></section>`;
}

export function bindSettings(app, el) {
  const save = fn => { updateSettings(s => fn(s.reminders)); syncPrefs(app); };
  el.querySelector('#r-on').onchange = e => save(r => { r.on = e.target.checked; });
  el.querySelector('#r-time').onchange = e => { if (e.target.value) save(r => { r.time = e.target.value; }); };
  el.querySelector('#r-streak').onchange = e => save(r => { r.streak = e.target.checked; });
  el.querySelector('#r-recap').onchange = e => save(r => { r.recap = e.target.checked; });
  el.querySelector('#r-enable')?.addEventListener('click', () => enable(app));
  el.querySelector('#r-off')?.addEventListener('click', async () => { await unsubscribe(); app.render(); });
  el.querySelector('#r-test')?.addEventListener('click', async () => {
    try { await api('/api/push/test', { body: {} }); toast('Test sent. It can take a few seconds.'); }
    catch (e) { toast('Test failed: ' + e.message); }
  });
}
