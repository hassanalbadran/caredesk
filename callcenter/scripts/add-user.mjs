// node scripts/add-user.mjs "Sara Ali" sara@call.co [password]  -> prints the temporary password and the wrangler command that stores the user
import { webcrypto as crypto } from 'node:crypto';
const [name, email, pw] = process.argv.slice(2); const E = /^[a-z0-9._+-]{2,64}@call\.co$/;
if (!name || !E.test(String(email).toLowerCase())) { console.error('usage: node scripts/add-user.mjs "Full name" user@call.co [temporary password]'); process.exit(1); }
const b64u = (b) => Buffer.from(b).toString('base64url');
const temp = pw || 'Cd-' + b64u(crypto.getRandomValues(new Uint8Array(6))) + '9';
const salt = crypto.getRandomValues(new Uint8Array(16));
const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(temp), 'PBKDF2', false, ['deriveBits']);
const hash = b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256));
const val = JSON.stringify({ name, salt: b64u(salt), hash, must: true });
console.log(`\nUser: ${email.toLowerCase()}\nTemporary password: ${temp}   (they must change it at first sign-in)\n\nRun:\nnpx wrangler kv key put --binding USERS "user:${email.toLowerCase()}" '${val}' --remote\n(older wrangler: kv:key put)\n`);
