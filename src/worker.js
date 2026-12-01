// Journey Worker: Google sign-in, sessions, sync (one row per log) and evening reminders.
// Copies the Compound pattern: GIS ID token verified here by hand, then our own session cookie.
import { compute, remainingToday, streaksAtRisk, HABIT, trackedHabits } from '../public/js/rules.js';
import { weekStart } from '../public/js/dates.js';

const COOKIE = 'jr_session';
const SESSION_DAYS = 180;
const HABITS = new Set(['exercise', 'steps', 'reading', 'drinking', 'eating']);
const DOC_KEYS = new Set(['settings', 'game']);
const DOC_MAX = 500_000;

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const err = (status, error) => json({ error }, status);

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      return await route(req, env, url, ctx);
    } catch (e) {
      console.error('api error', url.pathname, e && e.stack || e);
      return err(500, 'server_error');
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runReminders(env));
  },
};

async function route(req, env, url) {
  const p = url.pathname, m = req.method;
  // CSRF guard: every non-GET call must come from our own pages (Google's redirect POST is checked separately).
  if (m !== 'GET' && p !== '/api/auth/google/redirect' && req.headers.get('origin') !== url.origin) return err(403, 'bad_origin');

  if (p === '/api/version' && m === 'GET') {
    // The deployed build's id. Open apps poll this to notice a newer deploy.
    return json({ id: env.CF_VERSION_METADATA?.id || 'dev' }, 200, { 'cache-control': 'no-store' });
  }
  if (p === '/api/config' && m === 'GET') {
    return json({ googleClientId: env.GOOGLE_CLIENT_ID || '', devLogin: devAllowed(env, url), vapidPublicKey: env.VAPID_PUBLIC_KEY || '', preview: env.PREVIEW === '1' });
  }
  if (p === '/api/auth/google' && m === 'POST') {
    const { credential } = await req.json().catch(() => ({}));
    const claims = await verifyGoogle(credential, env).catch(e => { console.log('verify failed', e.message); return null; });
    if (!claims) return err(401, 'bad_token');
    if (!invited(env, claims.email)) return err(403, 'not_invited');
    const user = await upsertUser(env, claims.sub, claims.email, claims.name);
    return json({ user }, 200, { 'set-cookie': await startSession(env, user.id) });
  }
  if (p === '/api/auth/google/redirect' && m === 'POST') {
    // Full-page redirect flow (used inside home-screen apps). Google posts a form here.
    const form = await req.formData();
    const bodyTok = form.get('g_csrf_token'), cookieTok = readCookie(req, 'g_csrf_token');
    const fromGoogle = (req.headers.get('origin') || '').startsWith('https://accounts.google.com');
    if (cookieTok ? cookieTok !== bodyTok : !fromGoogle) return Response.redirect(`${url.origin}/?signin_error=csrf`, 303);
    const claims = await verifyGoogle(form.get('credential'), env).catch(() => null);
    if (!claims || !invited(env, claims.email)) return Response.redirect(`${url.origin}/?signin_error=1`, 303);
    const user = await upsertUser(env, claims.sub, claims.email, claims.name);
    return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': await startSession(env, user.id) } });
  }
  if (p === '/api/auth/dev' && m === 'POST') {
    if (!devAllowed(env, url)) return err(404, 'not_found');
    const { email = 'dev@example.com' } = await req.json().catch(() => ({}));
    const user = await upsertUser(env, 'dev:' + email, email, 'Dev');
    return json({ user }, 200, { 'set-cookie': await startSession(env, user.id) });
  }
  if (p === '/api/logout' && m === 'POST') {
    const tok = readCookie(req, COOKIE);
    if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(tok)).run();
    return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }

  // Everything below needs a session.
  const user = await sessionUser(req, env);
  if (!user) return err(401, 'signed_out');

  if (p === '/api/me' && m === 'GET') return json({ user });
  // Start fresh: erase this account's logs, setup and game. The reset time tells every device to drop its local copy.
  if (p === '/api/reset' && m === 'POST') {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM logs WHERE user_id = ?').bind(user.id),
      env.DB.prepare("DELETE FROM docs WHERE user_id = ?").bind(user.id),
      env.DB.prepare("INSERT INTO docs (user_id, key, value, updated_at, synced_at) VALUES (?, 'reset', '{}', ?, ?)").bind(user.id, now, now),
    ]);
    return json({ ok: true, resetAt: now });
  }
  if (p === '/api/sync' && m === 'POST') return sync(req, env, user);
  if (p === '/api/push/subscribe' && m === 'POST') {
    const { subscription, prefs } = await req.json();
    if (!subscription?.endpoint || !/^https:\/\//.test(subscription.endpoint)) return err(400, 'bad_subscription');
    await env.DB.prepare(`INSERT INTO push_subs (endpoint, user_id, prefs, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, prefs = excluded.prefs`)
      .bind(subscription.endpoint, user.id, JSON.stringify(cleanPrefs(prefs)), Date.now()).run();
    return json({ ok: true });
  }
  if (p === '/api/push/unsubscribe' && m === 'POST') {
    const { endpoint } = await req.json();
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(endpoint, user.id).run();
    return json({ ok: true });
  }
  if (p === '/api/push/test' && m === 'POST') {
    const subs = await env.DB.prepare('SELECT endpoint FROM push_subs WHERE user_id = ?').bind(user.id).all();
    if (!subs.results.length) return err(404, 'no_devices');
    let sent = 0;
    for (const s of subs.results) {
      await setMessage(env, s.endpoint, { title: 'Evening check-in', body: 'Test reminder. This is how your check-in will look.' });
      if (await sendPush(env, s.endpoint)) sent++;
    }
    return sent ? json({ ok: true, sent }) : err(502, 'push_failed');
  }
  if (p === '/api/push/message' && m === 'GET') {
    const row = await env.DB.prepare('SELECT message FROM push_subs WHERE user_id = ? AND message IS NOT NULL ORDER BY message_at DESC LIMIT 1').bind(user.id).first();
    return json(row?.message ? JSON.parse(row.message) : { title: 'Evening check-in', body: 'A quick log keeps your hero growing.' });
  }
  return err(404, 'not_found');
}

