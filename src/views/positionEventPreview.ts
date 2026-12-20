import type { bindDragPreview } from '@ui-sdk/core';
import { daysBetween, type ISODate } from '@ui-sdk/core/date';

import type { KonaCalendarEventDates } from '../KonaCalendar.js';
import type { EventSurface } from './bindEventMove.js';
import type { CalendarDropSlot } from './calendarDropTarget.js';
import { eventProgressStyle } from './eventAppearance.js';
import {
  dateAtMinute,
  eventTimeStep,
  minutesPerDay,
  type TimedEventDates,
  timedEventSpan,
} from './eventDates.js';
import { clipTimeSpan, timePosition } from './timeGrid.js';

interface PreviewOrigin {
  element: HTMLElement;
  viewport: HTMLElement | null;
  surface: EventSurface;
  monthSpan: boolean;
  from: { x: number; y: number };
  source: DOMRect;
  sourceColumn?: HTMLElement | null;
  allDayIndex?: (day: ISODate) => number;
  formatEventTime: (dates: TimedEventDates) => string;
}

export function createPreviewPositioner({
  element,
  viewport,
  surface,
  monthSpan,
  from,
  source,
  sourceColumn,
  allDayIndex,
  formatEventTime,
}: PreviewOrigin) {
  const allDayRow = viewport?.querySelector('.kona-scheduler__all-day-events');
  const rtl = monthSpan && getComputedStyle(element).direction === 'rtl';
  const header = viewport?.querySelector('.kona-scheduler__day-header, .kona-scheduler__month-weekdays');
  const gutter = viewport
    ? Number.parseFloat(getComputedStyle(viewport).getPropertyValue('--kona-time-gutter')) || 0
    : 0;
  const sourceTimeTrack = surface === 'time' ? element.parentElement?.getBoundingClientRect() : undefined;
  const sourceBounds = sourceColumn?.getBoundingClientRect() ?? source;
  const offsetX = source.left - sourceBounds.left;
  const offsetY = source.top - sourceBounds.top;
  const allDayInset = Math.max(
    0,
    (Math.round(source.width / sourceBounds.width) * sourceBounds.width - source.width) / 2,
  );

  return function positionPreview(
    preview: ReturnType<typeof bindDragPreview>,
    drop: CalendarDropSlot & { placed: KonaCalendarEventDates },
  ) {
    const { target, targetSurface, placed, bounds, hours, destination } = drop;
    let left = bounds.left + offsetX;
    let top = bounds.top + offsetY;
    let width = source.width;
    let height: number | undefined = source.height;

    if (hours && 'startDateTime' in placed) {
      const span = clipTimeSpan(
        timedEventSpan(placed, dateAtMinute(destination), dateAtMinute(destination, minutesPerDay)),
        hours,
      );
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
      const contentTop =
        targetSurface === 'all-day' ? view.top : (header?.getBoundingClientRect().bottom ?? view.top);
      const clip = [
        contentTop - top,
        left + width - view.right,
        top + (height ?? preview.el.offsetHeight) - view.bottom,
        view.left + gutter - left,
      ];
      // Leave room for the shadow while still clipping at the viewport edges.
      preview.el.style.clipPath = `inset(${clip.map((edge) => `${Math.max(-24, edge)}px`).join(' ')})`;
    }

    let time = preview.el.querySelector('small');
    if (!time && surface === 'all-day' && targetSurface === 'time') {
      time = preview.el.appendChild(element.ownerDocument.createElement('small'));
    }
    if (time && 'startDateTime' in drop.placed) {
      time.textContent = formatEventTime(drop.placed);
    }
  };
}
