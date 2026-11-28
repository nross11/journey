// Makes a Web Push (VAPID) key pair. Run: node scripts/vapid-keys.mjs
// Public key -> VAPID_PUBLIC_KEY var. Private JWK -> `wrangler secret put VAPID_PRIVATE_JWK`.
const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const raw = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
const pub = Buffer.from(raw).toString('base64url');
const jwk = await subtle.exportKey('jwk', kp.privateKey);
console.log('VAPID_PUBLIC_KEY=' + pub);
console.log('VAPID_PRIVATE_JWK=' + JSON.stringify(jwk));
