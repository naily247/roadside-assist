import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash, token, reference } from '../src/lib/crypto.js';
import { registration, coordinates, phone } from '../src/lib/validation.js';
import { z } from 'zod';

test('session tokens have 256 bits of entropy and hashes are stable', () => {
  const a = token(),
    b = token();
  assert.equal(Buffer.from(a, 'base64url').length, 32);
  assert.notEqual(a, b);
  assert.equal(hash(a), hash(a));
  assert.notEqual(hash(a), hash(b));
});
test('booking reference is separate from access key', () => {
  assert.match(reference(), /^RA-[0-9A-F]{12}$/);
});
test('registration normalisation detects formatting duplicates', () => {
  assert.equal(registration.parse(' PV-1234 '), registration.parse('pv 1234'));
});
test('location rejects out-of-range coordinates', () => {
  const schema = z.object(coordinates);
  assert.equal(schema.safeParse({ latitude: 91, longitude: 80 }).success, false);
  assert.equal(schema.safeParse({ latitude: 7.29, longitude: 80.63 }).success, true);
});
test('phone validation rejects empty values and unsupported text', () => {
  assert.equal(phone.safeParse('').success, false);
  assert.equal(phone.safeParse('not a phone').success, false);
  assert.equal(phone.safeParse('+94 77 123 4567').success, true);
});
