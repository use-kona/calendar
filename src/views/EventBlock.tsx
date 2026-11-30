import { bindDrag, bindDragPreview, createAutoScroll, dragThreshold, keepFocus } from '@ui-sdk/core';
import { addDays, formatDate } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { WeekCalendarEvent, WeekCalendarViewProps } from '../WeekCalendar.js';
import { bindEventResize } from './bindEventResize.js';
import {
  dateAtMinute,
  eventTimeStep,
  minuteOfDay,
  minutesPerDay,
  moveEvent,
  resizeTimedEvent,
  snapEventMinute,
  timedEventSpan,
} from './eventDates.js';
import type { ResizeEdge, TimedEventDates } from './eventDates.js';

type EventBlockProps = Pick<WeekCalendarViewProps, 'onEventChange' | 'onEventSelect' | 'locale'> & {
  event: WeekCalendarEvent;
  day: ISODate;
  surface: 'month' | 'all-day' | 'time';
  style?: CSSProperties;
  nextDay?: (direction: -1 | 1) => ISODate;
  tabbable?: boolean;
};

export function EventBlock({
  event,
  day,
  surface,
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
    const element = press.currentTarget;
    const calendar = element.closest('.kona-week-calendar');
    const from = { x: press.clientX, y: press.clientY };
    const gripOffset = from.y - element.getBoundingClientRect().top;
    let preview: ReturnType<typeof bindDragPreview> | undefined;
    let scroll: ReturnType<typeof createAutoScroll> | undefined;
    let highlighted: HTMLElement | undefined;

    function targetAt(x: number, y: number) {
      const target = element.ownerDocument.elementFromPoint(x, y)?.closest<HTMLElement>('[data-kona-drop-day]');
      return target && calendar?.contains(target) && target.dataset.konaDropSurface === surface ? target : undefined;
    }

    function highlight(target?: HTMLElement) {
      if (highlighted === target) return;
      highlighted?.removeAttribute('data-kona-drop-over');
      highlighted = target;
      highlighted?.setAttribute('data-kona-drop-over', '');
    }

    function cleanup() {
      highlight();
      scroll?.stop();
      preview?.remove();
      element.removeAttribute('data-kona-drag-source');
    }

    stopDrag.current?.();
    setResizeDraft(undefined);
    const stop = bindDrag(element, press.nativeEvent, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onStart: () => {
        preview = bindDragPreview(element, from);
        element.setAttribute('data-kona-drag-source', '');
        scroll = createAutoScroll({ ignore: () => preview?.el });
      },
      onMove: ({ x, y }) => {
        preview?.move(x, y);
        scroll?.update(x, y);
        highlight(targetAt(x, y));
      },
      onEnd: ({ clientX, clientY }, canceled) => {
        const target = !canceled && preview ? targetAt(clientX, clientY) : undefined;
        cleanup();
        stopDrag.current = undefined;
        const destination = target?.dataset.konaDropDay;
        if (!target || !destination) return;

        let minute: number | undefined;
        if (surface === 'time') {
          const { top, height } = target.getBoundingClientRect();
          const snapped = snapEventMinute((clientY - top - gripOffset) / height * minutesPerDay);
          minute = Math.min(minutesPerDay - eventTimeStep, Math.max(0, snapped));
        }
        const dates = moveEvent(event, day, destination, minute);
        if (dates) onEventChange(dates, event);
      },
    });
    stopDrag.current = () => {
      stop();
      cleanup();
    };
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
    keepFocus(() => calendar.querySelector<HTMLElement>(
      `[data-kona-event="${CSS.escape(event.id)}"][data-kona-event-day="${CSS.escape(destination)}"]`,
    ) ?? undefined);
  }

  return (
    <Button
      className="kona-week-calendar__event"
      style={eventStyle}
      tabIndex={tabbable ? undefined : -1}
      data-kona-event={event.id}
      data-kona-event-day={day}
      data-draggable={onEventChange ? '' : undefined}
      data-resizing={resizeDraft ? '' : undefined}
      data-compact={compact ? '' : undefined}
      aria-label={[event.title, formatDate(day, locale), time].filter(Boolean).join(', ')}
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
