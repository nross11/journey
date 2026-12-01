import test from 'node:test';
import assert from 'node:assert/strict';
import { sendPush, reminderFor, recapFor } from '../src/worker.js';
import { newSettings, setTracked, setParams } from '../public/js/rules.js';

test('VAPID push request is signed with a valid ES256 JWT', async () => {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = Buffer.from(await crypto.subtle.exportKey('raw', kp.publicKey)).toString('base64url');
  const env = { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_JWK: JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey)), VAPID_SUBJECT: 'https://example.com', DB: null };
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response('', { status: 201 }); };
  assert.equal(await sendPush(env, 'https://push.example.net/abc'), true);
  const auth = seen.init.headers.Authorization;
  const [, jwt, k] = auth.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, pub);
  const [h, p, s] = jwt.split('.');
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(claims.aud, 'https://push.example.net');
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(`${h}.${p}`));
  assert.ok(ok);
});

test('reminder text lists what is left, and nothing when done', async () => {
  const W = '2026-11-02';
  const s = newSettings(W);
  for (const id of ['exercise', 'reading', 'drinking']) setTracked(s, id, true, W);
  setParams(s, 'exercise', W, { days: 3 });
  setParams(s, 'drinking', W, { mode: 'budget' });
  const prefs = { on: true, streak: false };
  const logs = {};
  let lines = await reminderFor(s, logs, prefs, { day: W });
  assert.match(lines[0], /exercise and reading/);
  logs[`${W}|exercise`] = { day: W, habit: 'exercise', value: 1 };
  logs[`${W}|reading`] = { day: W, habit: 'reading', value: 1 };
  lines = await reminderFor(s, logs, prefs, { day: W });
  assert.equal(lines.length, 0);
  assert.match(recapFor(s, logs, '2026-11-08'), /Week recap/);
});

test('push text: title names the reminder, not the app', async () => {
  const { pushText } = await import('../src/worker.js');
  assert.deepEqual(pushText(['Evening check-in: still to log today: Reading.']), { title: 'Evening check-in', body: 'Still to log today: Reading.' });
  assert.equal(pushText(['Your Reading streak needs a log every day left this week.']).title, 'Streak at risk');
  assert.deepEqual(pushText(['Week recap: 2 of 3 targets hit or on track. Level 4.']), { title: 'Week recap', body: '2 of 3 targets hit or on track. Level 4.' });
});
