import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportingDate, reportingDayStart, reportingDays } from '../src/modules/admin/reporting.js';

test('Sri Lankan reporting dates switch at local midnight, not UTC midnight', () => {
  assert.equal(reportingDate(new Date('2026-12-29T18:29:59Z')), '2026-12-29');
  assert.equal(reportingDate(new Date('2026-12-29T18:30:00Z')), '2026-12-30');
  assert.equal(reportingDayStart('2026-12-30').toISOString(), '2026-12-29T18:30:00.000Z');
});

test('reporting days are contiguous and end on the current local day', () => {
  const days = reportingDays(7, new Date('2026-12-29T22:30:00Z'));
  assert.equal(days.length, 7);
  assert.equal(days[0]!.date, '2026-12-24');
  assert.equal(days[6]!.date, '2026-12-30');
  assert.equal(days[5]!.end.getTime(), days[6]!.start.getTime());
});
