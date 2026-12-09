import { bindDrag, createAutoScroll, dragThreshold } from '@ui-sdk/core';
import { addDays } from '@ui-sdk/core/date';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { KonaCalendarDaysViewProps } from '../KonaCalendar.js';
import type { EventSurface } from './bindEventMove.js';
import { dayCellAtPoint } from './dayCellAtPoint.js';
import { dateAtMinute, eventTimeStep, snapEventMinute } from './eventDates.js';
import type { AllDayEventDates, TimedEventDates } from './eventDates.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';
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

function sameSelection(first?: EventSelection, second?: EventSelection) {
  if (first?.surface === 'time' && second?.surface === 'time') {
    return +first.dates.startDateTime === +second.dates.startDateTime
      && +first.dates.endDateTime === +second.dates.endDateTime;
  }
  if (first && second && first.surface !== 'time' && second.surface !== 'time') {
    return first.dates.startDate === second.dates.startDate && first.dates.endDate === second.dates.endDate;
  }
  return first === second;
}

function cellAtPoint(viewport: HTMLElement, surface: EventSurface, x: number, y: number) {
  if (surface === 'month') {
    if (!viewport.contains(viewport.ownerDocument.elementFromPoint(x, y))) return;
    return monthDayAtPoint(viewport, x, y);
  }
  const cell = dayCellAtPoint(viewport, x, y);
  if (cell?.dataset.konaDropSurface === surface) return cell;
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
    if (press.defaultPrevented || press.button !== 0 || !press.isPrimary || press.pointerType === 'touch') return;
    const viewport = press.currentTarget;
    const target = press.target;
    if (!(target instanceof Element) || target.closest('button, [data-kona-event], .kona-scheduler__month-overflow')) return;
    const source = target.closest<HTMLElement>(surfaceSelector);
    const day = source?.dataset.konaDropDay;
    if (!source || !day || !viewport.contains(source)) return;
    const surface = source.dataset.konaDropSurface;
    if (surface !== 'time' && surface !== 'all-day' && surface !== 'month') return;
    if (creationMode === 'area' && surface !== 'time') return;
    let anchor = 0;
    if (surface === 'time') {
      const { first, last } = timeSlots(timeColumnHours(source));
      if (last - first < eventTimeStep) return;
      anchor = +dateAtMinute(day, Math.min(timeAtPoint(source, press.clientY), last - eventTimeStep));
    }
    if (stopDrag.current) {
      stopDrag.current();
      setSelection(undefined);
    }

    let started = false;
    let point = { x: press.clientX, y: press.clientY };
    let draft: EventSelection | undefined;

    const resolve = ({ x, y }: typeof point): EventSelection | undefined => {
      const cell = cellAtPoint(viewport, surface, x, y);
      const endDay = cell?.dataset.konaDropDay;
      if (!cell || !endDay) return;

      if (surface === 'time') {
        const endpoint = +dateAtMinute(endDay, timeAtPoint(cell, y));
        const start = Math.min(anchor, endpoint);
        const end = Math.max(anchor, endpoint, start + eventTimeStep * 60_000);
        return { surface, dates: { startDateTime: new Date(start), endDateTime: new Date(end) } };
      }
      const [startDate, lastDay] = day <= endDay ? [day, endDay] : [endDay, day];
      const endDate = addDays(lastDay, 1);
      if (lastDay < endDate) return { surface, dates: { startDate, endDate } };
    };

    function updatePreview() {
      const next = resolve(point);
      if (sameSelection(next, draft)) return;
      draft = next;
      setSelection(next);
    }

    const scroll = createAutoScroll({ onScroll: updatePreview });
    function cleanup() {
      scroll.stop();
      viewport.removeEventListener('scroll', updatePreview);
      viewport.removeAttribute('data-kona-creating');
      stopDrag.current = undefined;
    }

    const stop = bindDrag(viewport, press.nativeEvent, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onStart: () => {
        started = true;
        viewport.setAttribute('data-kona-creating', '');
        viewport.addEventListener('scroll', updatePreview, { passive: true });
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
