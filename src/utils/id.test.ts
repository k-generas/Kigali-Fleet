import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUniqueId } from './id.ts';

const FIRESTORE_VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

test('generateUniqueId satisfies Firestore rules isValidId regex and length limits', () => {
  const prefixes = ['bk', 'veh', 'drv', 'cust', 'pay', 'asg', 'dn', 'de', 'eml', 'plan-custom', 'weird!@#prefix'];
  for (const prefix of prefixes) {
    const id = generateUniqueId(prefix);
    assert.ok(id.length > 0 && id.length <= 128, `ID length out of bounds for ${prefix}: ${id}`);
    assert.match(id, FIRESTORE_VALID_ID_REGEX, `ID failed isValidId regex for ${prefix}: ${id}`);
  }
});

test('generateUniqueId produces collision-free IDs across rapid bursts', () => {
  const seen = new Set<string>();
  const count = 2500;
  for (let i = 0; i < count; i++) {
    const id = generateUniqueId('bk');
    assert.equal(seen.has(id), false, `Duplicate ID generated: ${id}`);
    seen.add(id);
  }
  assert.equal(seen.size, count);
});
