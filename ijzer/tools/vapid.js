// Maakt een nieuw VAPID-sleutelpaar voor pushmeldingen.
// De publieke sleutel gaat in wrangler.jsonc (VAPID_PUBLIC_KEY), de privésleutel als secret:
//   node tools/vapid.js   en dan   npx wrangler secret put VAPID_PRIVATE_JWK   (plak de JWK)
// Let op: na het wisselen van sleutels moet elk toestel meldingen opnieuw aanzetten.
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = Buffer.from(await crypto.subtle.exportKey('raw', k.publicKey)).toString('base64url');
const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
console.log('VAPID_PUBLIC_KEY =', pub);
console.log('VAPID_PRIVATE_JWK =', JSON.stringify(jwk));
