import { createAutoScroll } from '@ui-sdk/core';
import { addDays } from '@ui-sdk/core/date';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { KonaCalendarDaysViewProps } from '../KonaCalendar.js';
import { bindRangeDrag } from './bindRangeDrag.js';
import { calendarCellAtPoint } from './calendarDropTarget.js';
import {
  dateAtMinute,
  eventTimeStep,
  sameEventDates,
  snapEventMinute,
  millisecondsPerMinute,
} from './eventDates.js';
import type { AllDayEventDates, TimedEventDates } from './eventDates.js';
import { minuteAtPoint, timeColumnHours, timeSlots } from './timeGrid.js';

type EventSelection =
  | { surface: 'time'; dates: TimedEventDates }
  | { surface: 'all-day' | 'month'; dates: AllDayEventDates };

const surfaceSelector = '[data-kona-drop-surface]';

function timeAtPoint(cell: HTMLElement, y: number) {
  const hours = timeColumnHours(cell);
  const { first, last } = timeSlots(hours);
  const minute = snapEventMinute(minuteAtPoint(y, cell.getBoundingClientRect(), hours));
  return Math.min(last, Math.max(first, minute));
}

type CreationOptions = Pick<KonaCalendarDaysViewProps, 'creationMode' | 'onEventCreate' | 'onAreaCreate'>;

export function useRangeCreation({ creationMode = 'event', onEventCreate, onAreaCreate }: CreationOptions) {
  const [selection, setSelection] = useState<EventSelection>();
  const stopDrag = useRef<() => void>(undefined);
  const callbacks = useRef({ onEventCreate, onAreaCreate });
  const enabled = creationMode === 'area' ? !!onAreaCreate : !!onEventCreate;

  useLayoutEffect(() => {
    callbacks.current = { onEventCreate, onAreaCreate };
  }, [onEventCreate, onAreaCreate]);

  useLayoutEffect(() => {
    setSelection(undefined);
    return () => stopDrag.current?.();
  }, [enabled, creationMode]);

  function startSelection(press: PointerEvent<HTMLDivElement>) {
    if (press.defaultPrevented || press.button !== 0 || !press.isPrimary) return;

    const viewport = press.currentTarget;
    const target = press.target;
    if (
      !(target instanceof Element) ||
      target.closest('button, [data-kona-event], .kona-scheduler__month-overflow')
    ) {
      return;
    }

    const touch = press.pointerType === 'touch';
    if (touch && (creationMode === 'area' || target.closest('.kona-scheduler__area'))) return;

    const source = target.closest<HTMLElement>(surfaceSelector);
    const day = source?.dataset.konaDropDay;
    if (!source || !day || !viewport.contains(source)) return;
    const surface = source.dataset.konaDropSurface;
    if (surface !== 'time' && surface !== 'all-day' && surface !== 'month') return;
    if (creationMode === 'area' && surface !== 'time') return;

    let anchorMs = 0;
    if (surface === 'time') {
      const { first, last } = timeSlots(timeColumnHours(source));
      if (last - first < eventTimeStep) return;
      anchorMs = +dateAtMinute(day, Math.min(timeAtPoint(source, press.clientY), last - eventTimeStep));
    }

    if (stopDrag.current) {
      stopDrag.current();
      setSelection(undefined);
    }

    let started = false;
    let point = { x: press.clientX, y: press.clientY };
    let draft: EventSelection | undefined;

    const resolve = ({ x, y }: typeof point): EventSelection | undefined => {
      const cell = calendarCellAtPoint(viewport, x, y);
      const endDay = cell?.dataset.konaDropDay;
      if (!cell || !endDay || cell.dataset.konaDropSurface !== surface) return;

      if (surface === 'time') {
        const endpointMs = +dateAtMinute(endDay, timeAtPoint(cell, y));
        const startMs = Math.min(anchorMs, endpointMs);
        const endMs = Math.max(anchorMs, endpointMs, startMs + eventTimeStep * millisecondsPerMinute);
        return { surface, dates: { startDateTime: new Date(startMs), endDateTime: new Date(endMs) } };
      }

      const [startDate, lastDay] = day <= endDay ? [day, endDay] : [endDay, day];
      const endDate = addDays(lastDay, 1);
      if (lastDay < endDate) return { surface, dates: { startDate, endDate } };
    };

    function updatePreview() {
      const next = resolve(point);
      if (sameEventDates(next?.dates, draft?.dates)) return;
      draft = next;
      setSelection(next);
    }

    const scroll = createAutoScroll({ onScroll: updatePreview });

    function cleanup() {
      scroll.stop();
      viewport.removeEventListener('scroll', updatePreview, true);
      viewport.removeAttribute('data-kona-creating');
      stopDrag.current = undefined;
    }

    const stop = bindRangeDrag(viewport, press.nativeEvent, {
      onStart: () => {
        started = true;
        viewport.setAttribute('data-kona-creating', '');
        viewport.addEventListener('scroll', updatePreview, { capture: true, passive: true });
        if (touch) updatePreview();
      },
      onMove: ({ x, y }) => {
        point = { x, y };
        updatePreview();
        const { left, right, top, height, bottom } = viewport.getBoundingClientRect();
        if (x >= left && x < right && y >= top && y < bottom) {
          // Keep the sticky all-day row in place while scrolling to another day.
          scroll.update(x, surface === 'all-day' ? top + height / 2 : y);
        } else {
          scroll.stop();
        }
      },
      onEnd: ({ clientX, clientY }, canceled) => {
        const result = started && !canceled ? resolve({ x: clientX, y: clientY }) : undefined;
        cleanup();
        setSelection(undefined);
        if (!result) return;
        if (creationMode === 'event') callbacks.current.onEventCreate?.(result.dates);
        else if (result.surface === 'time') callbacks.current.onAreaCreate?.(result.dates);
      },
    });

    stopDrag.current = () => {
      stop();
      cleanup();
    };
  }

  return { selection, onPointerDown: enabled ? startSelection : undefined };
}
