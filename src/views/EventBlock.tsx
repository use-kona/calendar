import { keepFocus } from '@ui-sdk/core';
import { addDays, formatDate, formatDateRange } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { openContextMenuWithKeyboard } from './openContextMenuWithKeyboard.js';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { canModifyEvent } from '../eventPermissions.js';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventDates, KonaCalendarResponseStatus, KonaCalendarViewProps, KonaCalendarVisibleHours } from '../KonaCalendar.js';
import { EventTitle } from './EventTitle.js';
import { RecurrencePreviewContext } from './RecurrencePreviewContext.js';
import { ResponseIcon } from './ResponseIcon.js';
import { bindEventMove } from './bindEventMove.js';
import type { EventSurface } from './bindEventMove.js';
import { bindAllDayEventResize, bindTimedEventResize } from './bindEventResize.js';
import {
  dateAtMinute,
  eventProgressStyle,
  eventTimeStep,
  groupMoveChanges,
  minuteOfDay,
  minutesPerDay,
  moveEvent,
  resizeAllDayEvent,
  resizeTimedEvent,
  timedEventSpan,
  withEventDates,
} from './eventDates.js';
import type { AllDayEventDates, ResizeEdge, TimedEventDates } from './eventDates.js';
import { clipTimeSpan, fullDayHours, timePosition } from './timeGrid.js';
import type { EventMovePreview } from './useEventMovePreview.js';

const responseLabels = {
  needsAction: 'Awaiting your response',
  tentative: 'Tentatively accepted',
  declined: 'Declined',
  accepted: 'Accepted',
} satisfies Record<KonaCalendarResponseStatus, string>;

type EventBlockProps = Pick<KonaCalendarViewProps, 'onEventsChange' | 'renderEvent' | 'renderEventContextMenu' | 'onEventSelect' | 'selectedEventIds' | 'onSelectedEventIdsChange' | 'locale'> & {
  event: KonaCalendarEvent;
  day: ISODate;
  surface: EventSurface;
  formatEventTime: (dates: TimedEventDates) => string;
  now: Date | undefined;
  timeHours?: KonaCalendarVisibleHours;
  period?: number;
  allDayIndex?: (date: ISODate) => number;
  style?: CSSProperties;
  nextDay?: (direction: -1 | 1, from?: ISODate) => ISODate;
  tabbable?: boolean;
  move: EventMovePreview;
  selectedEvents: readonly KonaCalendarEvent[];
  allDayResizeStart?: ISODate;
  allDayResizeEnd?: ISODate;
  allDayResizeSource?: boolean;
  onAllDayResizePreview?: (event: KonaCalendarEvent, dates?: AllDayEventDates) => void;
  revealResizeDay?: (day: ISODate) => void;
};

export function eventAppearance(event: KonaCalendarEvent, dates: KonaCalendarEventDates, now: Date | undefined) {
  return {
    ...eventProgressStyle(dates, now),
    '--kona-event-accent': event.color,
    '--kona-event-fill': event.color && 'color-mix(in srgb, var(--kona-event-accent) 20%, Canvas)',
  };
}

