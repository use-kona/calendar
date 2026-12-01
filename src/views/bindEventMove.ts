import { bindDrag, bindDragPreview, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import { daysBetween } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import type { WeekCalendarEvent, WeekCalendarEventDates } from '../WeekCalendar.js';
import { dateAtMinute, eventTimeStep, minutesPerDay, moveEvent, snapEventMinute, timedEventSpan } from './eventDates.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';
import { clipTimeSpan, minuteAtPoint, timeColumnHours, timePosition, timeSlots } from './timeGrid.js';

export type EventSurface = 'month' | 'all-day' | 'time';

export function bindEventMove({
  element,
  down,
  event,
  day,
  surface,
  allDayIndex,
  timeFormat,
  onMovingChange,
  onFinish,
}: {
  element: HTMLElement;
  down: PointerEvent;
  event: WeekCalendarEvent;
  day: ISODate;
  surface: EventSurface;
  allDayIndex?: (date: ISODate) => number;
  timeFormat?: Intl.DateTimeFormat;
  onMovingChange: (moving: boolean) => void;
  onFinish: (dates?: WeekCalendarEventDates) => void;
}) {
  const calendar = element.closest('.kona-week-calendar');
  const viewport = element.closest<HTMLElement>('.kona-week-calendar__days, .kona-week-calendar__month');
  const allDayViewport = surface === 'all-day' ? viewport : null;
  const allDayTrack = element.closest('.kona-week-calendar__all-day-track');
  const monthSpan = surface === 'month' && 'startDate' in event;
  const rtl = monthSpan && getComputedStyle(element).direction === 'rtl';
  const header = viewport?.querySelector('.kona-week-calendar__day-header, .kona-week-calendar__month-weekdays');
  const gutter = viewport ? Number.parseFloat(getComputedStyle(viewport).getPropertyValue('--kona-time-gutter')) || 0 : 0;
  const from = { x: down.clientX, y: down.clientY };
  const source = element.getBoundingClientRect();
  let pointer = from;
  let preview: ReturnType<typeof bindDragPreview> | undefined;
  let scroll: ReturnType<typeof createAutoScroll> | undefined;
  let highlighted: HTMLElement | undefined;

  function targetAt(x: number, y: number) {
    if (surface === 'month' && viewport) return monthDayAtPoint(viewport, x, y);
    const hits = surface === 'all-day'
      ? element.ownerDocument.elementsFromPoint(x, y)
      : [element.ownerDocument.elementFromPoint(x, y)];
    for (const hit of hits) {
      const target = hit?.closest<HTMLElement>('[data-kona-drop-day]');
      if (target?.dataset.konaDropSurface === surface && calendar?.contains(target)) return target;
    }
  }

  const sourceCell = targetAt(from.x, from.y);
  const sourceColumn = sourceCell ?? element.closest<HTMLElement>('[data-kona-drop-day]');
  const sourceTimeTrack = surface === 'time' ? element.parentElement?.getBoundingClientRect() : undefined;
  const sourceSpan = surface === 'time' && 'startDateTime' in event
    ? timedEventSpan(event, dateAtMinute(day), dateAtMinute(day, minutesPerDay)) : undefined;
  const hiddenStart = sourceSpan && sourceColumn
    ? Math.max(0, timeColumnHours(sourceColumn).startMinute - sourceSpan.start) : 0;
  const grabbedDay = surface === 'all-day' || monthSpan ? sourceCell?.dataset.konaDropDay ?? day : day;
  const sourceBounds = sourceColumn?.getBoundingClientRect() ?? source;
  const gripOffset = from.y - source.top;
  const offsetX = source.left - sourceBounds.left;
  const offsetY = source.top - sourceBounds.top;
  const allDayInset = Math.max(0, (Math.round(source.width / sourceBounds.width) * sourceBounds.width - source.width) / 2);

  function resolveDrop(x: number, y: number) {
    const target = targetAt(x, y);
    const destination = target?.dataset.konaDropDay;
    if (!target || !destination) return;

    const bounds = target.getBoundingClientRect();
    const hours = surface === 'time' ? timeColumnHours(target) : undefined;
    let minute: number | undefined;
    if (hours) {
      const { first, last } = timeSlots({
        startMinute: Math.max(0, hours.startMinute - hiddenStart),
        endMinute: Math.min(minutesPerDay - eventTimeStep, Math.ceil(hours.endMinute - hiddenStart) - 1),
      });
      if (first > last) return;
      const proposed = snapEventMinute(minuteAtPoint(y - gripOffset, bounds, hours) - hiddenStart);
      minute = Math.min(last, Math.max(first, proposed));
    }
    const dates = moveEvent(event, grabbedDay, destination, minute);
    const placed = dates ?? event;
    let left = bounds.left + offsetX;
    let top = bounds.top + offsetY;
    let width = source.width;
    let height = source.height;

    if (hours && 'startDateTime' in placed) {
      const span = clipTimeSpan(timedEventSpan(placed, dateAtMinute(destination), dateAtMinute(destination, minutesPerDay)), hours);
      const start = timePosition(span.start, hours);
      const end = timePosition(Math.max(span.end, span.start + eventTimeStep), hours);
      top = bounds.top + start * bounds.height;
      height = (Math.min(1, end) - start) * bounds.height;

      const track = target.querySelector('.kona-week-calendar__timed-events')?.getBoundingClientRect();
      if (track && sourceTimeTrack?.width) {
        const scale = track.width / sourceTimeTrack.width;
        left = track.left + (source.left - sourceTimeTrack.left) * scale;
        width = source.width * scale;
      }
    }

    if (allDayIndex && allDayTrack && 'startDate' in placed) {
      const track = allDayTrack.getBoundingClientRect();
      const targetIndex = Number(target.dataset.konaPeriod);
      const start = bounds.left + (allDayIndex(placed.startDate) - targetIndex) * bounds.width;
      const end = bounds.left + (allDayIndex(placed.endDate) - targetIndex) * bounds.width;
      left = Math.max(track.left, start) + allDayInset;
      width = Math.min(track.right, end) - left - allDayInset;
    }

    if (monthSpan && 'startDate' in placed) {
      const week = target.closest('.kona-week-calendar__month-week')?.getBoundingClientRect();
      if (!week) return;
      const origin = rtl ? bounds.right : bounds.left;
      const step = rtl ? -bounds.width : bounds.width;
      const start = origin + daysBetween(destination, placed.startDate) * step;
      const end = origin + daysBetween(destination, placed.endDate) * step;
      left = Math.max(week.left, Math.min(start, end)) + allDayInset;
      width = Math.min(week.right, Math.max(start, end)) - left - allDayInset;
    }

    return { target, dates, placed, left, top, width, height };
  }

  function highlight(target?: HTMLElement) {
    if (highlighted === target) return;
    highlighted?.removeAttribute('data-kona-drop-over');
    highlighted = target;
    highlighted?.setAttribute('data-kona-drop-over', '');
  }

  function updatePreview() {
    if (!preview) return;
    const drop = resolveDrop(pointer.x, pointer.y);
    highlight(drop?.target);
    preview.el.style.visibility = drop ? '' : 'hidden';
    if (!drop) return;

    const { left, top, width, height } = drop;
    preview.move(from.x + left - source.left, from.y + top - source.top);
    preview.el.style.width = `${width}px`;
    preview.el.style.height = `${height}px`;

    if (viewport) {
      const view = viewport.getBoundingClientRect();
      const contentTop = surface === 'all-day' ? view.top : header?.getBoundingClientRect().bottom ?? view.top;
      const clip = [contentTop - top, left + width - view.right, top + height - view.bottom, view.left + gutter - left];
      preview.el.style.clipPath = `inset(${clip.map((edge) => `${Math.max(0, edge)}px`).join(' ')})`;
    }

    const time = preview.el.querySelector('small');
    if (time && timeFormat && 'startDateTime' in drop.placed) {
      time.textContent = timeFormat.format(drop.placed.startDateTime);
    }
  }

  function cleanup() {
    highlight();
    scroll?.stop();
    if (!preview) return;
    preview.remove();
    preview = undefined;
    element.removeAttribute('data-kona-drag-source');
    onMovingChange(false);
  }

  const stop = bindDrag(element, down, {
    threshold: dragThreshold,
    cancelOnEscape: true,
    onStart: () => {
      preview = bindDragPreview(element, from);
      element.setAttribute('data-kona-drag-source', '');
      onMovingChange(true);
      scroll = createAutoScroll({
        edge: allDayViewport ? Math.max(1, Math.min(48, allDayViewport.clientHeight / 2 - 1)) : undefined,
        ignore: () => preview?.el,
        onScroll: updatePreview,
      });
    },
    onMove: ({ x, y }) => {
      pointer = { x, y };
      updatePreview();
      if (allDayViewport) {
        const { left, right, top, height } = allDayViewport.getBoundingClientRect();
        // The sticky all-day row is near the viewport's vertical scroll edge.
        scroll?.update(Math.min(right - 1, Math.max(left + 1, x)), top + height / 2);
      } else {
        scroll?.update(x, y);
      }
    },
    onEnd: ({ clientX, clientY }, canceled) => {
      const drop = !canceled && preview ? resolveDrop(clientX, clientY) : undefined;
      cleanup();
      onFinish(drop?.dates);
    },
  });

  return () => {
    stop();
    cleanup();
  };
}
