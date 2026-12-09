import { bindDrag, bindDragPreview, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import { daysBetween } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { dayCellAtPoint } from './dayCellAtPoint.js';
import { dateAtMinute, eventProgressStyle, eventTimeStep, minutesPerDay, moveEvent, moveTimedEventToAllDay, snapEventMinute, timedEventSpan } from './eventDates.js';
import type { TimedEventDates } from './eventDates.js';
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
  formatEventTime,
  onGroupPreview,
  onMovingChange,
  onFinish,
}: {
  element: HTMLElement;
  down: PointerEvent;
  event: KonaCalendarEvent;
  day: ISODate;
  surface: EventSurface;
  allDayIndex?: (date: ISODate) => number;
  formatEventTime: (dates: TimedEventDates) => string;
  onGroupPreview?: (dates?: KonaCalendarEventDates) => void;
  onMovingChange: (moving: boolean) => void;
  onFinish: (dates?: KonaCalendarEventDates) => void;
}) {
  const viewport = element.closest<HTMLElement>('.kona-scheduler__days, .kona-scheduler__month');
  const allDayRow = viewport?.querySelector('.kona-scheduler__all-day-events');
  const monthSpan = surface === 'month' && 'startDate' in event;
  const rtl = monthSpan && getComputedStyle(element).direction === 'rtl';
  const header = viewport?.querySelector('.kona-scheduler__day-header, .kona-scheduler__month-weekdays');
  const gutter = viewport ? Number.parseFloat(getComputedStyle(viewport).getPropertyValue('--kona-time-gutter')) || 0 : 0;
  const from = { x: down.clientX, y: down.clientY };
  const source = element.getBoundingClientRect();
  let pointer = from;
  let dragging = false;
  let previewStart: number | string | undefined;
  let preview: ReturnType<typeof bindDragPreview> | undefined;
  let scroll: ReturnType<typeof createAutoScroll> | undefined;
  let highlighted: HTMLElement | undefined;

  function targetAt(x: number, y: number) {
    if (!viewport) return;
    return surface === 'month' ? monthDayAtPoint(viewport, x, y) : dayCellAtPoint(viewport, x, y);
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
  const gripOffset = surface === 'time' ? from.y - source.top : 0;
  const offsetX = source.left - sourceBounds.left;
  const offsetY = source.top - sourceBounds.top;
  const allDayInset = Math.max(0, (Math.round(source.width / sourceBounds.width) * sourceBounds.width - source.width) / 2);

  function resolveDrop(x: number, y: number) {
    const target = targetAt(x, y);
    const destination = target?.dataset.konaDropDay;
    if (!target || !destination) return;

    const bounds = target.getBoundingClientRect();
    const targetSurface = target.dataset.konaDropSurface;
    const hours = targetSurface === 'time' ? timeColumnHours(target) : undefined;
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
    const dates = targetSurface === 'all-day' && 'startDateTime' in event
      ? moveTimedEventToAllDay(event, grabbedDay, destination)
      : moveEvent(event, grabbedDay, destination, minute);
    return { target, targetSurface, dates, placed: dates ?? event, bounds, hours, destination };
  }

  function positionSinglePreview(drop: NonNullable<ReturnType<typeof resolveDrop>>) {
    const { target, targetSurface, placed, bounds, hours, destination } = drop;
    let left = bounds.left + offsetX;
    let top = bounds.top + offsetY;
    let width = source.width;
    let height: number | undefined = source.height;

    if (hours && 'startDateTime' in placed) {
      const span = clipTimeSpan(timedEventSpan(placed, dateAtMinute(destination), dateAtMinute(destination, minutesPerDay)), hours);
      const start = timePosition(span.start, hours);
      const end = timePosition(Math.max(span.end, span.start + eventTimeStep), hours);
      top = bounds.top + start * bounds.height;
      height = (Math.min(1, end) - start) * bounds.height;

      const track = target.querySelector('.kona-scheduler__timed-events')?.getBoundingClientRect();
      if (track && sourceTimeTrack?.width) {
        const scale = track.width / sourceTimeTrack.width;
        left = track.left + (source.left - sourceTimeTrack.left) * scale;
        width = source.width * scale;
      } else if (track) {
        left = track.left;
        width = track.width - 4;
      }
    }

    if (allDayIndex && allDayRow && 'startDate' in placed) {
      const row = allDayRow.getBoundingClientRect();
      const targetIndex = Number(target.dataset.konaPeriod);
      const start = bounds.left + (allDayIndex(placed.startDate) - targetIndex) * bounds.width;
      const end = bounds.left + (allDayIndex(placed.endDate) - targetIndex) * bounds.width;
      const inset = surface === 'time' ? parseFloat(getComputedStyle(target).paddingLeft) : allDayInset;
      left = Math.max(row.left, start) + inset;
      width = Math.min(row.right, end) - left - inset;
      if (surface === 'time') {
        top = row.top;
        height = undefined; // Use the all-day bar's CSS height.
      }
    }

    if (monthSpan && 'startDate' in placed) {
      const week = target.closest('.kona-scheduler__month-week')?.getBoundingClientRect();
      if (!week) return;
      const origin = rtl ? bounds.right : bounds.left;
      const step = rtl ? -bounds.width : bounds.width;
      const start = origin + daysBetween(destination, placed.startDate) * step;
      const end = origin + daysBetween(destination, placed.endDate) * step;
      left = Math.max(week.left, Math.min(start, end)) + allDayInset;
      width = Math.min(week.right, Math.max(start, end)) - left - allDayInset;
    }

    if (!preview) return;
    preview.move(from.x + left - source.left, from.y + top - source.top);
    preview.el.dataset.konaPreviewSurface = targetSurface;
    for (const [property, value] of Object.entries(eventProgressStyle(drop.placed, new Date()))) {
      preview.el.style.setProperty(property, value);
    }
    preview.el.style.width = `${width}px`;
    preview.el.style.height = height === undefined ? '' : `${height}px`;
    if (surface === 'all-day') {
      preview.el.style.paddingInlineStart = targetSurface === 'time' ? '0.375rem' : '';
    }

    if (viewport) {
      const view = viewport.getBoundingClientRect();
      const contentTop = targetSurface === 'all-day' ? view.top : header?.getBoundingClientRect().bottom ?? view.top;
      const clip = [contentTop - top, left + width - view.right, top + (height ?? preview.el.offsetHeight) - view.bottom, view.left + gutter - left];
      preview.el.style.clipPath = `inset(${clip.map((edge) => `${Math.max(0, edge)}px`).join(' ')})`;
    }

    let time = preview.el.querySelector('small');
    if (!time && surface === 'all-day' && targetSurface === 'time') {
      time = preview.el.appendChild(element.ownerDocument.createElement('small'));
    }
    if (time && 'startDateTime' in drop.placed) {
      time.textContent = formatEventTime(drop.placed);
    }
  }

  function highlight(target?: HTMLElement) {
    if (highlighted === target) return;
    highlighted?.removeAttribute('data-kona-drop-over');
    highlighted = target;
    highlighted?.setAttribute('data-kona-drop-over', '');
  }

  function updatePreview() {
    if (!dragging) return;
    const drop = resolveDrop(pointer.x, pointer.y);
    highlight(drop?.target);
    if (onGroupPreview) {
      const placed = drop?.placed;
      const start = placed && ('startDate' in placed ? placed.startDate : +placed.startDateTime);
      if (start !== previewStart) {
        previewStart = start;
        onGroupPreview(placed);
      }
    } else if (preview) {
      preview.el.style.visibility = drop ? '' : 'hidden';
      if (drop) positionSinglePreview(drop);
    }
  }

  function cleanup() {
    highlight();
    scroll?.stop();
    if (!dragging) return;
    dragging = false;
    onGroupPreview?.();
    preview?.remove();
    preview = undefined;
    element.removeAttribute('data-kona-drag-source');
    onMovingChange(false);
  }

  const stop = bindDrag(element, down, {
    threshold: dragThreshold,
    cancelOnEscape: true,
    onStart: () => {
      dragging = true;
      if (!onGroupPreview) {
        preview = bindDragPreview(element, from);
        preview.el.style.setProperty('--kona-event-accent', getComputedStyle(element, '::before').backgroundColor);
      }
      element.setAttribute('data-kona-drag-source', '');
      onMovingChange(true);
      scroll = createAutoScroll({
        ignore: () => preview?.el,
        onScroll: updatePreview,
      });
    },
    onMove: ({ x, y }) => {
      pointer = { x, y };
      updatePreview();
      if (viewport && highlighted?.dataset.konaDropSurface === 'all-day') {
        const { left, right, top, height } = viewport.getBoundingClientRect();
        // The sticky all-day row is near the viewport's vertical scroll edge.
        scroll?.update(Math.min(right - 1, Math.max(left + 1, x)), top + height / 2);
      } else {
        scroll?.update(x, y);
      }
    },
    onEnd: ({ clientX, clientY }, canceled) => {
      const drop = !canceled && dragging ? resolveDrop(clientX, clientY) : undefined;
      cleanup();
      onFinish(drop?.dates);
    },
  });

  return () => {
    stop();
    cleanup();
  };
}
