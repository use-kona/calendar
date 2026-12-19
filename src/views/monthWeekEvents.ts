import type { ISODate } from '@ui-sdk/core/date';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import { eventsOnDay } from './eventDates.js';
import type { AllDayEventDates, AllDayResizePreview } from './eventDates.js';

export const monthEventRows = 3;
export type AllDayEvent = KonaCalendarEvent & AllDayEventDates;

type AllDaySpan = { id: string; start: number; end: number; event: AllDayEvent };
type AllDayBlock = { span: AllDaySpan; end: number; row: number; preview: boolean; source: boolean };

export function monthWeekEvents(
  days: (ISODate | undefined)[],
  allDayEvents: readonly AllDayEvent[],
  timedEvents: readonly KonaCalendarEvent[],
  resizePreview?: AllDayResizePreview,
  priorityId?: string,
) {
  const committed = allDayEvents
    .flatMap((event) => monthSpan(days, event, event))
    .sort(
      (a, b) =>
        Number(b.id === priorityId) - Number(a.id === priorityId) || a.start - b.start || b.end - a.end,
    );
  const timedByDay = days.map((day) => (day ? eventsOnDay(timedEvents, day) : []));
  const original = placeEvents(
    committed,
    timedByDay,
    committed.find((span) => span.id === priorityId),
  );

  const resizing = allDayEvents.find((event) => event.id === resizePreview?.id);
  if (!resizing || !resizePreview) return original;

  const draft = monthSpan(days, resizing, resizePreview.dates)[0];
  const spans = committed.filter((span) => span.event !== resizing);
  if (draft) spans.unshift(draft);
  const preview = placeEvents(spans, timedByDay, draft);
  return preview.map((cell, column) => {
    // Keep the original fragment mounted until its pointer drag ends.
    const sources = original[column].allDayBlocks.filter(({ span }) => span.event === resizing);
    return {
      ...cell,
      allDayBlocks: [...cell.allDayBlocks, ...sources.map((block) => ({ ...block, source: true }))],
    };
  });
}

function placeEvents(spans: AllDaySpan[], timedByDay: KonaCalendarEvent[][], draft?: AllDaySpan) {
  let previousRows: (AllDayBlock | undefined)[] = [];
  return timedByDay.map((timed, column) => {
    const allDay = spans.filter(({ start, end }) => start <= column && column < end);
    const events = [...allDay.map(({ event }) => event), ...timed];
    const hasOverflow = events.length > monthEventRows;
    const rowCount = hasOverflow ? monthEventRows - 1 : monthEventRows;

    // Extend existing bars in place, reserving the first row for the active preview.
    const draftOnDay = draft && allDay.includes(draft);
    const rows = Array.from({ length: rowCount }, (_, row) => {
      const block = previousRows[row];
      if (!block || !allDay.includes(block.span) || (row === 0 && draftOnDay && block.span !== draft)) return;
      block.end = column + 1;
      return block;
    });

    const allDayBlocks: AllDayBlock[] = [];
    for (const span of allDay) {
      if (rows.some((block) => block?.span === span)) continue;
      const row = rows.findIndex((block) => !block);
      if (row === -1) break;
      const block = { span, end: column + 1, row, preview: span === draft, source: false };
      rows[row] = block;
      allDayBlocks.push(block);
    }

    const openRows = rows.flatMap((block, row) => (block ? [] : [row]));
    const timedBlocks = timed
      .slice(0, openRows.length)
      .map((event, index) => ({ event, row: openRows[index] }));
    previousRows = rows;
    return { allDayBlocks, timedBlocks, events, hiddenCount: hasOverflow ? events.length - rowCount : 0 };
  });
}

function monthSpan(days: (ISODate | undefined)[], event: AllDayEvent, dates: AllDayEventDates) {
  const start = days.findIndex((day) => day && day >= dates.startDate && day < dates.endDate);
  if (start === -1) return [];

  const stop = days.findIndex((day, column) => column > start && (!day || day >= dates.endDate));
  return [{ id: event.id, start, end: stop === -1 ? days.length : stop, event }];
}

export function splitEvents(events: readonly KonaCalendarEvent[]) {
  return {
    allDay: events.filter((event) => 'startDate' in event),
    timed: events.filter((event) => 'startDateTime' in event),
  };
}

type MonthCell = ReturnType<typeof monthWeekEvents>[number];

export function withMoveSources(
  original: MonthCell,
  projected: MonthCell | undefined,
  moves?: ReadonlyMap<string, KonaCalendarEvent>,
) {
  if (!projected || !moves) return original;

  // Preserve the pressed button in its original cell or open overflow list.
  return {
    ...projected,
    allDayBlocks: projected.allDayBlocks.concat(
      original.allDayBlocks.filter(
        ({ span }) =>
          moves.has(span.id) && !projected.allDayBlocks.some((block) => block.span.event === span.event),
      ),
    ),
    timedBlocks: projected.timedBlocks.concat(
      original.timedBlocks.filter(
        ({ event }) => moves.has(event.id) && !projected.timedBlocks.some((block) => block.event === event),
      ),
    ),
    events: projected.events.concat(
      original.events.filter((event) => moves.has(event.id) && !projected.events.includes(event)),
    ),
  };
}
