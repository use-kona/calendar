import { bindDrag, bindDragPreview, createAutoScroll, dragThreshold, keepFocus } from '@ui-sdk/core';
import { addDays, formatDate } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { WeekCalendarEvent, WeekCalendarViewProps } from '../WeekCalendar.js';
import { dateAtMinute, eventMoveStep, minuteOfDay, minutesPerDay, moveEvent } from './eventDates.js';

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
  useEffect(() => () => stopDrag.current?.(), []);

  const showTime = 'startDateTime' in event && event.startDateTime >= dateAtMinute(day);
  const time = showTime
    ? new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(event.startDateTime)
    : undefined;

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
          const snapped = Math.round(((clientY - top - gripOffset) / height) * (minutesPerDay / eventMoveStep));
          minute = Math.min(minutesPerDay - eventMoveStep, Math.max(0, snapped * eventMoveStep));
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
    if (!keyPress.altKey || !onEventChange) return;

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
        if (surface !== 'time' || !('startDateTime' in event) || event.startDateTime < dateAtMinute(day)) return;
        const delta = keyPress.key === 'ArrowUp' ? -eventMoveStep : eventMoveStep;
        minute = minuteOfDay(event.startDateTime) + delta;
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
      style={style}
      tabIndex={tabbable ? undefined : -1}
      data-kona-event={event.id}
      data-kona-event-day={day}
      data-draggable={onEventChange ? '' : undefined}
      aria-label={[event.title, formatDate(day, locale), time].filter(Boolean).join(', ')}
      aria-description={onEventChange ? (
        surface === 'time' ? 'Move with Alt and the arrow keys.' : 'Move with Alt and Left or Right.'
      ) : undefined}
      onPointerDown={startDrag}
      onKeyDown={moveWithKeyboard}
      onClick={(click) => {
        click.stopPropagation();
        onEventSelect?.(event);
      }}
    >
      <span>{event.title}</span>
      {time && <small>{time}</small>}
    </Button>
  );
}
