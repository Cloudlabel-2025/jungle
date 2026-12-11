import test from 'node:test';
import assert from 'node:assert/strict';
import { localParts } from '../lib/day-one-rules.js';
import { ist } from '../lib/rules.js';
import { day, working } from '../lib/pilot-calendar.js';
import { dateTimeFormat } from '../lib/date-time-format.js';

test('reused timezone formatters preserve midnight, leap-day and DST boundaries across interleaved cohorts', () => {
  for (const [instant, zone, expectedDay, expectedTime] of [
    ['2026-12-11T18:29:59Z', 'Asia/Kolkata', '2026-12-11', '23:59'],
    ['2026-12-11T18:30:00Z', 'Asia/Kolkata', '2026-12-12', '00:00'],
    ['2024-02-29T23:59:00Z', 'UTC', '2024-02-29', '23:59'],
    ['2026-03-08T06:59:00Z', 'America/New_York', '2026-03-08', '01:59'],
    ['2026-03-08T07:00:00Z', 'America/New_York', '2026-03-08', '03:00'],
    ['2026-11-01T05:30:00Z', 'America/New_York', '2026-11-01', '01:30'],
    ['2026-11-01T06:30:00Z', 'America/New_York', '2026-11-01', '01:30'],
  ]) {
    for (let repeat = 0; repeat < 2; repeat++) {
      const parts = localParts(instant, zone);
      assert.equal(parts.day, expectedDay); assert.equal(parts.time, expectedTime);
      assert.equal(day(instant, { timeZone: zone }), expectedDay);
    }
  }
  assert.deepEqual(ist(new Date('2026-12-11T18:30:07Z')), { day: '2026-12-12', minutes: 0, seconds: 7 });
  assert.throws(() => localParts(new Date(), 'Invalid/Zone'), RangeError);
});

test('formatter reuse never caches working-calendar policies or date values', () => {
  const calendar = { timeZone: 'UTC', weekdays: [1, 2, 3, 4, 5], holidays: [], startMinute: 540 };
  assert.equal(working('2026-12-11T09:00:00Z', calendar), true);
  assert.equal(working('2026-12-11T17:00:00Z', calendar), false);
  calendar.holidays.push('2026-12-11');
  assert.equal(working('2026-12-11T09:00:00Z', calendar), false);
  assert.throws(() => dateTimeFormat('en', { timeZone: 'Invalid/Zone' }), RangeError);
});
