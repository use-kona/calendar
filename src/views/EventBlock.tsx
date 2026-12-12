import { addDays, formatDate, formatDateRange } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useContext, type CSSProperties, type KeyboardEvent } from 'react';
import { canModifyEvent } from '../eventPermissions.js';
import type {
  KonaCalendarEvent,
  KonaCalendarEventDates,
  KonaCalendarResponseStatus,
  KonaCalendarViewProps,
  KonaCalendarVisibleHours,
} from '../KonaCalendar.js';
import type { EventSurface } from './bindEventMove.js';
import { editEventWithKeyboard } from './editEventWithKeyboard.js';
import { eventAppearance } from './eventAppearance.js';
import {
  dateAtMinute,
  eventTimeStep,
  minuteOfDay,
  minutesPerDay,
  timedEventSpan,
  withEventDates,
  type AllDayEventDates,
  type TimedEventDates,
} from './eventDates.js';
import { groupMoveChanges } from './eventMovement.js';
import { EventTitle } from './EventTitle.js';
import { openContextMenuWithKeyboard } from './openContextMenuWithKeyboard.js';
import { RecurrencePreviewContext } from './RecurrencePreviewContext.js';
import { ResponseIcon } from './ResponseIcon.js';
import { clipTimeSpan, fullDayHours, timeSpanPosition } from './timeGrid.js';
import { useEventDrag } from './useEventDrag.js';
import type { EventMovePreview } from './useEventMovePreview.js';

const responseLabels = {
  needsAction: 'Awaiting your response',
  tentative: 'Tentatively accepted',
  declined: 'Declined',
  accepted: 'Accepted',
} satisfies Record<KonaCalendarResponseStatus, string>;

export type EventBlockProps = Pick<
  KonaCalendarViewProps,
  | 'onEventsChange'
  | 'renderEvent'
  | 'renderEventContextMenu'
  | 'onEventSelect'
  | 'selectedEventIds'
  | 'onSelectedEventIdsChange'
  | 'locale'
