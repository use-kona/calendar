import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { server } from './calendarServer.mjs';

const { calendarCellAtPoint, calendarDropSlot } = await server.ssrLoadModule(
  '/src/views/calendarDropTarget.ts',
);
const { externalDropDates } = await server.ssrLoadModule('/src/views/useExternalDrop.ts');
const { monthWeekEvents } = await server.ssrLoadModule('/src/views/monthWeekEvents.ts');
const { CalendarDragProvider, useCalendarDraggable } = await server.ssrLoadModule('/src/CalendarDrag.tsx');
const { KonaCalendar } = await server.ssrLoadModule('/src/KonaCalendar.tsx');
const { DailyView } = await server.ssrLoadModule('/src/CalendarViews.tsx');

function cell(surface = 'time', startMinute = 480, endMinute = 1200) {
  return {
    dataset: {
      konaDropDay: '2026-12-09',
      konaDropSurface: surface,
      konaStartMinute: String(startMinute),
      konaEndMinute: String(endMinute),
    },
    getBoundingClientRect: () => ({ top: 100, left: 0, right: 100, bottom: 820, width: 100, height: 720 }),
  };
}

test('time-grid starts snap to the same quarter-hour slots as internal event moves', () => {
  assert.equal(calendarDropSlot(cell(), 100 + 127).minute, 600);
  assert.equal(calendarDropSlot(cell(), 100 + 128).minute, 615);
});

test('partial visible hours and midnight never produce starts outside the grid', () => {
  assert.equal(calendarDropSlot(cell('time', 490, 1030), -100).minute, 495);
  assert.equal(calendarDropSlot(cell('time', 490, 1030), 2000).minute, 1020);
  assert.equal(calendarDropSlot(cell('time', 0, 1440), 2000).minute, 1425);
  assert.equal(calendarDropSlot(cell('time', 481, 489), 105), undefined);
});

test('internal move grip and clipped-start offsets remain part of the shared placement calculation', () => {
  assert.equal(calendarDropSlot(cell(), 250, 30, 60).minute, 540);
});

test('outside hits cannot resolve a drop through an unrelated overlay', () => {
  const outside = {};
  const viewport = { ownerDocument: { elementFromPoint: () => outside }, contains: () => false };
  assert.equal(calendarCellAtPoint(viewport, 10, 10), undefined);
});

test('timed drops preserve task duration, including across midnight', () => {
  const slot = calendarDropSlot(cell('time', 0, 1440), 820);
  const dates = externalDropDates(slot, { id: 'task', title: 'Release notes', durationMinutes: 45 });
  assert.equal(dates.startDateTime.getHours(), 23);
  assert.equal(dates.startDateTime.getMinutes(), 45);
  assert.equal(+dates.endDateTime - +dates.startDateTime, 45 * 60_000);
  assert.equal(dates.endDateTime.getDate(), 10);
});

test('missing or invalid task durations use 30 minutes', () => {
  for (const durationMinutes of [undefined, 0, -15, NaN, Infinity]) {
    const dates = externalDropDates(calendarDropSlot(cell(), 100), {
      id: 'task',
      title: 'Task',
      durationMinutes,
    });
    assert.equal(+dates.endDateTime - +dates.startDateTime, 30 * 60_000);
  }
});

test('all-day and month drops use a one-day range with an exclusive end', () => {
  for (const surface of ['all-day', 'month']) {
    assert.deepEqual(
      externalDropDates(calendarDropSlot(cell(surface), 100), {
        id: 'task',
        title: 'Task',
        durationMinutes: 45,
      }),
      {
        startDate: '2026-12-09',
        endDate: '2026-12-10',
      },
    );
  }
});

test('the external preview remains visible in a month cell full of spanning events', () => {
  const days = [
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
  ];
  const busy = Array.from({ length: 5 }, (_, i) => ({
    id: `busy-${i}`,
    title: 'Busy',
    startDate: days[0],
    endDate: '2026-12-14',
  }));
  const preview = { id: 'preview', title: 'Task', startDate: days[2], endDate: days[3] };
  const cells = monthWeekEvents(days, [...busy, preview], [], undefined, preview.id);
  const block = cells[2].allDayBlocks.find((block) => block.span.id === preview.id);
  assert.equal(block.row, 0);
  assert.equal(block.preview, true);
  assert.equal(cells[2].hiddenCount, 4);
});

test('existing calendars render without a drag provider, and external drop opt-in needs one', () => {
  const props = { date: '2026-12-09', onDateChange() {}, children: createElement(DailyView) };
  assert.match(renderToString(createElement(KonaCalendar, props)), /kona-scheduler/);
  assert.throws(
    () => renderToString(createElement(KonaCalendar, { ...props, onExternalDrop() {} })),
    /CalendarDragProvider/,
  );
  assert.match(
    renderToString(
      createElement(
        CalendarDragProvider,
        null,
        createElement(KonaCalendar, { ...props, onExternalDrop() {} }),
      ),
    ),
    /kona-scheduler/,
  );
});

test('task sources render accessibly on the server and require their scoped provider', () => {
  function Source() {
    const { dragProps } = useCalendarDraggable({ id: 'task', title: 'Task' });
    return createElement('button', dragProps, 'Task');
  }
  assert.throws(() => renderToString(createElement(Source)), /CalendarDragProvider/);
  const html = renderToString(createElement(CalendarDragProvider, null, createElement(Source)));
  assert.match(html, /data-kona-external-draggable/);
  assert.match(html, /aria-description/);
});
