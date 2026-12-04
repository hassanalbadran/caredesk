import test from 'node:test'; import assert from 'node:assert'; import crypto from 'node:crypto';
import { hmacOk } from '../src/index.js';
test('plane signature', async () => {
  const body = '{"event":"issue"}'; const sig = crypto.createHmac('sha256', 'sec').update(body).digest('hex');
  assert.ok(await hmacOk('sec', body, sig)); assert.ok(!await hmacOk('sec', body + ' ', sig)); assert.ok(!await hmacOk('x', body, sig)); assert.ok(!await hmacOk('sec', body, null));
});
