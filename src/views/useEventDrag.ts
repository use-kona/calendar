import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { bindEventMove } from './bindEventMove.js';
import { bindAllDayEventResize, bindTimedEventResize } from './bindEventResize.js';
import type { EventBlockProps } from './EventBlock.js';
import type { ResizeEdge, TimedEventDates } from './eventDates.js';
import type { EventDragAction } from './eventMovement.js';

interface DragOptions {
  selected: boolean;
  group: readonly KonaCalendarEvent[];
  canMove: boolean;
  canDuplicate: boolean;
  canModify: boolean;
  commitMove: (dates: KonaCalendarEventDates, action: EventDragAction) => void;
}

export function useEventDrag(
  {
    event,
    day,
    surface,
    onEventsChange,
    allDayResizeStart,
    allDayResizeEnd,
    onAllDayResizePreview,
    allDayIndex,
    formatEventTime,
    renderEvent,
    move,
  }: EventBlockProps,
  { selected, group, canMove, canDuplicate, canModify, commitMove }: DragOptions,
) {
  const timedEvent = 'startDateTime' in event ? event : undefined;
  const allDayEvent = 'startDate' in event ? event : undefined;
  const stopDrag = useRef<(() => void) | undefined>(undefined);
  const [resizeDraft, setResizeDraft] = useState<TimedEventDates>();
  useEffect(() => () => stopDrag.current?.(), []);

  useLayoutEffect(() => {
    if (canMove || canDuplicate) return;
    stopDrag.current?.();
    stopDrag.current = undefined;
    setResizeDraft(undefined);
  }, [canDuplicate, canMove]);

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
        horizontal: surface !== 'month',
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
    if (press.button !== 0 || !press.isPrimary) return;
    if (!canMove && !(canDuplicate && press.altKey)) return;
    if (press.altKey && !canDuplicate && !selected) return;

    const draggedEvents = group.length ? group : [event];
    stopDrag.current?.();
    setResizeDraft(undefined);
    stopDrag.current = bindEventMove({
      element: press.currentTarget,
      down: press.nativeEvent,
      event,
      day,
      surface,
      canDuplicate,
      allDayIndex,
      formatEventTime,
      // Re-render custom content with proposed dates instead of editing a cloned card's DOM.
      onMovePreview:
        group.length > 1 || renderEvent || surface === 'timeline'
          ? (dates) => move.previewGroup(event, draggedEvents, dates)
          : undefined,
      onMovingChange: (action) => move.setDrag(action, draggedEvents),
      onFinish: (dates, action) => {
        stopDrag.current = undefined;
        if (dates) commitMove(dates, action);
      },
    });
  }

  return { resizeDraft, startDrag, startResize };
}
