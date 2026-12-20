import { addDays, formatDate, formatDateRange } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { type CSSProperties, type KeyboardEvent, useContext } from 'react';

import { canModifyEvent } from '../eventPermissions.js';
import type {
  KonaCalendarEvent,
  KonaCalendarEventDates,
  KonaCalendarViewProps,
  KonaCalendarVisibleHours,
} from '../KonaCalendar.js';
import { useCalendarText } from '../translations.js';
import type { EventSurface } from './bindEventMove.js';
import { editEventWithKeyboard } from './editEventWithKeyboard.js';
import { eventAppearance } from './eventAppearance.js';
import {
  type AllDayEventDates,
  dateAtMinute,
  eventTimeStep,
  minutesPerDay,
  type TimedEventDates,
  timedEventSpan,
  withEventDates,
} from './eventDates.js';
import { type EventDragAction, groupMoveChanges } from './eventMovement.js';
import { timedResizeEdges } from './eventResize.js';
import { EventTitle } from './EventTitle.js';
import { openContextMenuWithKeyboard } from './openContextMenuWithKeyboard.js';
import { RecurrencePreviewContext } from './RecurrencePreviewContext.js';
import { ResponseIcon } from './ResponseIcon.js';
import { clipTimeSpan, fullDayHours, timeSpanPosition } from './timeGrid.js';
import { useEventDrag } from './useEventDrag.js';
import type { EventMovePreview } from './useEventMovePreview.js';

export type EventBlockProps = Pick<
  KonaCalendarViewProps,
  | 'onEventsChange'
  | 'onEventsDuplicate'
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
  moving?: boolean;
  movePreview?: boolean;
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
    onEventsDuplicate,
    selectedEvents,
    onEventSelect,
    renderEvent,
    renderEventContextMenu,
    selectedEventIds,
    onSelectedEventIdsChange,
    tabbable = true,
    move,
    moving = move.isMoving(event),
    movePreview = move.isPreview(event),
    allDayResizeStart,
    allDayResizeEnd,
    allDayResizeSource,
    onAllDayResizePreview,
  } = props;

  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const allDayEvent = 'startDate' in event ? event : undefined;

  const readOnly = !canModifyEvent(event);
  const canModify = !!onEventsChange && !readOnly;
  const canResizeTime = surface === 'time' && canModify && !!timedEvent;
  const canResizeAllDay = canModify && !!onAllDayResizePreview && !!allDayEvent;
  const edges = timedResizeEdges(timedEvent, dayStart, dayEnd, timeHours);
  const resizeStart = (canResizeTime && edges.resizeStart) || (canResizeAllDay && !!allDayResizeStart);
  const resizeEnd = (canResizeTime && edges.resizeEnd) || (canResizeAllDay && !!allDayResizeEnd);

  const selected = selectedEventIds?.has(event.id) ?? false;
  const group = selected ? selectedEvents : [];
  // Keep a mixed selection together rather than silently moving only its editable members.
  const editable = !readOnly && group.every(canModifyEvent);
  const canMove = editable && !!onEventsChange;
  const canDuplicate = editable && !!onEventsDuplicate;

  function commitMove(dates: KonaCalendarEventDates, action: EventDragAction = 'move') {
    const changes = groupMoveChanges(event, dates, group, action);
    if (action === 'copy') onEventsDuplicate?.(changes);
    else onEventsChange?.(changes);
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
    canDuplicate,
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
      startMinute: edges.startMinute,
      endMinute: edges.endMinute,
      commitMove,
      commitResize: (dates) => onEventsChange?.([{ event, dates }], 'resize'),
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

  const text = useCalendarText();
  const preview = useContext(RecurrencePreviewContext);
  const recurrenceAction = preview?.eventIds.has(event.id) ? preview.action : undefined;

  const instructions =
    [
      readOnly && text.readOnly,
      canModify && !canMove && text.cannotMoveSelection,
      canMove && (surface === 'time' ? text.moveTimed : text.moveAllDay),
      resizeStart && (allDayEvent ? text.resizeAllDayStart : text.resizeTimedStart),
      resizeEnd && (allDayEvent ? text.resizeAllDayEnd : text.resizeTimedEnd),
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
      data-draggable={canMove || canDuplicate ? '' : undefined}
      data-kona-readonly={readOnly ? '' : undefined}
      data-kona-moving={moving ? '' : undefined}
      data-resizing={resizeDraft ? '' : undefined}
      data-kona-month-span={surface === 'month' && allDayEvent ? '' : undefined}
      data-kona-all-day-resizable={canResizeAllDay ? '' : undefined}
      data-kona-all-day-resize-source={allDayResizeSource ? '' : undefined}
      data-compact={compact ? '' : undefined}
      aria-label={[
        event.title,
        dateLabel,
        time,
        event.recurringEventId && text.recurringEvent,
        event.responseStatus && text[event.responseStatus],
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
