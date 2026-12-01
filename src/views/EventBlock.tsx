import { keepFocus } from '@ui-sdk/core';
import { addDays, formatDate, formatDateRange } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { WeekCalendarEvent, WeekCalendarViewProps } from '../WeekCalendar.js';
import { bindEventMove } from './bindEventMove.js';
import type { EventSurface } from './bindEventMove.js';
import { bindMonthEventResize, bindTimedEventResize } from './bindEventResize.js';
import {
  dateAtMinute,
  eventTimeStep,
  minuteOfDay,
  minutesPerDay,
  moveEvent,
  resizeAllDayEvent,
  resizeTimedEvent,
  timedEventSpan,
} from './eventDates.js';
import type { AllDayEventDates, ResizeEdge, TimedEventDates } from './eventDates.js';

type EventBlockProps = Pick<WeekCalendarViewProps, 'onEventChange' | 'onEventSelect' | 'locale'> & {
  event: WeekCalendarEvent;
  day: ISODate;
  surface: EventSurface;
  period?: number;
  allDayIndex?: (date: ISODate) => number;
  style?: CSSProperties;
  nextDay?: (direction: -1 | 1) => ISODate;
  tabbable?: boolean;
  moving?: boolean;
  onMovingEventChange?: (eventId?: string) => void;
  monthSegmentEnd?: ISODate;
  monthResizeSource?: boolean;
  onMonthResizePreview?: (event: WeekCalendarEvent, dates?: AllDayEventDates) => void;
};

