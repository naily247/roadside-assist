import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directoryQuery, directoryOrder, directoryWhere, bothEvidence, eligibleOnlineBase, summarizeBases } from '../src/modules/admin/provider-directory.js';

test('provider directory validates bounded pagination and supported filters', () => {
  assert.equal(directoryQuery.parse({}).pageSize, 15);
  assert.throws(() => directoryQuery.parse({ pageSize: '51' }));
  assert.throws(() => directoryQuery.parse({ page: '0' }));
  assert.throws(() => directoryQuery.parse({ view: 'unsupported' }));
  assert.throws(() => directoryQuery.parse({ service: 'unsupported' }));
  assert.deepEqual(directoryOrder('name'), [{ name: 'asc' }, { id: 'asc' }]);
});
test('provider filters compose rather than overwrite verification and availability', () => {
  assert.deepEqual(directoryWhere(directoryQuery.parse({ view: 'pending', evidence: 'ready', availability: 'offline' })), {
    AND: [{ verification: 'PENDING' }, bothEvidence, { NOT: eligibleOnlineBase }],
  });
  const where = directoryWhere(directoryQuery.parse({ q: 'ABC%_123' }));
  assert.match(JSON.stringify(where), /ABC/);
  assert.match(JSON.stringify(where), /ABC123/);
});
test('only approved active providers with approved online bases contribute to capacity', () => {
  const branches = [
    { approved: true, availability: 'ONLINE', capacity: 3, reserved: 1 },
    { approved: true, availability: 'OFFLINE', capacity: 4, reserved: 0 },
    { approved: false, availability: 'ONLINE', capacity: 5, reserved: 0 },
  ];
  assert.deepEqual(summarizeBases({ verification: 'APPROVED', accountStatus: 'ACTIVE', branches }), { totalBases: 3, onlineBases: 1, capacity: 3, reserved: 1 });
  assert.deepEqual(summarizeBases({ verification: 'APPROVED', accountStatus: 'SUSPENDED', branches }), { totalBases: 3, onlineBases: 0, capacity: 0, reserved: 0 });
  assert.equal(summarizeBases({ verification: 'PENDING', accountStatus: 'ACTIVE', branches }).onlineBases, 0);
});
