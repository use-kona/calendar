import { test } from 'bun:test';
import assert from 'node:assert/strict';

import { createElement, Fragment } from 'react';
import { renderToString } from 'react-dom/server';

import {
  DailyView,
  KonaCalendarDaysCount,
  KonaCalendarTimelineZoom,
  MonthlyView,
  TimelineView,
} from '../src/CalendarViews.tsx';
import { KonaCalendar } from '../src/KonaCalendar.tsx';
import { monthWeekEvents, withMoveSources } from '../src/views/monthWeekEvents.ts';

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

test('hidden hours actions render beside each available toggle', () => {
  function renderDay(visibleHours) {
    return renderCalendar(
      'Day',
      createElement(DailyView, {
        visibleHours,
        renderHiddenHoursAction: ({ side, expanded }) =>
          createElement('button', null, `${side} ${expanded ? 'open' : 'closed'}`),
      }),
    );
  }

  const html = renderDay({ startMinute: 480, endMinute: 1200 });
  assert.match(html, /<\/button><button>earlier closed<\/button>/);
  assert.match(html, /<\/button><button>later closed<\/button>/);
  assert.doesNotMatch(renderDay({ startMinute: 0, endMinute: 1200 }), /earlier closed/);
  assert.doesNotMatch(renderDay(), /closed/);
});

test('Timeline is selectable with a daily default and a view-specific zoom', () => {
  assert.match(renderCalendar(undefined, createElement(TimelineView)), /data-zoom="days"/);
  for (const zoom of Object.values(KonaCalendarTimelineZoom)) {
    const html = renderCalendar('Timeline', createElement(DailyView), createElement(TimelineView, { zoom }));
    assert.match(html, /data-view="Timeline"/);
    assert.ok(html.includes(`data-zoom="${zoom}"`));
  }
  assert.throws(
    () => renderCalendar('Timeline', createElement(TimelineView, { zoom: 'years' })),
    /TimelineView zoom/,
  );
});

test('timeline row markers describe the event and keep the original title and fallback dot', () => {
  const dates = { startDate: '2026-12-09', endDate: '2026-12-10' };
  const events = [
    { ...dates, id: 'one', title: 'Release' },
    { ...dates, id: 'two', title: 'Review' },
  ];
  const html = renderToString(
    createElement(
      KonaCalendar,
      { view: 'Timeline', date: dates.startDate, events, onDateChange() {} },
      createElement(TimelineView, {
        getRowMarker: (event) =>
          event.id === 'one' ? { icon: createElement('svg'), label: 'In progress' } : undefined,
      }),
    ),
  );
  assert.match(html, /aria-label="[^"]*Release[^"]*, In progress"/);
  assert.match(html, /title="In progress"><svg/);
  assert.match(html, /class="kona-scheduler__timeline-title">Release<\/span>/);
  assert.match(html, /class="kona-scheduler__timeline-marker" aria-hidden="true"><\/span>/);
});

test('a timeline row keeps its marker, title link and detail separate from the date button', () => {
  const event = { id: 'one', title: 'Release', startDate: '2026-12-09', endDate: '2026-12-10' };
  const html = renderToString(
    createElement(
      KonaCalendar,
      { view: 'Timeline', date: event.startDate, events: [event], onDateChange() {} },
      createElement(TimelineView, {
        getRowMarker: () => ({ control: createElement('button', null, 'Change status') }),
        getRowLabel: ({ id, title }) => ({
          title: createElement('a', { href: `/goals/${id}` }, title),
          detail: createElement('span', null, '2/4'),
        }),
      }),
    ),
  );
  assert.match(html, /<button>Change status<\/button><\/div>/);
  assert.match(html, /class="kona-scheduler__timeline-title"><a href="\/goals\/one">Release<\/a>/);
  assert.match(html, /<button[^>]+aria-label="Show Release on timeline"/);
  assert.match(html, /<\/small><\/button><span>2\/4<\/span>/);
  assert.doesNotMatch(html, /aria-hidden="true"><button>Change status/);
});

test('timeline group headers can replace the toggle or keep the default for individual groups', () => {
  const dates = { startDate: '2026-12-09', endDate: '2026-12-10' };
  const events = ['one', 'two', 'other', 'ungrouped'].map((id) => ({ ...dates, id, title: id }));
  const headers = [];
  const html = renderToString(
    createElement(
      KonaCalendar,
      { view: 'Timeline', date: dates.startDate, events, onDateChange() {} },
      createElement(TimelineView, {
        getRowGroup: ({ id }) => {
          if (id === 'ungrouped') return;
          if (id === 'other') return { id: 'other', label: 'No project' };
          return { id: 'design', label: 'Design' };
        },
        renderGroupHeader: ({ group, count, expanded, onToggle }, defaultHeader) => {
          headers.push([group.id, count, expanded]);
          if (group.id === 'other') return defaultHeader;
          assert.equal(typeof onToggle, 'function');
          return createElement(
            'button',
            { 'aria-expanded': expanded, onClick: onToggle },
            `${group.label} (${count})`,
          );
        },
      }),
    ),
  );
  assert.deepEqual(headers, [
    ['design', 2, true],
    ['other', 1, true],
  ]);
  assert.match(html, /<button aria-expanded="true">Design \(2\)<\/button>/);
  assert.equal(html.match(/kona-scheduler__timeline-toggle/g)?.length, 1);
  assert.match(html, /No project<\/span><small>1<\/small>/);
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
  assert.throws(
    () => renderCalendar('Month', createElement('section')),
    /DailyView, MonthlyView or TimelineView/,
  );
});

test('month move previews retain drag sources without adding to overflow counts', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-09'];
  const source = { id: 'travel', title: 'Travel', startDate: days[0], endDate: days[1] };
  const destination = { ...source, startDate: days[1], endDate: days[2] };
  const original = monthWeekEvents(days, { allDay: [source], timed: [] });
  const projected = monthWeekEvents(days, { allDay: [destination], timed: [] });
  const moves = new Map([[source.id, destination]]);
  const from = withMoveSources(original[0], projected[0], moves);
  const to = withMoveSources(original[1], projected[1], moves);
  assert.equal(from.allDayBlocks[0].span.event, source);
  assert.equal(from.hiddenCount, 0);
  assert.equal(to.allDayBlocks[0].span.event, destination);
  assert.deepEqual(to.events, [destination]);
});