export function EventBlock({
  event,
  day,
  surface,
  period,
  allDayIndex,
  style,
  locale,
  onEventChange,
  onEventSelect,
  nextDay,
  tabbable = true,
  moving,
  onMovingEventChange,
  monthSegmentEnd,
  monthResizeSource,
  onMonthResizePreview,
}: EventBlockProps) {
  const stopDrag = useRef<(() => void) | undefined>(undefined);
  const [resizeDraft, setResizeDraft] = useState<TimedEventDates>();
  useEffect(() => () => stopDrag.current?.(), []);

  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const monthEvent = surface === 'month' && 'startDate' in event ? event : undefined;
  const monthLastDay = monthEvent && addDays(monthEvent.endDate, -1);
  const showTime = timedEvent && timedEvent.startDateTime >= dayStart;
  const canResizeTime = surface === 'time' && !!onEventChange && !!timedEvent;
  const canResizeMonth = !!onEventChange && !!onMonthResizePreview && !!monthEvent;
  const resizeStart = (canResizeTime && showTime) || (canResizeMonth && monthEvent.startDate === day);
  const resizeEnd = (canResizeTime && timedEvent.endDateTime <= dayEnd) || (canResizeMonth && monthLastDay === monthSegmentEnd);
  const timeFormat = timedEvent && new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
  const time = showTime
    ? timeFormat?.format(timedEvent.startDateTime)
    : undefined;
  const displayTime = surface !== 'month' && (resizeDraft
    ? timeFormat?.formatRange(resizeDraft.startDateTime, resizeDraft.endDateTime)
    : time);
  const span = timedEvent && surface === 'time' ? timedEventSpan(resizeDraft ?? timedEvent, dayStart, dayEnd) : undefined;
  const compact = !!span && span.end - span.start < eventTimeStep * 2;
  const eventStyle = resizeDraft && span ? {
    ...style,
    '--kona-event-top': `${span.start * 100 / minutesPerDay}%`,
    '--kona-event-height': `${(span.end - span.start) * 100 / minutesPerDay}%`,
  } as CSSProperties : style;
  const resizeKeys = monthEvent ? 'Left or Right' : 'Up or Down';
  const instructions = onEventChange ? [
    surface === 'time' ? 'Move with Alt and the arrow keys.' : 'Move with Alt and Left or Right.',
    resizeStart && `Resize start with Alt and Shift and ${resizeKeys}.`,
    resizeEnd && `Resize end with Shift and ${resizeKeys}.`,
  ].filter(Boolean).join(' ') : undefined;
  const dateLabel = (surface === 'all-day' || monthEvent) && 'startDate' in event
    ? formatDateRange(event.startDate, addDays(event.endDate, -1), locale)
    : formatDate(day, locale);

  function startResize(press: PointerEvent<HTMLElement>, edge: ResizeEdge) {
    press.stopPropagation();
    if (!onEventChange || press.button !== 0 || !press.isPrimary) return;
    const element = press.currentTarget.closest<HTMLElement>('[data-kona-event]');
    if (!element) return;

    stopDrag.current?.();
    if (monthEvent && onMonthResizePreview) {
      stopDrag.current = bindMonthEventResize({
        element,
        down: press.nativeEvent,
        dates: monthEvent,
        edge,
        onPreview: (dates) => onMonthResizePreview(event, dates),
        onFinish: (dates) => {
          stopDrag.current = undefined;
          onMonthResizePreview(event);
          if (dates) onEventChange(dates, event);
        },
      });
      return;
    }
    if (!timedEvent) return;
    setResizeDraft(undefined);
    stopDrag.current = bindTimedEventResize({
      element,
      down: press.nativeEvent,
      dates: timedEvent,
      day,
      edge,
      onPreview: setResizeDraft,
      onFinish: (dates) => {
        stopDrag.current = undefined;
        setResizeDraft(undefined);
        if (dates) onEventChange(dates, event);
      },
    });
  }

  function startDrag(press: PointerEvent<HTMLElement>) {
    if (!onEventChange || press.button !== 0 || !press.isPrimary) return;
    stopDrag.current?.();
    setResizeDraft(undefined);
    stopDrag.current = bindEventMove({
      element: press.currentTarget,
      down: press.nativeEvent,
      event,
      day,
      surface,
      allDayIndex,
      timeFormat,
      onMovingChange: (active) => onMovingEventChange?.(active ? event.id : undefined),
      onFinish: (dates) => {
        stopDrag.current = undefined;
        if (dates) onEventChange(dates, event);
      },
    });
  }

  function moveWithKeyboard(keyPress: KeyboardEvent<HTMLElement>) {
    if (!onEventChange) return;
    keyPress.stopPropagation();

    const vertical = keyPress.key === 'ArrowUp' || keyPress.key === 'ArrowDown';
    const horizontal = keyPress.key === 'ArrowLeft' || keyPress.key === 'ArrowRight';
    const delta = keyPress.key === 'ArrowUp' ? -eventTimeStep : eventTimeStep;
    if (keyPress.shiftKey && vertical && timedEvent && (keyPress.altKey ? resizeStart : resizeEnd)) {
      keyPress.preventDefault();
      const edge = keyPress.altKey ? 'start' : 'end';
      const current = edge === 'start' ? minuteOfDay(timedEvent.startDateTime)
        : timedEvent.endDateTime >= dayEnd ? minutesPerDay : minuteOfDay(timedEvent.endDateTime);
      const dates = resizeTimedEvent(timedEvent, day, edge, current + delta);
      if (dates) onEventChange(dates, event);
      return;
    }
    if (!horizontal && !keyPress.altKey) return;
    const element = keyPress.currentTarget;
    const calendar = element.closest('.kona-week-calendar');
    const rtl = horizontal && getComputedStyle(element).direction === 'rtl';
    const direction = (keyPress.key === 'ArrowLeft') === rtl ? 1 : -1;
    if (keyPress.shiftKey && horizontal && monthEvent && monthLastDay
      && (keyPress.altKey ? resizeStart : resizeEnd)) {
      keyPress.preventDefault();
      const edge = keyPress.altKey ? 'start' : 'end';
      const destination = addDays(edge === 'start' ? monthEvent.startDate : monthLastDay, direction);
      const dates = resizeAllDayEvent(monthEvent, edge, destination);
      if (dates) {
        onEventChange(dates, event);
        restoreEventFocus(calendar, edge === 'start' ? dates.startDate : addDays(dates.endDate, -1), element);
      }
      return;
    }
    if (!keyPress.altKey || keyPress.shiftKey) return;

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
        minute = minuteOfDay(timedEvent.startDateTime) + delta;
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
    onEventChange(dates, event);
    restoreEventFocus(calendar, destination);
  }

  function restoreEventFocus(calendar: Element | null, destination: ISODate, source?: HTMLElement) {
    if (!calendar) return;
    const selector = `[data-kona-event="${CSS.escape(event.id)}"]`;
    if (monthEvent) {
      const target = () => calendar.querySelector(`[data-kona-drop-day="${CSS.escape(destination)}"]`)
        ?.closest('.kona-week-calendar__month-week')?.querySelector<HTMLElement>(selector) ?? undefined;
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

  return (
    <Button
      className="kona-week-calendar__event"
      style={eventStyle}
      tabIndex={tabbable ? undefined : -1}
      data-kona-event={event.id}
      data-kona-event-day={day}
      data-kona-period={period}
      data-draggable={onEventChange ? '' : undefined}
      data-kona-moving={moving ? '' : undefined}
      data-resizing={resizeDraft ? '' : undefined}
      data-kona-month-span={monthEvent ? '' : undefined}
      data-kona-month-resize-source={monthResizeSource ? '' : undefined}
      data-compact={compact ? '' : undefined}
      aria-label={[event.title, dateLabel, time].filter(Boolean).join(', ')}
      aria-description={instructions}
      onPointerDown={startDrag}
      onKeyDown={moveWithKeyboard}
      onClick={(click) => {
        click.stopPropagation();
        onEventSelect?.(event);
      }}
    >
      <span>{event.title}</span>
      {displayTime && !compact && <small>{displayTime}</small>}
      {resizeStart && (
        <span className="kona-week-calendar__resize-handle" data-kona-resize-edge="start" aria-hidden="true" onPointerDown={(press) => startResize(press, 'start')} />
      )}
      {resizeEnd && (
        <span className="kona-week-calendar__resize-handle" data-kona-resize-edge="end" aria-hidden="true" onPointerDown={(press) => startResize(press, 'end')} />
      )}
    </Button>
  );
}
