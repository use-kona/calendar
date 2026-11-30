import { keepFocus } from '@ui-sdk/core';
import { addDays, formatDate, formatDateRange } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { WeekCalendarEvent, WeekCalendarViewProps } from '../WeekCalendar.js';
import { bindEventMove } from './bindEventMove.js';
import type { EventSurface } from './bindEventMove.js';
import { bindEventResize } from './bindEventResize.js';
import {
  dateAtMinute,
  eventTimeStep,
  minuteOfDay,
  minutesPerDay,
  moveEvent,
  resizeTimedEvent,
  timedEventSpan,
} from './eventDates.js';
import type { ResizeEdge, TimedEventDates } from './eventDates.js';

type EventBlockProps = Pick<WeekCalendarViewProps, 'onEventChange' | 'onEventSelect' | 'locale'> & {
  event: WeekCalendarEvent;
  day: ISODate;
  surface: EventSurface;
  period?: number;
  allDayIndex?: (date: ISODate) => number;
  style?: CSSProperties;
  nextDay?: (direction: -1 | 1) => ISODate;
  tabbable?: boolean;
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
}: EventBlockProps) {
  const stopDrag = useRef<(() => void) | undefined>(undefined);
  const [resizeDraft, setResizeDraft] = useState<TimedEventDates>();
  useEffect(() => () => stopDrag.current?.(), []);

  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const showTime = timedEvent && timedEvent.startDateTime >= dayStart;
  const canResize = surface === 'time' && !!onEventChange && !!timedEvent;
  const resizeStart = canResize && showTime;
  const resizeEnd = canResize && timedEvent.endDateTime <= dayEnd;
  const timeFormat = timedEvent && new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
  const time = showTime
    ? timeFormat?.format(timedEvent.startDateTime)
    : undefined;
  const displayTime = resizeDraft
    ? timeFormat?.formatRange(resizeDraft.startDateTime, resizeDraft.endDateTime)
    : time;
  const span = timedEvent && surface === 'time' ? timedEventSpan(resizeDraft ?? timedEvent, dayStart, dayEnd) : undefined;
  const compact = !!span && span.end - span.start < eventTimeStep * 2;
  const eventStyle = resizeDraft && span ? {
    ...style,
    '--kona-event-top': `${span.start * 100 / minutesPerDay}%`,
    '--kona-event-height': `${(span.end - span.start) * 100 / minutesPerDay}%`,
  } as CSSProperties : style;
  const instructions = onEventChange ? [
    surface === 'time' ? 'Move with Alt and the arrow keys.' : 'Move with Alt and Left or Right.',
    resizeStart && 'Resize start with Alt and Shift and Up or Down.',
    resizeEnd && 'Resize end with Shift and Up or Down.',
  ].filter(Boolean).join(' ') : undefined;
  const dateLabel = surface === 'all-day' && 'startDate' in event
    ? formatDateRange(event.startDate, addDays(event.endDate, -1), locale)
    : formatDate(day, locale);

  function startResize(press: PointerEvent<HTMLElement>, edge: ResizeEdge) {
    press.stopPropagation();
    if (!onEventChange || !timedEvent || press.button !== 0 || !press.isPrimary) return;
    const element = press.currentTarget.closest<HTMLElement>('[data-kona-event]');
    if (!element) return;

    stopDrag.current?.();
    setResizeDraft(undefined);
    stopDrag.current = bindEventResize({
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
      onFinish: (dates) => {
        stopDrag.current = undefined;
        if (dates) onEventChange(dates, event);
      },
    });
  }

  function moveWithKeyboard(keyPress: KeyboardEvent<HTMLElement>) {
    keyPress.stopPropagation();
    if (!onEventChange) return;

    const vertical = keyPress.key === 'ArrowUp' || keyPress.key === 'ArrowDown';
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
    if (!keyPress.altKey || keyPress.shiftKey) return;

    const rtl = getComputedStyle(keyPress.currentTarget).direction === 'rtl';
    let destination = day;
    let minute: number | undefined;
    switch (keyPress.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        const direction = (keyPress.key === 'ArrowLeft') === rtl ? 1 : -1;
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

    const calendar = keyPress.currentTarget.closest('.kona-week-calendar');
    if (!calendar?.querySelector(`[data-kona-drop-day="${CSS.escape(destination)}"]`)) return;
    keyPress.preventDefault();
    const dates = moveEvent(event, day, destination, minute);
    if (!dates) return;
    onEventChange(dates, event);
    const selector = `[data-kona-event="${CSS.escape(event.id)}"]`;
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
      data-resizing={resizeDraft ? '' : undefined}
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