export function EventBlock({
  event,
  day,
  surface,
  formatEventTime,
  now,
  timeHours = fullDayHours,
  period,
  allDayIndex,
  style,
  locale,
  onEventsChange,
  selectedEvents,
  onEventSelect,
  renderEvent,
  renderEventContextMenu,
  selectedEventIds,
  onSelectedEventIdsChange,
  nextDay,
  tabbable = true,
  move,
  allDayResizeStart,
  allDayResizeEnd,
  allDayResizeSource,
  onAllDayResizePreview,
  revealResizeDay,
}: EventBlockProps) {
  const stopDrag = useRef<(() => void) | undefined>(undefined);
  const [resizeDraft, setResizeDraft] = useState<TimedEventDates>();
  useEffect(() => () => stopDrag.current?.(), []);

  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const allDayEvent = 'startDate' in event ? event : undefined;
  const showTime = timedEvent && timedEvent.startDateTime >= dayStart;
  const canModify = !!onEventsChange && canModifyEvent(event);
  const canResizeTime = surface === 'time' && canModify && !!timedEvent;
  const canResizeAllDay = canModify && !!onAllDayResizePreview && !!allDayEvent;
  const startMinute = showTime ? minuteOfDay(timedEvent.startDateTime) : 0;
  const endMinute = timedEvent && timedEvent.endDateTime < dayEnd ? minuteOfDay(timedEvent.endDateTime) : minutesPerDay;
  const resizeStart = (canResizeTime && showTime && startMinute >= timeHours.startMinute) || (canResizeAllDay && !!allDayResizeStart);
  const resizeEnd = (canResizeTime && timedEvent.endDateTime <= dayEnd && endMinute <= timeHours.endMinute) || (canResizeAllDay && !!allDayResizeEnd);
  const time = timedEvent && formatEventTime(resizeDraft ?? timedEvent);
  const span = timedEvent && surface === 'time'
    ? clipTimeSpan(timedEventSpan(resizeDraft ?? timedEvent, dayStart, dayEnd), timeHours) : undefined;
  const compact = !!span && span.end - span.start < eventTimeStep * 2;
  const eventStyle = {
    ...style,
    ...eventAppearance(event, resizeDraft ?? event, now),
    ...(span && {
      '--kona-event-top': `${timePosition(span.start, timeHours) * 100}%`,
      '--kona-event-height': `${(timePosition(span.end, timeHours) - timePosition(span.start, timeHours)) * 100}%`,
    }),
  } as CSSProperties;
  const resizeKeys = allDayEvent ? 'Left or Right' : 'Up or Down';
  const movePreview = move.isPreview(event);
  const preview = useContext(RecurrencePreviewContext);
  const recurrenceAction = preview?.eventIds.has(event.id) ? preview.action : undefined;
  const selected = selectedEventIds?.has(event.id) ?? false;
  const group = selected ? selectedEvents : [];
  // Keep a mixed selection together rather than silently moving only its editable members.
  const canMove = canModify && group.every(canModifyEvent);
  useLayoutEffect(() => {
    if (canModify && canMove) return;
    stopDrag.current?.();
    stopDrag.current = undefined;
    setResizeDraft(undefined);
  }, [canModify, canMove]);
  function commitMove(dates: KonaCalendarEventDates) {
    if (!canMove) return;
    onEventsChange?.(group.length > 1 ? groupMoveChanges(event, dates, group) : [{ event, dates }]);
  }
  function toggleSelection() {
    const next = new Set(selectedEventIds);
    if (selected) next.delete(event.id);
    else next.add(event.id);
    onSelectedEventIdsChange?.(next);
  }
  const instructions = [
    !canModifyEvent(event) && 'You cannot change this event.',
    canModify && !canMove && 'Selection includes events you cannot move.',
    canMove && (surface === 'time' ? 'Move with Alt and the arrow keys.' : 'Move with Alt and Left or Right.'),
    resizeStart && `Resize start with Alt and Shift and ${resizeKeys}.`,
    resizeEnd && `Resize end with Shift and ${resizeKeys}.`,
  ].filter(Boolean).join(' ') || undefined;
  const dateLabel = allDayEvent
    ? formatDateRange(allDayEvent.startDate, addDays(allDayEvent.endDate, -1), locale)
    : formatDate(day, locale);

  function startResize(press: PointerEvent<HTMLElement>, edge: ResizeEdge) {
    press.stopPropagation();
    if (press.altKey || !canModify || !onEventsChange || press.button !== 0 || !press.isPrimary) return;
    const element = press.currentTarget.closest<HTMLElement>('[data-kona-event]');
    if (!element) return;

    stopDrag.current?.();
    const edgeDay = edge === 'start' ? allDayResizeStart : allDayResizeEnd;
    if (allDayEvent && onAllDayResizePreview && edgeDay) {
      stopDrag.current = bindAllDayEventResize({
        element,
        down: press.nativeEvent,
        dates: allDayEvent,
        edge,
        edgeDay,
        horizontal: surface === 'all-day',
        onPreview: (dates) => onAllDayResizePreview(event, dates),
        onFinish: (dates) => {
          stopDrag.current = undefined;
          onAllDayResizePreview(event);
          if (dates) onEventsChange([{ event, dates }], 'resize');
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
        if (dates) onEventsChange([{ event, dates }], 'resize');
      },
    });
  }

  function startDrag(press: PointerEvent<HTMLElement>) {
    if ((press.altKey && !selected) || !canMove || press.button !== 0 || !press.isPrimary) return;
    stopDrag.current?.();
    setResizeDraft(undefined);
    stopDrag.current = bindEventMove({
      element: press.currentTarget,
      down: press.nativeEvent,
      event,
      day,
      surface,
      allDayIndex,
      formatEventTime,
      // Re-render custom content with proposed dates instead of editing a cloned card's DOM.
      onGroupPreview: group.length > 1 || renderEvent
        ? (dates) => move.previewGroup(event, group.length > 1 ? group : [event], dates)
        : undefined,
      onMovingChange: (active) => move.setMovingIds(active
        ? new Set(group.length ? group.map((member) => member.id) : [event.id]) : undefined),
      onFinish: (dates) => {
        stopDrag.current = undefined;
        if (dates) commitMove(dates);
      },
    });
  }

  function moveWithKeyboard(keyPress: KeyboardEvent<HTMLElement>) {
    if (renderEventContextMenu && openContextMenuWithKeyboard(keyPress)) return;
    if (keyPress.altKey && keyPress.key === 'Enter' && onSelectedEventIdsChange) {
      keyPress.preventDefault();
      keyPress.stopPropagation();
      if (!keyPress.repeat) toggleSelection();
      return;
    }
    if (!canModify || !onEventsChange) return;
    keyPress.stopPropagation();

    const vertical = keyPress.key === 'ArrowUp' || keyPress.key === 'ArrowDown';
    const horizontal = keyPress.key === 'ArrowLeft' || keyPress.key === 'ArrowRight';
    const delta = keyPress.key === 'ArrowUp' ? -eventTimeStep : eventTimeStep;
    if (keyPress.shiftKey && vertical && timedEvent && (keyPress.altKey ? resizeStart : resizeEnd)) {
      keyPress.preventDefault();
      const edge = keyPress.altKey ? 'start' : 'end';
      const minute = (edge === 'start' ? startMinute : endMinute) + delta;
      if (minute < timeHours.startMinute || minute > timeHours.endMinute) return;
      const dates = resizeTimedEvent(timedEvent, day, edge, minute);
      if (dates) onEventsChange([{ event, dates }], 'resize');
      return;
    }
    if (!horizontal && !keyPress.altKey) return;
    const element = keyPress.currentTarget;
    const calendar = element.closest('.kona-scheduler');
    const rtl = horizontal && getComputedStyle(element).direction === 'rtl';
    const direction = (keyPress.key === 'ArrowLeft') === rtl ? 1 : -1;
    const edge = keyPress.altKey ? 'start' : 'end';
    const edgeDay = edge === 'start' ? allDayResizeStart : allDayResizeEnd;
    if (keyPress.shiftKey && horizontal && canResizeAllDay && edgeDay) {
      keyPress.preventDefault();
      const destination = nextDay?.(direction, edgeDay) ?? addDays(edgeDay, direction);
      const dates = destination !== edgeDay ? resizeAllDayEvent(allDayEvent, edge, destination) : undefined;
      if (dates) {
        onEventsChange([{ event, dates }], 'resize');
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
    if (minute !== undefined && 'startDateTime' in dates) {
      const movedSpan = clipTimeSpan(timedEventSpan(dates, dayStart, dayEnd), timeHours);
      if (movedSpan.start >= movedSpan.end) return;
    }
    commitMove(dates);
    restoreEventFocus(calendar, destination);
  }

  function restoreEventFocus(calendar: Element | null, destination: ISODate, source?: HTMLElement) {
    if (!calendar) return;
    const selector = `[data-kona-event="${CSS.escape(event.id)}"]`;
    if (surface === 'month' && allDayEvent) {
      const target = () => calendar.querySelector(`[data-kona-drop-day="${CSS.escape(destination)}"]`)
        ?.closest('.kona-scheduler__month-week')?.querySelector<HTMLElement>(selector) ?? undefined;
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

  const button = (
    <Button
      className="kona-scheduler__event"
      style={eventStyle}
      tabIndex={tabbable ? undefined : -1}
      inert={movePreview || recurrenceAction === 'delete'}
      data-kona-recurrence-preview={recurrenceAction}
      data-kona-edit-source={preview?.editSourceId === event.id ? '' : undefined}
      data-kona-move-preview={movePreview ? event.id : undefined}
      data-kona-event={movePreview ? undefined : event.id}
      data-kona-response={event.responseStatus}
      data-kona-event-day={day}
      data-kona-period={period}
      data-draggable={canMove ? '' : undefined}
      data-kona-readonly={!canModifyEvent(event) ? '' : undefined}
      data-kona-moving={move.isMoving(event) ? '' : undefined}
      data-resizing={resizeDraft ? '' : undefined}
      data-kona-month-span={surface === 'month' && allDayEvent ? '' : undefined}
      data-kona-all-day-resizable={canResizeAllDay ? '' : undefined}
      data-kona-all-day-resize-source={allDayResizeSource ? '' : undefined}
      data-compact={compact ? '' : undefined}
      aria-label={[event.title, dateLabel, time, event.recurringEventId && 'Recurring event', event.responseStatus && responseLabels[event.responseStatus]].filter(Boolean).join(', ')}
      title={time}
      aria-description={instructions}
      aria-pressed={selected}
      aria-keyshortcuts={renderEventContextMenu ? 'Alt+Enter Shift+F10' : 'Alt+Enter'}
      onPointerDown={startDrag}
      onKeyDown={moveWithKeyboard}
      onClick={(click) => {
        click.stopPropagation();
        if (click.altKey) toggleSelection();
        else onEventSelect?.(event, click.currentTarget);
      }}
    >
      <EventTitle event={event} />
      {surface === 'time' && !compact && time && <small>{time}</small>}
      <ResponseIcon status={event.responseStatus} />
      {resizeStart && (
        <span className="kona-scheduler__resize-handle" data-kona-resize-edge="start" aria-hidden="true" onPointerDown={(press) => startResize(press, 'start')} />
      )}
      {resizeEnd && (
        <span className="kona-scheduler__resize-handle" data-kona-resize-edge="end" aria-hidden="true" onPointerDown={(press) => startResize(press, 'end')} />
      )}
      {selected && (
        <svg className="kona-scheduler__selection-border" aria-hidden="true" focusable="false">
          <rect width="100%" height="100%" rx="3" />
        </svg>
      )}
    </Button>
  );
  const rendered = renderEvent ? renderEvent(resizeDraft ? withEventDates(event, resizeDraft) : event, button) : button;
  return renderEventContextMenu && !movePreview ? renderEventContextMenu(event, rendered) : rendered;
}
