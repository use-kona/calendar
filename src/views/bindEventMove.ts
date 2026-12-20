import { bindDrag, bindDragPreview, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import type { ISODate } from '@ui-sdk/core/date';

import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { calendarCellAtPoint, calendarDropSlot } from './calendarDropTarget.js';
import { dateAtMinute, minutesPerDay, timedEventSpan } from './eventDates.js';
import type { TimedEventDates } from './eventDates.js';
import { type EventDragAction, moveEvent, moveTimedEventToAllDay, originalDates } from './eventMovement.js';
import { createPreviewPositioner } from './positionEventPreview.js';
import { timeColumnHours } from './timeGrid.js';

export type EventSurface = 'month' | 'all-day' | 'timeline' | 'time';

export function bindEventMove({
  element,
  down,
  event,
  day,
  surface,
  allDayIndex,
  formatEventTime,
  timedOnly,
  canDuplicate,
  onMovePreview,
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
  timedOnly?: boolean;
  canDuplicate?: boolean;
  onMovePreview?: (dates?: KonaCalendarEventDates) => void;
  onMovingChange?: (action?: EventDragAction) => void;
  onFinish: (dates: KonaCalendarEventDates | undefined, action: EventDragAction) => void;
}) {
  const viewport = element.closest<HTMLElement>('.kona-scheduler__days, .kona-scheduler__month');
  const monthSpan = surface === 'month' && 'startDate' in event;
  const from = { x: down.clientX, y: down.clientY };
  const source = element.getBoundingClientRect();

  let pointer = from;
  let dragging = false;
  let previewAction: EventDragAction | undefined;
  let previewStart: number | string | undefined;
  let preview: ReturnType<typeof bindDragPreview> | undefined;
  let scroll: ReturnType<typeof createAutoScroll> | undefined;
  let highlighted: HTMLElement | undefined;

  function targetAt(x: number, y: number) {
    if (!viewport) return;
    return calendarCellAtPoint(viewport, x, y);
  }

  const sourceCell = targetAt(from.x, from.y);
  const sourceColumn = sourceCell ?? element.closest<HTMLElement>('[data-kona-drop-day]');
  const sourceSpan =
    surface === 'time' && 'startDateTime' in event
      ? timedEventSpan(event, dateAtMinute(day), dateAtMinute(day, minutesPerDay))
      : undefined;
  const hiddenStartMinutes =
    sourceSpan && sourceColumn
      ? Math.max(0, timeColumnHours(sourceColumn).startMinute - sourceSpan.start)
      : 0;
  const grabbedDay =
    surface === 'all-day' || surface === 'timeline' || monthSpan
      ? (sourceCell?.dataset.konaDropDay ?? day)
      : day;
  const gripOffsetPx = surface === 'time' ? from.y - source.top : 0;

  const positionPreview = onMovePreview
    ? undefined
    : createPreviewPositioner({
        element,
        viewport,
        surface,
        monthSpan,
        from,
        source,
        sourceColumn,
        allDayIndex,
        formatEventTime,
      });

  function resolveDrop(x: number, y: number) {
    const target = targetAt(x, y);
    const slot = target && calendarDropSlot(target, y, gripOffsetPx, hiddenStartMinutes);
    if (!slot || (timedOnly && slot.targetSurface !== 'time')) return;

    const { destination, targetSurface, minute } = slot;
    const dates =
      targetSurface === 'all-day' && 'startDateTime' in event
        ? moveTimedEventToAllDay(event, grabbedDay, destination)
        : moveEvent(event, grabbedDay, destination, minute);
    return { ...slot, dates, placed: dates ?? event };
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

    if (onMovePreview) {
      const placed = drop?.placed;
      const start = placed && ('startDate' in placed ? placed.startDate : placed.startDateTime.getTime());
      if (start !== previewStart) {
        previewStart = start;
        onMovePreview(placed);
      }
    } else if (preview) {
      preview.el.style.visibility = drop ? '' : 'hidden';
      if (drop) positionPreview?.(preview, drop);
    }
  }

  function dragAction(input: PointerEvent | KeyboardEvent) {
    return canDuplicate && input.altKey ? 'copy' : 'move';
  }

  function updateAction(input: PointerEvent | KeyboardEvent) {
    const action = dragAction(input);
    if (previewAction === action) return;
    previewAction = action;
    element.setAttribute('data-kona-drag-source', action);
    onMovingChange?.(action);
  }

  function cleanup() {
    highlight();
    scroll?.stop();
    if (!dragging) return;
    dragging = false;
    element.ownerDocument.removeEventListener('keydown', updateAction, { capture: true });
    element.ownerDocument.removeEventListener('keyup', updateAction, { capture: true });
    onMovePreview?.();
    preview?.remove();
    preview = undefined;
    element.removeAttribute('data-kona-drag-source');
    onMovingChange?.();
  }

  const stop = bindDrag(element, down, {
    threshold: dragThreshold,
    cancelOnEscape: true,
    onStart: (input) => {
      dragging = true;
      if (positionPreview) {
        preview = bindDragPreview(element, from);
        // The preview lives under document.body, outside the calendar's color scheme.
        const style = getComputedStyle(element);
        preview.el.style.colorScheme = style.colorScheme;
        preview.el.style.setProperty('--kona-surface', style.getPropertyValue('--kona-surface'));
        preview.el.style.setProperty(
          '--kona-event-accent',
          getComputedStyle(element, '::before').backgroundColor,
        );
      }
      updateAction(input);
      if (canDuplicate) {
        // Focused event cards consume key presses before they bubble to the document.
        element.ownerDocument.addEventListener('keydown', updateAction, { capture: true });
        element.ownerDocument.addEventListener('keyup', updateAction, { capture: true });
      }
      scroll = createAutoScroll({
        ignore: () => preview?.el,
        onScroll: updatePreview,
      });
    },
    onMove: ({ x, y, event: input }) => {
      updateAction(input);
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
    onEnd: (input, canceled) => {
      const drop = !canceled && dragging ? resolveDrop(input.clientX, input.clientY) : undefined;
      const action = dragAction(input);
      // Returning to the original slot is still a valid copy after crossing the drag threshold.
      const dates = drop && (drop.dates ?? (action === 'copy' ? originalDates(event) : undefined));
      cleanup();
      onFinish(dates, action);
    },
  });

  return () => {
    stop();
    cleanup();
  };
}
