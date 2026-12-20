import { addDays } from '@ui-sdk/core/date';
import {
  cloneElement,
  type HTMLAttributes,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { CalendarDragContext } from '../CalendarDrag.js';
import type {
  ExternalPlacement,
  KonaCalendarExternalDrop,
  KonaCalendarExternalItem,
} from '../CalendarDrag.js';
import type {
  KonaCalendarEvent,
  KonaCalendarEventDates,
  KonaCalendarEventRenderer,
} from '../KonaCalendar.js';
import { calendarCellAtPoint, calendarDropSlot } from './calendarDropTarget.js';
import type { CalendarDropSlot } from './calendarDropTarget.js';
import { hourViewport } from './dayScroll.js';
import { dateAtMinute, eventTimeStep, millisecondsPerMinute, timedRange } from './eventDates.js';
import { timeColumnHours, timePosition } from './timeGrid.js';

export function externalDropDates(
  slot: CalendarDropSlot,
  item: KonaCalendarExternalItem,
): KonaCalendarEventDates {
  if (slot.minute === undefined) {
    return { startDate: slot.destination, endDate: addDays(slot.destination, 1) };
  }

  const durationMinutes =
    item.durationMinutes !== undefined && Number.isFinite(item.durationMinutes) && item.durationMinutes > 0
      ? item.durationMinutes
      : 30;
  const startDateTime = dateAtMinute(slot.destination, slot.minute);
  return timedRange(startDateTime, durationMinutes * millisecondsPerMinute);
}

function placementAt(
  cell: HTMLElement,
  y: number,
  item: KonaCalendarExternalItem,
): ExternalPlacement | undefined {
  const slot = calendarDropSlot(cell, y);
  return slot && { ...slot, dates: externalDropDates(slot, item) };
}

function visibleCell(viewport: HTMLElement, surface: string) {
  const view = viewport.getBoundingClientRect();
  const contentTop =
    viewport.querySelector('.kona-scheduler__month-weekdays')?.getBoundingClientRect().bottom ?? view.top;
  const gutter = Number.parseFloat(getComputedStyle(viewport).getPropertyValue('--kona-time-gutter')) || 0;
  return Array.from(viewport.querySelectorAll<HTMLElement>(`[data-kona-drop-surface="${surface}"]`)).find(
    (cell) => {
      const bounds = cell.getBoundingClientRect();
      return (
        bounds.right > view.left + gutter + 1 &&
        bounds.left < view.right - 1 &&
        bounds.bottom > contentTop + 1 &&
        bounds.top < view.bottom
      );
    },
  );
}

function keyboardDayOffset(key: string, rtl: boolean) {
  if (key === 'ArrowUp') return -7;
  if (key === 'ArrowDown') return 7;

  const direction = key === 'ArrowLeft' ? -1 : 1;
  return rtl ? -direction : direction;
}

function keyboardPlacement(
  viewport: HTMLElement,
  item: KonaCalendarExternalItem,
  current?: ExternalPlacement,
  key?: string,
) {
  const month = viewport.classList.contains('kona-scheduler__month');
  const timeline = viewport.classList.contains('kona-scheduler__timeline');
  const defaultSurface = timeline ? 'all-day' : 'time';
  let surface = current?.targetSurface ?? (month ? 'month' : defaultSurface);
  if (!month && !timeline && key?.toLowerCase() === 'a') surface = surface === 'time' ? 'all-day' : 'time';
  let cell = current
    ? viewport.querySelector<HTMLElement>(
        `[data-kona-drop-surface="${surface}"][data-kona-drop-day="${current.destination}"]`,
      )
    : visibleCell(viewport, surface);
  if (!cell) return;

  let minute = current?.minute ?? 9 * 60;
  if (key === 'ArrowLeft' || key === 'ArrowRight' || (month && (key === 'ArrowUp' || key === 'ArrowDown'))) {
    const cells = Array.from(viewport.querySelectorAll<HTMLElement>(`[data-kona-drop-surface="${surface}"]`));
    const rtl = month && getComputedStyle(viewport).direction === 'rtl';
    const delta = keyboardDayOffset(key, rtl);
    cell = cells[cells.indexOf(cell) + delta];
    if (!cell) return;
  } else if (surface === 'time' && (key === 'ArrowUp' || key === 'ArrowDown')) {
    minute += key === 'ArrowUp' ? -eventTimeStep : eventTimeStep;
  }

  const bounds = cell.getBoundingClientRect();
  let y = bounds.top + bounds.height / 2;
  if (surface === 'time') {
    const hours = timeColumnHours(cell);
    y = bounds.top + timePosition(minute, hours) * bounds.height;
  }
  const placement = placementAt(cell, y, item);
  if (!placement) return;
  revealPlacement(viewport, placement, y);
  return placement;
}

function revealPlacement(
  viewport: HTMLElement,
  { bounds, targetSurface: surface }: ExternalPlacement,
  y: number,
) {
  const view = viewport.getBoundingClientRect();
  const gutter = Number.parseFloat(getComputedStyle(viewport).getPropertyValue('--kona-time-gutter')) || 0;
  if (bounds.left < view.left + gutter) viewport.scrollLeft += bounds.left - view.left - gutter;
  else if (bounds.right > view.right) viewport.scrollLeft += bounds.right - view.right;
  if (surface === 'time') {
    const time = hourViewport(viewport);
    if (!time) return;
    const { scroller: hours, inset, height } = time;
    const top = hours.getBoundingClientRect().top + hours.clientTop + inset;
    const bottom = top + height;
    if (y < top + 16) hours.scrollTop -= top + 16 - y;
    else if (y > bottom - 32) hours.scrollTop += y - bottom + 32;
  } else if (surface === 'month') {
    const header =
      viewport.querySelector('.kona-scheduler__month-weekdays')?.getBoundingClientRect().bottom ?? view.top;
    if (bounds.top < header) viewport.scrollTop -= header - bounds.top;
    else if (bounds.bottom > view.bottom) viewport.scrollTop += bounds.bottom - view.bottom;
  }
}

export function useExternalDrop(
  onExternalDrop: ((drop: KonaCalendarExternalDrop) => void) | undefined,
  view: string | undefined,
) {
  const drag = useContext(CalendarDragContext)?.drag;
  if (onExternalDrop && !drag) throw new Error('onExternalDrop requires CalendarDragProvider.');

  const root = useRef<HTMLDivElement>(null);
  const callback = useRef(onExternalDrop);
  const id = useId();
  const [preview, setPreview] = useState<KonaCalendarEvent>();
  useLayoutEffect(() => {
    callback.current = onExternalDrop;
  });

  const enabled = !!onExternalDrop;
  useLayoutEffect(() => {
    const element = root.current;
    if (!drag || !enabled || !element) return;

    const viewport = () =>
      element.querySelector<HTMLElement>('.kona-scheduler__days, .kona-scheduler__month');
    return drag.register({
      element,
      atPoint(x, y, item) {
        const view = viewport();
        const cell = view && calendarCellAtPoint(view, x, y);
        return cell ? placementAt(cell, y, item) : undefined;
      },
      initial(item) {
        const view = viewport();
        return view ? keyboardPlacement(view, item) : undefined;
      },
      step(current, key, item) {
        const view = viewport();
        return view ? keyboardPlacement(view, item, current, key) : undefined;
      },
      preview(placement, item) {
        setPreview(
          placement && item ? { id, title: item.title, color: item.color, ...placement.dates } : undefined,
        );
        element.toggleAttribute('data-kona-external-over', !!placement);
      },
      drop(drop) {
        callback.current?.(drop);
      },
    });
  }, [drag, enabled, id, view]);
  return { root, preview };
}

const previewProps: HTMLAttributes<HTMLElement> & { 'data-kona-external-preview': string } = {
  inert: true,
  'aria-hidden': true,
  tabIndex: -1,
  'data-kona-external-preview': '',
};

export function externalPreviewRenderer(
  preview: KonaCalendarEvent | undefined,
  renderEvent?: KonaCalendarEventRenderer,
): KonaCalendarEventRenderer | undefined {
  if (!preview) return renderEvent;

  return (event, element) => {
    const card = event.id === preview.id ? cloneElement(element, previewProps) : element;
    return renderEvent ? renderEvent(event, card) : card;
  };
}
