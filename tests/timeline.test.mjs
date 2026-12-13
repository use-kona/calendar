import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server } from './calendarServer.mjs';

const { timelineEvents, timelinePeriods } = await server.ssrLoadModule('/src/views/timelinePeriods.ts');

test('Timeline rows contain only non-empty all-day occurrences, ordered by start', () => {
  const first = { id: 'one', startDate: '2026-12-01', endDate: '2026-12-15' };
  const second = { id: 'two', startDate: '2026-12-03', endDate: '2026-12-04' };
  const events = Object.freeze([
    second,
    { id: 'timed', startDateTime: new Date(2026, 11, 1), endDateTime: new Date(2026, 11, 5) },
    { id: 'empty', startDate: '2026-12-03', endDate: '2026-12-03' },
    first,
  ]);

  assert.deepEqual(timelineEvents(events), [first, second]);
});

test('one-day bars use exclusive ends at each zoom', () => {
  for (const [zoom, days] of [
    ['days', 1],
    ['weeks', 7],
    ['quarters', 7],
    ['months', 31],
  ]) {
    const { position } = timelinePeriods(zoom, 1);
    const width = position('2027-01-01') - position('2026-12-31');
    assert.ok(Math.abs(width - 1 / days) < 1e-10);
  }
});

test('week columns respect the configured first weekday across year boundaries', () => {
  const monday = timelinePeriods('weeks', 1);
  const sunday = timelinePeriods('weeks', 0);
  assert.deepEqual(monday.range(monday.indexOf('2027-01-01')), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(sunday.range(sunday.indexOf('2027-01-01')), { start: '2026-12-27', end: '2027-01-02' });
});

test('month columns use calendar boundaries and interpolate across leap February', () => {
  const { position, range, indexOf } = timelinePeriods('months', 1);
  const feb = indexOf('2028-02-29');
  assert.deepEqual(range(feb), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(range(feb - 12), { start: '2027-02-01', end: '2027-02-28' });
  assert.equal(position('2028-02-29'), feb + 28 / 29);
  assert.equal(position('2028-03-01'), feb + 1);
  assert.equal(position('2028-03-02'), feb + 1 + 1 / 31);
});

test('day groups follow the configured week boundary and number weeks across New Year', () => {
  const sunday = timelinePeriods('days', 0);
  assert.equal(sunday.groupStart('2027-01-02'), '2026-12-27');
  assert.match(sunday.groupLabel('2026-12-27', 'en'), /^W1 .*Dec 27.*Jan 2/);
  assert.equal(sunday.groupLabel('2027-01-03', 'en', true), 'W2');

  const monday = timelinePeriods('days', 1);
  assert.equal(monday.groupStart('2027-01-02'), '2026-12-28');
  assert.equal(monday.groupLabel('2026-12-28', 'en', true), 'W53');
  assert.equal(monday.groupLabel('2027-01-04', 'en', true), 'W1');
});

test('quarter zoom groups weekly ticks by their starting month', () => {
  const periods = timelinePeriods('quarters', 0);
  const dec = periods.indexOf('2027-01-01');
  assert.deepEqual(periods.range(dec), { start: '2026-12-27', end: '2027-01-02' });
  assert.equal(periods.groupStart(periods.range(dec).start), '2026-12-01');
  assert.equal(periods.groupStart(periods.range(dec + 1).start), '2027-01-01');
  assert.equal(periods.groupLabel('2027-01-01', 'en'), 'January 2027');
  assert.ok(periods.width < timelinePeriods('weeks', 0).width);
});

test('month groups and quarter navigation use calendar boundaries', async () => {
  const { quarterStart, quarterLabel } = await server.ssrLoadModule('/src/views/timelinePeriods.ts');
  const months = timelinePeriods('months', 1);
  assert.equal(quarterStart('2028-02-29'), '2028-01-01');
  assert.equal(months.groupStart('2028-03-01'), '2028-01-01');
  assert.equal(months.groupLabel('2028-04-01', 'en'), 'Q2 2028');
  assert.equal(quarterLabel('2026-12-31'), 'Q4 2026');
  assert.equal(quarterLabel('2027-01-01'), 'Q1 2027');
});

test('shortcuts appear only when the entire bar is outside the visible time span', async () => {
  const { timelineDirection } = await server.ssrLoadModule('/src/views/useTimelineLabels.ts');
  assert.equal(timelineDirection(1, 2, 2, 4), 'left');
  assert.equal(timelineDirection(4, 5, 2, 4), 'right');
  assert.equal(timelineDirection(1, 2.1, 2, 4), undefined);
  assert.equal(timelineDirection(3.9, 5, 2, 4), undefined);
  assert.equal(timelineDirection(1, 5, 2, 4), undefined);
  assert.equal(timelineDirection(3.6, 3.8, 2, 3.5), 'right');
});

test('timeline titles fit the visible part of a bar or sit beside it', async () => {
  const { timelineLabel } = await server.ssrLoadModule('/src/views/useTimelineLabels.ts');
  assert.equal(timelineLabel(40, 120, 400, 50), 'inside');
  assert.equal(timelineLabel(40, 120, 400, 90), 'after');
  assert.equal(timelineLabel(320, 365, 400, 90), 'before');
  assert.equal(timelineLabel(-120, 40, 400, 90), 'after');
  assert.equal(timelineLabel(350, 600, 400, 90), 'before');
  assert.equal(timelineLabel(-120, 600, 400, 90), 'inside');
});

test('long titles use the largest space and fully hidden events use the shortcut', async () => {
  const { timelineLabel } = await server.ssrLoadModule('/src/views/useTimelineLabels.ts');
  assert.equal(timelineLabel(20, 40, 180, 300), 'after');
  assert.equal(timelineLabel(120, 160, 180, 300), 'before');
  assert.equal(timelineLabel(30, 150, 180, 300), 'inside');
  assert.equal(timelineLabel(-80, 0, 180, 300), 'left');
  assert.equal(timelineLabel(180, 250, 180, 300), 'right');
});
