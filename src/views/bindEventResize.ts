import { bindDrag, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import type { ISODate } from '@ui-sdk/core/date';
import { dateAtMinute, minuteOfDay, minutesPerDay, resizeAllDayEvent, resizeTimedEvent } from './eventDates.js';
import type { AllDayEventDates, ResizeEdge, TimedEventDates } from './eventDates.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';
import { minuteAtPoint, timeColumnHours, timeSlots } from './timeGrid.js';

export function bindTimedEventResize({
  element,
  down,
  dates,
  day,
  edge,
  onPreview,
  onFinish,
}: {
  element: HTMLElement;
  down: PointerEvent;
  dates: TimedEventDates;
  day: ISODate;
  edge: ResizeEdge;
  onPreview: (draft?: TimedEventDates) => void;
  onFinish: (draft?: TimedEventDates) => void;
}) {
  const column = element.closest<HTMLElement>('.kona-week-calendar__time-column');
  const viewport = column?.closest<HTMLElement>('.kona-week-calendar__days');
  if (!column || !viewport) return;

  const edgeMinute = edge === 'start' ? minuteOfDay(dates.startDateTime)
    : dates.endDateTime >= dateAtMinute(day, minutesPerDay) ? minutesPerDay : minuteOfDay(dates.endDateTime);
  const hours = timeColumnHours(column);
  const { first, last } = timeSlots(hours);
  if (first > last) return;
  const initialMinute = minuteAtPoint(down.clientY, column.getBoundingClientRect(), hours);
  let pointerY = down.clientY;
  let draft: TimedEventDates | undefined;

  const previewResize = () => {
    const moved = minuteAtPoint(pointerY, column.getBoundingClientRect(), hours) - initialMinute;
    const next = moved === 0 ? undefined
      : resizeTimedEvent(dates, day, edge, Math.min(last, Math.max(first, edgeMinute + moved)));
    if (next === draft || (next && draft
      && +next.startDateTime === +draft.startDateTime && +next.endDateTime === +draft.endDateTime)) return;
    draft = next;
    onPreview(draft);
  };

  const scroll = createAutoScroll({ onScroll: previewResize });
  function cleanup() {
    scroll.stop();
    element.removeAttribute('data-kona-drag-source');
  }

  const stop = bindDrag(element, down, {
    threshold: dragThreshold,
    cancelOnEscape: true,
    onStart: () => element.setAttribute('data-kona-drag-source', 'resize'),
    onMove: ({ y }) => {
      pointerY = y;
      previewResize();
      const { left, width, top, bottom } = viewport.getBoundingClientRect();
      // Keep edge scrolling on the time axis while resizing an event.
      scroll.update(left + width / 2, Math.min(bottom - 1, Math.max(top + 1, y)));
    },
    onEnd: (_event, canceled) => {
      cleanup();
      onFinish(canceled ? undefined : draft);
    },
  });

  return () => {
    stop();
    cleanup();
  };
}

export function bindAllDayEventResize({
  element,
  down,
  dates,
  edge,
  edgeDay,
  horizontal,
  onPreview,
  onFinish,
}: {
  element: HTMLElement;
  down: PointerEvent;
  dates: AllDayEventDates;
  edge: ResizeEdge;
  edgeDay: ISODate;
  horizontal: boolean;
  onPreview: (draft?: AllDayEventDates) => void;
  onFinish: (draft?: AllDayEventDates) => void;
}) {
  const viewport = element.closest<HTMLElement>(horizontal ? '.kona-week-calendar__days' : '.kona-week-calendar__month');
  const header = horizontal ? element.closest('.kona-week-calendar__day-header') : undefined;
  const gutter = header?.querySelector('.kona-week-calendar__all-day-label');
  if (!viewport || (horizontal && !header)) return;
  let pointer = { x: down.clientX, y: down.clientY };
  let started = false;
  let draft: AllDayEventDates | undefined;

  const resolve = (x: number, y: number) => {
    const cell = header ? dayHeaderCellAtX(viewport, header, gutter, x) : monthDayAtPoint(viewport, x, y);
    const day = cell?.dataset.konaDropDay;
    return day && day !== edgeDay ? resizeAllDayEvent(dates, edge, day) : undefined;
  };

  function previewResize() {
    const next = resolve(pointer.x, pointer.y);
    if (next?.startDate === draft?.startDate && next?.endDate === draft?.endDate) return;
    draft = next;
    onPreview(next);
  }

  const scroll = createAutoScroll({ onScroll: previewResize });
  function cleanup() {
    scroll.stop();
    element.removeAttribute('data-kona-drag-source');
  }

  const stop = bindDrag(element, down, {
    threshold: dragThreshold,
    cancelOnEscape: true,
    onStart: () => {
      started = true;
      element.setAttribute('data-kona-drag-source', 'resize');
    },
    onMove: ({ x, y }) => {
      pointer = { x, y };
      previewResize();
      if (horizontal) {
        const { left, right, top, height } = viewport.getBoundingClientRect();
        const contentLeft = gutter?.getBoundingClientRect().right ?? left;
        const position = (x - contentLeft) / (right - contentLeft);
        const scrollX = left + position * (right - left);
        scroll.update(Math.min(right - 1, Math.max(left + 1, scrollX)), top + height / 2);
      } else {
        scroll.update(x, y);
      }
    },
    onEnd: ({ clientX, clientY }, canceled) => {
      const next = started && !canceled ? resolve(clientX, clientY) : undefined;
      cleanup();
      onFinish(next);
    },
  });

  return () => {
    stop();
    cleanup();
    if (draft) onPreview(undefined);
  };
}

function dayHeaderCellAtX(viewport: HTMLElement, header: Element, gutter: Element | null | undefined, x: number) {
  const { left, right } = viewport.getBoundingClientRect();
  if (x < left || x >= right) return;
  const contentLeft = gutter?.getBoundingClientRect().right ?? left;
  const contentRight = left + viewport.clientLeft + viewport.clientWidth;
  const columnX = Math.min(contentRight - 1, Math.max(contentLeft + 1, x));
  // Match dates by their bounds so bars and the viewport border cannot cover the target.
  for (const cell of header.querySelectorAll<HTMLElement>('[data-kona-drop-surface="all-day"]')) {
    const bounds = cell.getBoundingClientRect();
    if (columnX >= bounds.left && columnX < bounds.right) return cell;
  }
}