> & {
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

export function EventBlock(props: EventBlockProps) {
  const {
    event,
    day,
    surface,
    formatEventTime,
    now,
    timeHours = fullDayHours,
    period,
    style,
    locale,
    onEventsChange,
    selectedEvents,
    onEventSelect,
    renderEvent,
    renderEventContextMenu,
    selectedEventIds,
    onSelectedEventIdsChange,
    tabbable = true,
    move,
    allDayResizeStart,
    allDayResizeEnd,
    allDayResizeSource,
    onAllDayResizePreview,
  } = props;

  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const allDayEvent = 'startDate' in event ? event : undefined;
  const startsOnDay = timedEvent && timedEvent.startDateTime >= dayStart;

  const readOnly = !canModifyEvent(event);
  const canModify = !!onEventsChange && !readOnly;
  const canResizeTime = surface === 'time' && canModify && !!timedEvent;
  const canResizeAllDay = canModify && !!onAllDayResizePreview && !!allDayEvent;
  const startMinute = startsOnDay ? minuteOfDay(timedEvent.startDateTime) : 0;
  const endMinute =
    timedEvent && timedEvent.endDateTime < dayEnd ? minuteOfDay(timedEvent.endDateTime) : minutesPerDay;
  const resizeStart =
    (canResizeTime && startsOnDay && startMinute >= timeHours.startMinute) ||
    (canResizeAllDay && !!allDayResizeStart);
  const resizeEnd =
    (canResizeTime && timedEvent.endDateTime <= dayEnd && endMinute <= timeHours.endMinute) ||
    (canResizeAllDay && !!allDayResizeEnd);

  const selected = selectedEventIds?.has(event.id) ?? false;
  const group = selected ? selectedEvents : [];
  // Keep a mixed selection together rather than silently moving only its editable members.
  const canMove = canModify && group.every(canModifyEvent);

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

  const { resizeDraft, startDrag, startResize } = useEventDrag(props, {
    selected,
    group,
    canMove,
    canModify,
    commitMove,
  });

  function moveWithKeyboard(keyPress: KeyboardEvent<HTMLElement>) {
    if (renderEventContextMenu && openContextMenuWithKeyboard(keyPress)) return;
    if (keyPress.altKey && keyPress.key === 'Enter' && onSelectedEventIdsChange) {
      keyPress.preventDefault();
      keyPress.stopPropagation();
      if (!keyPress.repeat) toggleSelection();
      return;
    }

    if (!canModify) return;
    editEventWithKeyboard(keyPress, props, {
      canMove,
      resizeStart,
      resizeEnd,
      startMinute,
      endMinute,
      commitMove,
    });
  }

  const time = timedEvent && formatEventTime(resizeDraft ?? timedEvent);
  const span =
    timedEvent && surface === 'time'
      ? clipTimeSpan(timedEventSpan(resizeDraft ?? timedEvent, dayStart, dayEnd), timeHours)
      : undefined;
  const compact = !!span && span.end - span.start < eventTimeStep * 2;
  const position = span && timeSpanPosition(span, timeHours);
  const eventStyle = {
    ...style,
    ...eventAppearance(event, resizeDraft ?? event, now),
    ...(position && {
      '--kona-event-top': position.top,
      '--kona-event-height': position.height,
    }),
  } as CSSProperties;

  const resizeKeys = allDayEvent ? 'Left or Right' : 'Up or Down';
  const movePreview = move.isPreview(event);
  const preview = useContext(RecurrencePreviewContext);
  const recurrenceAction = preview?.eventIds.has(event.id) ? preview.action : undefined;

  const instructions =
    [
      readOnly && 'You cannot change this event.',
      canModify && !canMove && 'Selection includes events you cannot move.',
      canMove &&
        (surface === 'time' ? 'Move with Alt and the arrow keys.' : 'Move with Alt and Left or Right.'),
      resizeStart && `Resize start with Alt and Shift and ${resizeKeys}.`,
      resizeEnd && `Resize end with Shift and ${resizeKeys}.`,
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  const dateLabel = allDayEvent
    ? formatDateRange(allDayEvent.startDate, addDays(allDayEvent.endDate, -1), locale)
    : formatDate(day, locale);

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
      data-kona-readonly={readOnly ? '' : undefined}
      data-kona-moving={move.isMoving(event) ? '' : undefined}
      data-resizing={resizeDraft ? '' : undefined}
      data-kona-month-span={surface === 'month' && allDayEvent ? '' : undefined}
      data-kona-all-day-resizable={canResizeAllDay ? '' : undefined}
      data-kona-all-day-resize-source={allDayResizeSource ? '' : undefined}
      data-compact={compact ? '' : undefined}
      aria-label={[
        event.title,
        dateLabel,
        time,
        event.recurringEventId && 'Recurring event',
        event.responseStatus && responseLabels[event.responseStatus],
      ]
        .filter(Boolean)
        .join(', ')}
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
        <span
          className="kona-scheduler__resize-handle"
          data-kona-resize-edge="start"
          aria-hidden="true"
          onPointerDown={(press) => startResize(press, 'start')}
        />
      )}
      {resizeEnd && (
        <span
          className="kona-scheduler__resize-handle"
          data-kona-resize-edge="end"
          aria-hidden="true"
          onPointerDown={(press) => startResize(press, 'end')}
        />
      )}
      {selected && (
        <svg className="kona-scheduler__selection-border" aria-hidden="true" focusable="false">
          <rect width="100%" height="100%" rx="3" />
        </svg>
      )}
    </Button>
  );

  const rendered = renderEvent
    ? renderEvent(resizeDraft ? withEventDates(event, resizeDraft) : event, button)
    : button;
  return renderEventContextMenu && !movePreview ? renderEventContextMenu(event, rendered) : rendered;
}