// ---------- sync ----------
async function sync(req, env, user) {
  const body = await req.json();
  const now = Date.now();
  const since = Math.max(0, Number(body.since) || 0);
  // A reset (account wiped on the server) wins over a device's older local copy: ignore its uploads and tell it to wipe.
  const resetRow = await env.DB.prepare("SELECT updated_at FROM docs WHERE user_id = ? AND key = 'reset'").bind(user.id).first();
  const resetAt = resetRow?.updated_at || 0;
  if (resetAt > (Number(body.resetAt) || 0)) return json({ now, resetAt, logs: [] });
  const stmts = [];
  const logs = Array.isArray(body.logs) ? body.logs.slice(0, 5000) : [];
  for (const r of logs) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r?.day) || !HABITS.has(r.habit)) continue;
    const value = Number(r.value), upd = Math.min(Number(r.updatedAt) || now, now + 60_000);
    if (!Number.isFinite(value) || value < 0 || value > 1e6) continue;
    stmts.push(env.DB.prepare(`INSERT INTO logs (user_id, day, habit, value, deleted, updated_at, synced_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, day, habit) DO UPDATE SET value = excluded.value, deleted = excluded.deleted, updated_at = excluded.updated_at, synced_at = excluded.synced_at
      WHERE excluded.updated_at > logs.updated_at`).bind(user.id, r.day, r.habit, value, r.deleted ? 1 : 0, upd, now));
  }
  for (const key of DOC_KEYS) {
    const d = body[key];
    if (!d || typeof d.value !== 'object') continue;
    const text = JSON.stringify(d.value);
    if (text.length > DOC_MAX) return err(413, 'too_big');
    const upd = Math.min(Number(d.updatedAt) || now, now + 60_000);
    stmts.push(env.DB.prepare(`INSERT INTO docs (user_id, key, value, updated_at, synced_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, synced_at = excluded.synced_at
      WHERE excluded.updated_at > docs.updated_at`).bind(user.id, key, text, upd, now));
  }
  if (stmts.length) await env.DB.batch(stmts);

  const from = Math.max(0, since - 5000); // small overlap; the client merge is idempotent
  const rows = await env.DB.prepare('SELECT day, habit, value, deleted, updated_at FROM logs WHERE user_id = ? AND synced_at > ?').bind(user.id, from).all();
  const docs = await env.DB.prepare("SELECT key, value, updated_at FROM docs WHERE user_id = ? AND synced_at > ? AND key != 'reset'").bind(user.id, from).all();
  const out = { now, resetAt, logs: rows.results.map(r => ({ day: r.day, habit: r.habit, value: r.value, deleted: r.deleted, updatedAt: r.updated_at })) };
  for (const d of docs.results) out[d.key] = { value: JSON.parse(d.value), updatedAt: d.updated_at };
  return json(out);
}

