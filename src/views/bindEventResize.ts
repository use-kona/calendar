import { bindDrag, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import type { ISODate } from '@ui-sdk/core/date';
import { dateAtMinute, minuteOfDay, minutesPerDay, resizeAllDayEvent, resizeTimedEvent } from './eventDates.js';
import type { AllDayEventDates, ResizeEdge, TimedEventDates } from './eventDates.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';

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
  const initialOffset = down.clientY - column.getBoundingClientRect().top;
  let pointerY = down.clientY;
  let draft: TimedEventDates | undefined;

  const previewResize = () => {
    const { top, height } = column.getBoundingClientRect();
    const moved = pointerY - top - initialOffset;
    const next = moved === 0 ? undefined
      : resizeTimedEvent(dates, day, edge, edgeMinute + moved / height * minutesPerDay);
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

export function bindMonthEventResize({
  element,
  down,
  dates,
  edge,
  onPreview,
  onFinish,
}: {
  element: HTMLElement;
  down: PointerEvent;
  dates: AllDayEventDates;
  edge: ResizeEdge;
  onPreview: (draft?: AllDayEventDates) => void;
  onFinish: (draft?: AllDayEventDates) => void;
}) {
  const viewport = element.closest<HTMLElement>('.kona-week-calendar__month');
  if (!viewport) return;
  let pointer = { x: down.clientX, y: down.clientY };
  let started = false;
  let draft: AllDayEventDates | undefined;

  const resolve = (x: number, y: number) => {
    const day = monthDayAtPoint(viewport, x, y)?.dataset.konaDropDay;
    return day ? resizeAllDayEvent(dates, edge, day) : undefined;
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
      scroll.update(x, y);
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
