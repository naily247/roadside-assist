/**
 * Local end-to-end smoke: run only against a disposable seeded demo database.
 * Requires DEMO_ADMIN_PASSWORD and DEMO_VENDOR_PASSWORD in shell or backend/.env.
 * Creates a synthetic provider and cancelled booking. Do not run against real data.
 */
import { randomBytes } from 'node:crypto';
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
let v = (await request('/vendors/me', { cookie: vendor })).data.vendor;
assert.equal(v.verification, 'PENDING');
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
await request('/admin/vendors/' + v.id + '/account', {
  method: 'PATCH',
  cookie: admin,
  body: { status: 'INACTIVE', reason: 'Synthetic test cleanup' },
});
assert.ok(!(await request(q)).data.providers.some((p) => p.vendorId === v.id));
await request('/auth/logout', { method: 'POST', cookie: admin, status: 204 });
await request('/admin/summary', { cookie: admin, status: 401 });
console.log(
  'PASS guest key, recovery, idempotency, admin confirmation, capacity, restricted vendor view, cancellation, deactivation, logout',
);
console.log('Smoke workflow completed.');