// ---------- auth helpers ----------
function devAllowed(env, url) { return env.DEV_LOGIN === '1' && ['localhost', '127.0.0.1'].includes(url.hostname); }
function invited(env, email) {
  const list = (env.ALLOWED_EMAILS || '').split(/[\s,]+/).filter(Boolean).map(s => s.toLowerCase());
  return !list.length || list.includes(String(email).toLowerCase());
}
function readCookie(req, name) {
  const c = req.headers.get('cookie') || '';
  for (const part of c.split(/;\s*/)) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1)); }
  return null;
}
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function sha256(s) { return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }

async function upsertUser(env, id, email, name) {
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO users (id, email, name, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name, last_login_at = excluded.last_login_at`).bind(id, email || '', name || '', now, now).run();
  return { id, email: email || '', name: name || '' };
}

async function startSession(env, userId) {
  const raw = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(raw), userId, now, now + SESSION_DAYS * 864e5),
  ]);
  return `${COOKIE}=${raw}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}

async function sessionUser(req, env) {
  const tok = readCookie(req, COOKIE);
  if (!tok) return null;
  const row = await env.DB.prepare(`SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`)
    .bind(await sha256(tok), Date.now()).first();
  return row || null;
}

let jwks = null, jwksExp = 0;
async function googleKeys() {
  if (jwks && Date.now() < jwksExp) return jwks;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!res.ok) throw new Error('jwks fetch failed');
  const maxAge = Number((res.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  jwks = (await res.json()).keys; jwksExp = Date.now() + maxAge * 1000;
  return jwks;
}

export async function verifyGoogle(token, env) {
  if (typeof token !== 'string' || !env.GOOGLE_CLIENT_ID) throw new Error('missing');
  const [h, p, s] = token.split('.');
  if (!s) throw new Error('shape');
  const header = JSON.parse(new TextDecoder().decode(unb64url(h)));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('alg');
  const jwk = (await googleKeys()).find(k => k.kid === header.kid);
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64url(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('sig');
  const c = JSON.parse(new TextDecoder().decode(unb64url(p)));
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(c.iss)) throw new Error('iss');
  if (c.aud !== env.GOOGLE_CLIENT_ID) throw new Error('aud');
  if (!(c.exp * 1000 > Date.now() - 60_000)) throw new Error('exp');
  if (!c.sub || !c.email || c.email_verified !== true) throw new Error('email');
  return c;
}

// ---------- reminders ----------
function cleanPrefs(p = {}) {
  const time = /^\d{2}:\d{2}$/.test(p.time) ? p.time : '20:00';
  let tz = 'UTC';
  try { if (p.tz) { new Intl.DateTimeFormat('en-US', { timeZone: p.tz }); tz = p.tz; } } catch { tz = 'UTC'; }
  return { on: p.on !== false, time, streak: !!p.streak, recap: !!p.recap, tz };
}

function localNow(tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, min: Number(parts.hour) * 60 + Number(parts.minute), weekday: parts.weekday };
}

async function setMessage(env, endpoint, msg) {
  await env.DB.prepare('UPDATE push_subs SET message = ?, message_at = ? WHERE endpoint = ?').bind(JSON.stringify(msg), Date.now(), endpoint).run();
}

const listNames = ids => ids.map(id => HABIT[id].name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');

export async function reminderFor(settings, logs, prefs, local) {
  const out = [];
  const remaining = remainingToday(settings, logs, local.day);
  if (prefs.on && remaining.length) out.push(`Evening check-in: still to log today: ${listNames(remaining)}.`);
  if (prefs.streak) {
    const r = compute(settings, logs, local.day);
    const risk = streaksAtRisk(settings, logs, local.day, r);
    if (risk.length) out.push(`Your ${listNames(risk)} streak needs a log every day left this week.`);
  }
  return out;
}

export function recapFor(settings, logs, day) {
  const r = compute(settings, logs, day);
  const W = r.week[weekStart(day)];
  if (!W) return null;
  const hs = Object.values(W.habits);
  const hit = hs.filter(h => h.hit || h.onTrack).length;
  return `Week recap: ${hit} of ${hs.length} targets hit or on track. Level ${r.stats.charLevel}.`;
}

async function loadUserData(env, userId) {
  const doc = await env.DB.prepare("SELECT value FROM docs WHERE user_id = ? AND key = 'settings'").bind(userId).first();
  if (!doc) return null;
  const settings = JSON.parse(doc.value);
  const rows = await env.DB.prepare('SELECT day, habit, value, deleted FROM logs WHERE user_id = ? AND deleted = 0').bind(userId).all();
  const logs = {};
  for (const r of rows.results) logs[`${r.day}|${r.habit}`] = r;
  return { settings, logs };
}

// The phone already shows the app name, so the title says what the reminder is about.
export function pushText(lines) {
  const parts = lines.map(l => {
    const m = /^(Evening check-in|Week recap): (.*)$/.exec(l);
    if (m) return { title: m[1], body: m[2][0].toUpperCase() + m[2].slice(1) };
    return { title: /streak/i.test(l) ? 'Streak at risk' : 'Evening check-in', body: l };
  });
  return { title: parts[0].title, body: parts.map(p => p.body).join(' ') };
}

async function runReminders(env) {
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY) return;
  const subs = (await env.DB.prepare('SELECT * FROM push_subs').all()).results;
  const cache = new Map();
  for (const s of subs) {
    try {
      const prefs = cleanPrefs(JSON.parse(s.prefs));
      const local = localNow(prefs.tz);
      const [h, m] = prefs.time.split(':').map(Number), t = h * 60 + m;
      if (local.min < t || local.min >= t + 120) continue; // only in the two hours after the chosen time
      const wantCheck = (prefs.on || prefs.streak) && s.last_checkin_day !== local.day;
      const wantRecap = prefs.recap && local.weekday === 'Sun' && s.last_recap_day !== local.day;
      if (!wantCheck && !wantRecap) continue;
      if (!cache.has(s.user_id)) cache.set(s.user_id, await loadUserData(env, s.user_id));
      const data = cache.get(s.user_id);
      const count = s.sent_day === local.day ? s.sent_count : 0;
      await env.DB.prepare('UPDATE push_subs SET last_checkin_day = ?, last_recap_day = ? WHERE endpoint = ?')
        .bind(wantCheck ? local.day : s.last_checkin_day, wantRecap ? local.day : s.last_recap_day, s.endpoint).run();
      if (!data || !data.settings.onboarded || !trackedHabits(data.settings, local.day).length) continue;
      const restNow = (data.settings.rest || []).some(r => r.start <= local.day && (r.end == null || local.day <= r.end));
      if (restNow) continue; // reminders stop while resting
      const lines = wantCheck ? await reminderFor(data.settings, data.logs, prefs, local) : [];
      if (wantRecap) { const rc = recapFor(data.settings, data.logs, local.day); if (rc) lines.push(rc); }
      if (!lines.length || count >= 2) continue; // nothing left to log, or the daily cap is reached
      await setMessage(env, s.endpoint, pushText(lines));
      const ok = await sendPush(env, s.endpoint);
      if (ok) await env.DB.prepare('UPDATE push_subs SET sent_day = ?, sent_count = ? WHERE endpoint = ?').bind(local.day, count + 1, s.endpoint).run();
    } catch (e) {
      console.error('reminder failed', e && e.message);
    }
  }
}

// ---------- Web Push (VAPID, no payload) ----------
let vapidKey = null;
async function vapidJWT(env, aud) {
  if (!vapidKey) vapidKey = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = o => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ typ: 'JWT', alg: 'ES256' });
  const body = enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'mailto:admin@example.com' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapidKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

export async function sendPush(env, endpoint) {
  if (!env.VAPID_PRIVATE_JWK) return false;
  const jwt = await vapidJWT(env, new URL(endpoint).origin);
  const res = await fetch(endpoint, { method: 'POST', headers: { TTL: '43200', Urgency: 'normal', Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`, 'Content-Length': '0' } });
  if (res.status === 404 || res.status === 410) { await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run(); return false; }
  if (!res.ok) console.log('push failed', res.status, await res.text().catch(() => ''));
  return res.ok;
}
