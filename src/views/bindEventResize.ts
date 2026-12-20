import { bindDrag, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import type { ISODate } from '@ui-sdk/core/date';

import { dateAtMinute, minuteOfDay, minutesPerDay, sameEventDates } from './eventDates.js';
import type { AllDayEventDates, ResizeEdge, TimedEventDates } from './eventDates.js';
import { resizeAllDayEvent, resizeTimedEvent } from './eventResize.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';
import { minuteAtPoint, timeColumnHours, timeSlots } from './timeGrid.js';

type Point = { x: number; y: number };

interface ResizeGesture<Dates extends TimedEventDates | AllDayEventDates> {
  element: HTMLElement;
  down: PointerEvent;
  dates: Dates;
  edge: ResizeEdge;
  onPreview: (dates?: Dates) => void;
  onFinish: (dates?: Dates) => void;
}

interface ResizeSurface<Dates> {
  resolve: (pointer: Point) => Dates | undefined;
  scrollPoint: (pointer: Point) => Point;
  // All-day bars can cross cells right as the pointer is released.
  resolveOnRelease: boolean;
}

function bindResize<Dates extends TimedEventDates | AllDayEventDates>(
  { element, down, onPreview, onFinish }: ResizeGesture<Dates>,
  { resolve, scrollPoint, resolveOnRelease }: ResizeSurface<Dates>,
) {
  let pointer = { x: down.clientX, y: down.clientY };
  let started = false;
  let draft: Dates | undefined;

  function previewResize() {
    const next = resolve(pointer);
    if (sameEventDates(next, draft)) return;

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

      const point = scrollPoint(pointer);
      scroll.update(point.x, point.y);
    },
    onEnd: ({ clientX, clientY }, canceled) => {
      if (started && !canceled && resolveOnRelease) draft = resolve({ x: clientX, y: clientY });
      cleanup();
      onFinish(canceled ? undefined : draft);
    },
  });

  return () => {
    stop();
    cleanup();
    if (draft) onPreview(undefined);
  };
}

function resizeEdgeMinute(dates: TimedEventDates, day: ISODate, edge: ResizeEdge) {
  if (edge === 'start') return minuteOfDay(dates.startDateTime);
  if (dates.endDateTime >= dateAtMinute(day, minutesPerDay)) return minutesPerDay;
  return minuteOfDay(dates.endDateTime);
}

export function bindTimedEventResize(gesture: ResizeGesture<TimedEventDates> & { day: ISODate }) {
  const { element, down, dates, day, edge } = gesture;
  const column = element.closest<HTMLElement>('.kona-scheduler__time-column');
  const viewport = column?.closest<HTMLElement>('.kona-scheduler__days');
  if (!column || !viewport) return;

  const edgeMinute = resizeEdgeMinute(dates, day, edge);
  const hours = timeColumnHours(column);
  const { first, last } = timeSlots(hours);
  if (first > last) return;

  const initialMinute = minuteAtPoint(down.clientY, column.getBoundingClientRect(), hours);

  return bindResize(gesture, {
    resolveOnRelease: false,
    resolve({ y }) {
      const deltaMinutes = minuteAtPoint(y, column.getBoundingClientRect(), hours) - initialMinute;
      if (deltaMinutes === 0) return;

      const minute = Math.min(last, Math.max(first, edgeMinute + deltaMinutes));
      return resizeTimedEvent(dates, day, edge, minute);
    },
    scrollPoint({ y }) {
      // Keep edge scrolling on the time axis while resizing an event.
      const { left, width, top, bottom } = viewport.getBoundingClientRect();
      return { x: left + width / 2, y: Math.min(bottom - 1, Math.max(top + 1, y)) };
    },
  });
}

export function bindAllDayEventResize(
  gesture: ResizeGesture<AllDayEventDates> & { edgeDay: ISODate; horizontal: boolean },
) {
  const { element, dates, edge, edgeDay, horizontal } = gesture;
  const viewport = element.closest<HTMLElement>(
    horizontal ? '.kona-scheduler__days' : '.kona-scheduler__month',
  );
  const header = horizontal
    ? element.closest('.kona-scheduler__day-header, .kona-scheduler__timeline-grid')
    : undefined;
  const gutter = header?.querySelector('.kona-scheduler__all-day-label, .kona-scheduler__timeline-corner');
  if (!viewport || (horizontal && !header)) return;

  return bindResize(gesture, {
    resolveOnRelease: true,
    resolve({ x, y }) {
      const cell = header ? dayHeaderCellAtX(viewport, header, gutter, x) : monthDayAtPoint(viewport, x, y);
      const day = cell?.dataset.konaDropDay;
      return day && day !== edgeDay ? resizeAllDayEvent(dates, edge, day) : undefined;
    },
    scrollPoint({ x, y }) {
      if (!horizontal) return { x, y };

      const { left, right, top, height } = viewport.getBoundingClientRect();
      const contentLeft = gutter?.getBoundingClientRect().right ?? left;
      const position = (x - contentLeft) / (right - contentLeft);
      const scrollX = left + position * (right - left);

      return { x: Math.min(right - 1, Math.max(left + 1, scrollX)), y: top + height / 2 };
    },
  });
}

function dayHeaderCellAtX(
  viewport: HTMLElement,
  header: Element,
  gutter: Element | null | undefined,
  x: number,
) {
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
