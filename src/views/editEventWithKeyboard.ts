import { keepFocus } from '@ui-sdk/core';
import { addDays, type ISODate } from '@ui-sdk/core/date';
import type { KeyboardEvent } from 'react';

import type { KonaCalendarEventDates } from '../KonaCalendar.js';
import type { EventBlockProps } from './EventBlock.js';
import { dateAtMinute, eventTimeStep, minuteOfDay, minutesPerDay, timedEventSpan } from './eventDates.js';
import { moveEvent } from './eventMovement.js';
import { resizeAllDayEvent, resizeTimedEvent } from './eventResize.js';
import { clipTimeSpan, fullDayHours } from './timeGrid.js';

interface KeyboardEditOptions {
  canMove: boolean;
  resizeStart: boolean;
  resizeEnd: boolean;
  startMinute: number;
  endMinute: number;
  commitMove: (dates: KonaCalendarEventDates) => void;
  commitResize: (dates: KonaCalendarEventDates) => void;
}

export function editEventWithKeyboard(
  keyPress: KeyboardEvent<HTMLElement>,
  {
    event,
    day,
    surface,
    nextDay,
    timeHours = fullDayHours,
    period,
    revealResizeDay,
    allDayResizeStart,
    allDayResizeEnd,
  }: Pick<
    EventBlockProps,
    | 'event'
    | 'day'
    | 'surface'
    | 'nextDay'
    | 'timeHours'
    | 'period'
    | 'revealResizeDay'
    | 'allDayResizeStart'
    | 'allDayResizeEnd'
  >,
  { canMove, resizeStart, resizeEnd, startMinute, endMinute, commitMove, commitResize }: KeyboardEditOptions,
) {
  keyPress.stopPropagation();

  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const allDayEvent = 'startDate' in event ? event : undefined;

  const vertical = keyPress.key === 'ArrowUp' || keyPress.key === 'ArrowDown';
  const horizontal = keyPress.key === 'ArrowLeft' || keyPress.key === 'ArrowRight';
  const edge = keyPress.altKey ? 'start' : 'end';
  const canResize = edge === 'start' ? resizeStart : resizeEnd;
  const deltaMinutes = keyPress.key === 'ArrowUp' ? -eventTimeStep : eventTimeStep;

  if (keyPress.shiftKey && vertical && timedEvent && canResize) {
    keyPress.preventDefault();
    const minute = (edge === 'start' ? startMinute : endMinute) + deltaMinutes;
    if (minute < timeHours.startMinute || minute > timeHours.endMinute) return;
    const dates = resizeTimedEvent(timedEvent, day, edge, minute);
    if (dates) commitResize(dates);
    return;
  }

  if (!horizontal && !keyPress.altKey) return;
  const element = keyPress.currentTarget;
  const calendar = element.closest('.kona-scheduler');
  const rtl = horizontal && getComputedStyle(element).direction === 'rtl';
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const direction = keyPress.key === forward ? 1 : -1;
  const edgeDay = edge === 'start' ? allDayResizeStart : allDayResizeEnd;
  if (keyPress.shiftKey && horizontal && allDayEvent && canResize && edgeDay) {
    keyPress.preventDefault();
    const destination = nextDay?.(direction, edgeDay) ?? addDays(edgeDay, direction);
    const dates = destination !== edgeDay ? resizeAllDayEvent(allDayEvent, edge, destination) : undefined;
    if (dates) {
      commitResize(dates);
      const updatedEdge = edge === 'start' ? dates.startDate : addDays(dates.endDate, -1);
      revealResizeDay?.(updatedEdge);
      restoreEventFocus(calendar, updatedEdge, element);
    }
    return;
  }

  if (!canMove || !keyPress.altKey || keyPress.shiftKey) return;

  let destination = day;
  let minute: number | undefined;
  switch (keyPress.key) {
    case 'ArrowLeft':
    case 'ArrowRight': {
      destination = nextDay?.(direction) ?? addDays(day, direction);
      break;
    }
    case 'ArrowUp':
    case 'ArrowDown': {
      if (surface !== 'time' || !timedEvent || timedEvent.startDateTime < dayStart) return;
      minute = minuteOfDay(timedEvent.startDateTime) + deltaMinutes;
      if (minute < 0 || minute >= minutesPerDay) return;
      break;
    }
    default:
      return;
  }

  if (!calendar?.querySelector(`[data-kona-drop-day="${CSS.escape(destination)}"]`)) return;
  keyPress.preventDefault();
  const dates = moveEvent(event, day, destination, minute);
  if (!dates) return;
  if (minute !== undefined && 'startDateTime' in dates) {
    const movedSpan = clipTimeSpan(timedEventSpan(dates, dayStart, dayEnd), timeHours);
    if (movedSpan.start >= movedSpan.end) return;
  }

  commitMove(dates);
  restoreEventFocus(calendar, destination);

  function restoreEventFocus(calendar: Element | null, destination: ISODate, source?: HTMLElement) {
    if (!calendar) return;
    if (element.hasAttribute('data-kona-area')) {
      const column = `[data-kona-drop-day="${CSS.escape(destination)}"]`;
      const stripe = `[data-kona-area="${CSS.escape(event.id)}"]`;
      keepFocus(() => calendar.querySelector<HTMLElement>(`${column} ${stripe}`) ?? undefined);
      return;
    }
    const selector = `[data-kona-event="${CSS.escape(event.id)}"]`;
    if (surface === 'month' && allDayEvent) {
      const target = () =>
        calendar
          .querySelector(`[data-kona-drop-day="${CSS.escape(destination)}"]`)
          ?.closest('.kona-scheduler__month-week')
          ?.querySelector<HTMLElement>(selector) ?? undefined;
      if (source) {
        // When the edge wraps, the focused segment can stay mounted in the old week.
        queueMicrotask(() => {
          if (source.ownerDocument.activeElement === source) target()?.focus();
        });
      }
      keepFocus(target);
      return;
    }
    const daySelector = period === undefined ? `[data-kona-event-day="${CSS.escape(destination)}"]` : '';
    keepFocus(() => calendar.querySelector<HTMLElement>(`${selector}${daySelector}`) ?? undefined);
  }
}
