import { type KeyboardEvent, type PointerEvent, useLayoutEffect, useRef } from 'react';

import type {
  KonaCalendarArea,
  KonaCalendarAreaDates,
  KonaCalendarDaysViewProps,
  KonaCalendarEventDates,
  KonaCalendarVisibleHours,
} from '../KonaCalendar.js';
import { bindEventMove } from './bindEventMove.js';
import { bindTimedEventResize } from './bindEventResize.js';
import { editEventWithKeyboard } from './editEventWithKeyboard.js';
import type { ResizeEdge } from './eventDates.js';
import type { timedResizeEdges } from './eventResize.js';

export interface AreaEditingProps extends Pick<KonaCalendarDaysViewProps, 'onAreaSelect' | 'onAreaChange'> {
  area: KonaCalendarArea;
  day: string;
  nextDay: (direction: -1 | 1) => string;
  timeHours: KonaCalendarVisibleHours;
  edges: ReturnType<typeof timedResizeEdges>;
  formatEventTime: (dates: KonaCalendarAreaDates) => string;
  onAreaPreview: (area?: KonaCalendarArea) => void;
}

export function useAreaEditing({
  area,
  day,
  nextDay,
  timeHours,
  edges,
  formatEventTime,
  onAreaChange,
  onAreaSelect,
  onAreaPreview,
}: AreaEditingProps) {
  const stopDrag = useRef<() => void>(undefined);
  const latest = useRef({ area, onAreaChange });
  const enabled = !!onAreaChange;
  const startTime = area.startDateTime.getTime();
  const endTime = area.endDateTime.getTime();

  useLayoutEffect(() => {
    latest.current = { area, onAreaChange };
  }, [area, onAreaChange]);

  useLayoutEffect(() => {
    return () => {
      stopDrag.current?.();
      stopDrag.current = undefined;
    };
  }, [enabled, area.id, startTime, endTime]);

  function commit(dates: KonaCalendarEventDates) {
    if ('startDateTime' in dates) latest.current.onAreaChange?.({ area: latest.current.area, dates });
  }

  function editWithKeyboard(key: KeyboardEvent<HTMLElement>) {
    if (!enabled) return;
    editEventWithKeyboard(
      key,
      { event: area, day, surface: 'time', nextDay, timeHours },
      { ...edges, canMove: true, commitMove: commit, commitResize: commit },
    );
  }

  function startDrag(press: PointerEvent<HTMLElement>, edge?: ResizeEdge) {
    if (!enabled && !onAreaSelect) return;
    // A press on an editable stripe must never start range creation underneath it.
    press.stopPropagation();
    if (!enabled || press.defaultPrevented || press.button !== 0 || !press.isPrimary) return;

    const element = press.currentTarget.closest<HTMLElement>('[data-kona-area]');
    if (!element) return;

    stopDrag.current?.();

    function preview(dates?: KonaCalendarEventDates) {
      onAreaPreview(dates && 'startDateTime' in dates ? { ...area, ...dates } : undefined);
    }

    function onFinish(dates?: KonaCalendarEventDates) {
      stopDrag.current = undefined;
      onAreaPreview(undefined);
      if (dates) commit(dates);
    }

    const gesture = { element, down: press.nativeEvent, day, onFinish };
    stopDrag.current = edge
      ? bindTimedEventResize({ ...gesture, dates: area, edge, onPreview: preview })
      : bindEventMove({
          ...gesture,
          event: area,
          surface: 'time',
          timedOnly: true,
          formatEventTime,
          onMovePreview: preview,
        });
  }

  return { editWithKeyboard, startDrag };
}
