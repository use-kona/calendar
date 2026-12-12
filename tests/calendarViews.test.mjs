import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, Fragment } from 'react';
import { renderToString } from 'react-dom/server';
import { server } from './calendarServer.mjs';

const { KonaCalendar } = await server.ssrLoadModule('/src/KonaCalendar.tsx');
const { DailyView, MonthlyView, KonaCalendarDaysCount } =
  await server.ssrLoadModule('/src/CalendarViews.tsx');
const { monthWeekEvents, withMoveSources } = await server.ssrLoadModule('/src/views/monthWeekEvents.ts');

function renderCalendar(view, ...children) {
  return renderToString(
    createElement(KonaCalendar, { view, date: '2026-12-09', onDateChange() {} }, ...children),
  );
}

test('view declarations support fragments, explicit selection and first-view fallback', () => {
  const children = createElement(
    Fragment,
    null,
    createElement(MonthlyView),
    createElement(DailyView, { daysCount: KonaCalendarDaysCount.WorkWeek }),
  );
  assert.match(renderCalendar('Day', children), /data-view="Day"/);
  assert.match(renderCalendar(undefined, children), /data-view="Month"/);
  assert.match(renderCalendar('Month', createElement(DailyView)), /data-view="Day"/);
  assert.doesNotMatch(renderCalendar('Day'), /data-view=/);
});

test('invalid view declarations are rejected before rendering', () => {
  assert.throws(
    () => renderCalendar('Day', createElement(DailyView), createElement(DailyView)),
    /more than once/,
  );
  assert.throws(
    () => renderCalendar('Day', createElement(DailyView, { daysCount: 5 })),
    /KonaCalendarDaysCount/,
  );
  assert.throws(() => renderCalendar('Month', createElement('section')), /DailyView or MonthlyView/);
});

test('month move previews retain drag sources without adding to overflow counts', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-09'];
  const source = { id: 'travel', title: 'Travel', startDate: days[0], endDate: days[1] };
  const destination = { ...source, startDate: days[1], endDate: days[2] };
  const original = monthWeekEvents(days, [source], []);
  const projected = monthWeekEvents(days, [destination], []);
  const moves = new Map([[source.id, destination]]);
  const from = withMoveSources(original[0], projected[0], moves);
  const to = withMoveSources(original[1], projected[1], moves);
  assert.equal(from.allDayBlocks[0].span.event, source);
  assert.equal(from.hiddenCount, 0);
  assert.equal(to.allDayBlocks[0].span.event, destination);
  assert.deepEqual(to.events, [destination]);
});
