import { bindDrag, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import type { ISODate } from '@ui-sdk/core/date';
import { dateAtMinute, minuteOfDay, minutesPerDay, resizeTimedEvent } from './eventDates.js';
import type { ResizeEdge, TimedEventDates } from './eventDates.js';

export function bindEventResize({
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
    onStart: () => element.setAttribute('data-kona-drag-source', ''),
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
