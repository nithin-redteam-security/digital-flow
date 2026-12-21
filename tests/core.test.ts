import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, createSessionToken, verifySessionToken } from '../lib/auth';
import { normalizeEvent } from '../lib/services';

test('password hashing: scrypt verify accepts correct, rejects wrong', () => {
  const h = hashPassword('DigitalFlow@123');
  assert.ok(h.startsWith('scrypt:'));
  assert.equal(verifyPassword('DigitalFlow@123', h), true);
  assert.equal(verifyPassword('wrong-password', h), false);
  assert.equal(verifyPassword('x', 'garbage'), false);
});
test('session token: roundtrip, tamper and expiry rejected', () => {
  const t = createSessionToken({ sub: 'u1', email: 'a@b.c', role: 'admin', name: 'A' });
  assert.equal(verifySessionToken(t)?.sub, 'u1');
  assert.equal(verifySessionToken(t.slice(0, -2) + 'zz'), null);
  assert.equal(verifySessionToken(createSessionToken({ sub: 'u1', email: '', role: 'viewer', name: '' }, -10)), null);
  assert.equal(verifySessionToken(undefined), null);
});
test('event normalization: observed, sanitized, unknown type coerced', () => {
  const e = normalizeEvent({ type: 'bogus', title: 'x'.repeat(500) }, 'test');
  assert.equal(e.type, 'system');
  assert.equal(e.verificationStatus, 'observed');
  assert.ok(e.title.length <= 160);
  const e2 = normalizeEvent({ type: 'email', application: 'Gmail', timestamp: '2026-01-01T00:00:00Z' }, 'gmail-api');
  assert.equal(e2.createdAt, '2026-01-01T00:00:00.000Z');
});
