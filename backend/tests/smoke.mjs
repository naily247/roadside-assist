/**
 * Local end-to-end smoke: run only against a disposable seeded demo database.
 * Requires DEMO_ADMIN_PASSWORD and DEMO_VENDOR_PASSWORD in shell or backend/.env.
 * Creates a synthetic provider and cancelled booking. Do not run against real data.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const base = process.env.SMOKE_API_URL || 'http://127.0.0.1:4000/api';
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:5173';
const adminEmail = process.env.DEMO_ADMIN_EMAIL || 'admin@roadside.test';
const adminPassword = process.env.DEMO_ADMIN_PASSWORD,
  vendorPassword = process.env.DEMO_VENDOR_PASSWORD;
if (!adminPassword || !vendorPassword) throw new Error('Set demo passwords before smoke testing.');
async function request(
  path,
  { method = 'GET', body, cookie, key, status = 200, originOverride = origin } = {},
) {
  const headers = { Origin: originOverride };
  if (cookie) headers.Cookie = cookie;
  if (key) headers['X-Guest-Key'] = key;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, {
    method,
    headers,
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  assert.equal(res.status, status, method + ' ' + path + ' ' + text.slice(0, 500));
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
const health = await request('/health');
assert.equal(health.data.demo, true, 'Smoke only runs in demo mode.');
await request('/admin/summary', { status: 401 });
await request('/admin/dashboard', { status: 401 });
await request('/admin/vendors', { status: 401 });
await request('/auth/login', {
  method: 'POST',
  body: { email: adminEmail, password: 'IncorrectPass123!' },
  status: 401,
});
await request('/auth/login', {
  method: 'POST',
  body: { email: adminEmail, password: adminPassword },
  status: 403,
  originOverride: 'http://invalid.test',
});
const admin = (
  await request('/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: adminPassword },
  })
).cookie;
assert.ok(admin);
console.log('PASS authentication, unauthenticated access and origin restriction');
const sid = randomBytes(4).toString('hex');
const apply = {
  ownerName: 'Synthetic Test Owner',
  email: 'smoke-' + sid + '@roadside.test',
  password: vendorPassword,
  name: 'Smoke Provider ' + sid,
  registrationNo: 'TEST-' + sid,
  phone: '0000000000',
  address: 'Synthetic base near test point',
  latitude: 7.1,
  longitude: 80.1,
  coverageKm: 2,
  capacity: 1,
  services: ['BATTERY'],
  vehicleTypes: ['CAR'],
  attestation: true,
};
await request('/vendors/apply', { method: 'POST', body: apply, status: 201 });
await request('/vendors/apply', {
  method: 'POST',
  body: {
    ...apply,
    email: 'dup-' + sid + '@roadside.test',
    registrationNo: apply.registrationNo.toUpperCase().replace('-', ' '),
  },
  status: 409,
});
const vendor = (
  await request('/auth/login', {
    method: 'POST',
    body: { email: apply.email, password: vendorPassword },
  })
).cookie;
const other = (
  await request('/auth/login', {
    method: 'POST',
    body: { email: 'central@roadside.test', password: vendorPassword },
  })
).cookie;
await request('/admin/summary', { cookie: vendor, status: 403 });
await request('/admin/dashboard', { cookie: vendor, status: 403 });
let v = (await request('/vendors/me', { cookie: vendor })).data.vendor;
assert.equal(v.verification, 'PENDING');
const providerPath = '/admin/vendors/' + v.id;
const directoryPath = '/admin/vendors?q=' + encodeURIComponent(apply.name);
await request('/admin/vendors', { cookie: vendor, status: 403 });
await request(providerPath, { cookie: vendor, status: 403 });
await request('/admin/vendors/' + randomUUID(), { cookie: admin, status: 404 });
await request('/admin/vendors?pageSize=51', { cookie: admin, status: 400 });
const pendingDirectory = (await request(directoryPath + '&view=pending&evidence=missing&pageSize=1', { cookie: admin })).data;
assert.equal(pendingDirectory.total, 1);
assert.equal(pendingDirectory.vendors[0].id, v.id);
assert.equal(pendingDirectory.vendors[0].onlineBases, 0);
assert.equal(pendingDirectory.vendors[0].evidenceTypes.length, 0);
assert.ok(!('owner' in pendingDirectory.vendors[0]) && !('evidence' in pendingDirectory.vendors[0]));
assert.equal(pendingDirectory.summary.all, pendingDirectory.summary.pending + pendingDirectory.summary.active + pendingDirectory.summary.restricted + pendingDirectory.summary.rejected);
assert.equal((await request(directoryPath + '&view=pending&evidence=ready', { cookie: admin })).data.total, 0);
const pendingProfile = (await request(providerPath, { cookie: admin })).data;
assert.equal(pendingProfile.vendor.owner.email, apply.email);
assert.ok(!('passwordHash' in pendingProfile.vendor.owner));
await request(providerPath + '/account', { method: 'PATCH', cookie: admin, body: { status: 'SUSPENDED', reason: 'Pending review test' }, status: 409 });
await request('/vendors/me/availability', {
  method: 'PATCH',
  cookie: vendor,
  body: { branchId: v.branches[0].id, availability: 'ONLINE' },
  status: 409,
});
await request('/admin/vendors/' + v.id + '/review', {
  method: 'POST',
  cookie: admin,
  body: { decision: 'APPROVED', reason: 'Synthetic review', evidenceReviewed: true },
  status: 409,
});
const q = '/providers?latitude=7.1&longitude=80.1&service=BATTERY&vehicleType=CAR';
assert.ok(!(await request(q)).data.providers.some((p) => p.vendorId === v.id));
for (const type of ['IDENTITY', 'BUSINESS_REGISTRATION']) {
  const form = new FormData();
  form.set('type', type);
  form.set(
    'file',
    new Blob(['%PDF-1.4\n% synthetic example only\n%%EOF'], { type: 'application/pdf' }),
    'sample.pdf',
  );
  await request('/vendors/me/evidence', {
    method: 'POST',
    cookie: vendor,
    body: form,
    status: 201,
  });
}
v = (await request('/vendors/me', { cookie: vendor })).data.vendor;
await request('/vendors/evidence/' + v.evidence[0].id, { cookie: other, status: 404 });
await request('/vendors/evidence/' + v.evidence[0].id, { cookie: admin });
const ready = (await request(directoryPath + '&view=pending&evidence=ready', { cookie: admin })).data;
assert.equal(ready.total, 1);
assert.equal(ready.vendors[0].evidenceTypes.length, 2);
assert.ok(ready.summary.readyToReview >= 1);
const documentProfile = (await request(providerPath, { cookie: admin })).data;
assert.equal(documentProfile.vendor.evidence.length, 2);
assert.ok(documentProfile.vendor.evidence.every((file) => !('storageKey' in file)));
assert.ok(documentProfile.history.some((event) => event.action === 'EVIDENCE_ACCESSED'));
await request(providerPath + '/review', { method: 'POST', cookie: admin, body: { decision: 'APPROVED', reason: 'Missing attestation test', evidenceReviewed: false }, status: 409 });
await request('/admin/vendors/' + v.id + '/review', {
  method: 'POST',
  cookie: admin,
  body: { decision: 'APPROVED', reason: 'Reviewed synthetic evidence', evidenceReviewed: true },
});
await request('/vendors/me/availability', {
  method: 'PATCH',
  cookie: vendor,
  body: { branchId: v.branches[0].id, availability: 'ONLINE' },
});
const activeDirectory = (await request(directoryPath + '&view=active&availability=online&service=BATTERY', { cookie: admin })).data;
assert.equal(activeDirectory.total, 1);
assert.equal(activeDirectory.vendors[0].capacity, 1);
assert.equal(activeDirectory.vendors[0].reserved, 0);
assert.equal((await request(directoryPath + '&service=TOWING', { cookie: admin })).data.total, 0);
const approvedProfile = (await request(providerPath, { cookie: admin })).data;
assert.equal(approvedProfile.vendor.verification, 'APPROVED');
assert.ok(approvedProfile.reviewerName);
assert.ok(approvedProfile.history.some((event) => event.action === 'VENDOR_REVIEWED' && event.decision === 'APPROVED'));
const match = (await request(q)).data.providers.find((p) => p.vendorId === v.id);
assert.ok(match);
assert.ok(
  !(
    await request('/providers?latitude=8.1&longitude=80.1&service=BATTERY&vehicleType=CAR')
  ).data.providers.some((p) => p.vendorId === v.id),
);
assert.ok(
  !(await request(q.replace('vehicleType=CAR', 'vehicleType=VAN'))).data.providers.some(
    (p) => p.vendorId === v.id,
  ),
);
console.log(
  'PASS provider application, duplicate registration, private evidence, approval, availability, spatial/vehicle filtering',
);
const key = randomBytes(32).toString('hex');
const details = {
  name: 'Synthetic Guest',
  phone: '0000000000',
  vehicleType: 'CAR',
  service: 'BATTERY',
  latitude: 7.1,
  longitude: 80.1,
  branchId: match.branchId,
  locationConfirmed: true,
  termsAccepted: true,
};
await request('/bookings', { method: 'POST', body: details, status: 401 });
const book = (await request('/bookings', { method: 'POST', body: details, key, status: 201 })).data
  .booking;
const replay = (await request('/bookings', { method: 'POST', body: details, key })).data;
assert.equal(replay.booking.reference, book.reference);
assert.equal(replay.replay, true);
await request('/bookings', {
  method: 'POST',
  body: { ...details, name: 'Changed Name' },
  key,
  status: 409,
});
await request('/bookings/guest/' + book.reference, {
  key: randomBytes(32).toString('hex'),
  status: 404,
});
assert.equal((await request('/bookings/guest', { key })).data.booking.reference, book.reference);
const list = (await request('/admin/bookings?status=REQUESTED', { cookie: admin })).data.bookings;
const id = list.find((b) => b.reference === book.reference).id;
await request('/admin/bookings/' + id + '/confirm', {
  method: 'POST',
  cookie: admin,
  body: { reason: 'Valid synthetic request' },
});
assert.equal(
  (await request('/bookings/guest/' + book.reference, { key })).data.booking.status,
  'CONFIRMED',
);
assert.ok(!(await request(q)).data.providers.some((p) => p.vendorId === v.id), 'At capacity');
await request('/admin/bookings/' + id + '/confirm', {
  method: 'POST',
  cookie: admin,
  body: { reason: 'Duplicate confirmation' },
  status: 409,
});
await request('/admin/vendors/' + v.id + '/account', {
  method: 'PATCH',
  cookie: admin,
  body: { status: 'INACTIVE', reason: 'Attempt with confirmed booking' },
  status: 409,
});
await request(providerPath + '/account', { method: 'PATCH', cookie: admin, body: { status: 'SUSPENDED', reason: 'Confirmed booking protection test' }, status: 409 });
const confirmedProfile = (await request(providerPath, { cookie: admin })).data;
assert.equal(confirmedProfile.bookings.confirmed, 1);
assert.equal(confirmedProfile.reserved, 1);
const jobs = (await request('/vendors/me/bookings', { cookie: vendor })).data.bookings;
assert.ok(jobs.find((b) => b.reference === book.reference));
assert.ok(!('phone' in jobs[0]));
await request('/bookings/guest/' + book.reference + '/cancel', { method: 'POST', key });
await request('/bookings/guest/' + book.reference + '/cancel', { method: 'POST', key });
assert.equal(
  (await request('/bookings/guest/' + book.reference, { key })).data.booking.status,
  'CANCELLED',
);
assert.ok(
  (await request(q)).data.providers.some((p) => p.vendorId === v.id),
  'Capacity released',
);
await request(providerPath + '/account', {
  method: 'PATCH', cookie: admin, body: { status: 'SUSPENDED', reason: 'Synthetic suspension test' },
});
const restricted = (await request(directoryPath + '&view=restricted&availability=offline', { cookie: admin })).data;
assert.equal(restricted.total, 1);
assert.equal(restricted.vendors[0].accountStatus, 'SUSPENDED');
assert.equal(restricted.vendors[0].onlineBases, 0);
assert.ok(!(await request(q)).data.providers.some((p) => p.vendorId === v.id));
await request(providerPath + '/account', {
  method: 'PATCH', cookie: admin, body: { status: 'ACTIVE', reason: 'Synthetic reactivation test' },
});
const restored = (await request(providerPath, { cookie: admin })).data;
assert.equal(restored.vendor.accountStatus, 'ACTIVE');
assert.equal(restored.onlineBases, 0, 'Reactivation must not turn bases online');
await request(providerPath + '/account', {
  method: 'PATCH', cookie: admin, body: { status: 'INACTIVE', reason: 'Synthetic test cleanup' },
});
const restrictedProfile = (await request(providerPath, { cookie: admin })).data;
assert.equal(restrictedProfile.bookings.cancelled, 1);
assert.ok(restrictedProfile.history.some((event) => event.action === 'VENDOR_ACCOUNT_CHANGED' && event.to === 'SUSPENDED'));
console.log('PASS provider directory filtering, privacy, profile history, suspension and reactivation');
assert.ok(!(await request(q)).data.providers.some((p) => p.vendorId === v.id));
const overview = (await request('/admin/dashboard', { cookie: admin })).data;
assert.equal(overview.daily.length, 7);
assert.equal(overview.timeZone, 'Asia/Colombo');
const periodTotal = overview.period.requested + overview.period.confirmed + overview.period.cancelled;
assert.equal(overview.daily.reduce((sum, day) => sum + day.count, 0), periodTotal);
assert.equal(overview.serviceDemand.reduce((sum, row) => sum + row.count, 0), periodTotal);
assert.equal(overview.providerStates.active, overview.activeVendors);
assert.equal((await request('/admin/dashboard?days=14', { cookie: admin })).data.daily.length, 14);
assert.equal((await request('/admin/dashboard?days=30', { cookie: admin })).data.daily.length, 30);
await request('/admin/dashboard?days=8', { cookie: admin, status: 400 });
assert.ok(overview.capacity >= overview.reserved);
assert.ok(overview.cancelled >= 1);
assert.ok(overview.activity.some((entry) => entry.action === 'BOOKING_CONFIRMED' && entry.entityId === id && entry.recordLabel === book.reference));
assert.ok(overview.activity.every((entry) => !('details' in entry) && !('actorId' in entry)));
console.log('PASS dashboard aggregates, audit projection and administrator-only access');
await request('/auth/logout', { method: 'POST', cookie: admin, status: 204 });
await request('/admin/summary', { cookie: admin, status: 401 });
console.log(
  'PASS guest key, recovery, idempotency, admin confirmation, capacity, restricted vendor view, cancellation, deactivation, logout',
);
console.log('Smoke workflow completed.');
