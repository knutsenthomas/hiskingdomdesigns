import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('every response gets the security headers before any redirect', () => {
  const first = config.routes[0];
  assert.equal(first.src, '/(.*)');
  assert.equal(first.continue, true);
  assert.equal(first.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(first.headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.match(first.headers['Content-Security-Policy'], /frame-ancestors 'self' https:\/\/hub\.tk-design\.no/);
  assert.doesNotMatch(first.headers['Permissions-Policy'], /payment/);
});
