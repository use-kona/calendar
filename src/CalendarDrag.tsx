import { announce, bindDrag, bindDragPreview, createAutoScroll, dragThreshold, prepareAnnouncements } from '@ui-sdk/core';
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { KonaCalendarEventDates } from './KonaCalendar.js';
import type { CalendarDropSlot } from './views/calendarDropTarget.js';

export interface KonaCalendarExternalItem {
  id: string;
  title: string;
  color?: string;
  /** Timed duration in minutes. Defaults to 30. */
  durationMinutes?: number;
  payload?: unknown;
}

export interface KonaCalendarExternalDrop {
  item: KonaCalendarExternalItem;
  dates: KonaCalendarEventDates;
}

export type ExternalPlacement = CalendarDropSlot & { dates: KonaCalendarEventDates };

export interface CalendarDropTarget {
  element: HTMLElement;
  atPoint: (x: number, y: number, item: KonaCalendarExternalItem) => ExternalPlacement | undefined;
  initial: (item: KonaCalendarExternalItem) => ExternalPlacement | undefined;
  step: (placement: ExternalPlacement, key: string, item: KonaCalendarExternalItem) => ExternalPlacement | undefined;
  preview: (placement?: ExternalPlacement, item?: KonaCalendarExternalItem) => void;
  drop: (drop: KonaCalendarExternalDrop) => void;
}

function sameDates(a: KonaCalendarEventDates, b: KonaCalendarEventDates) {
  return 'startDate' in a && 'startDate' in b ? a.startDate === b.startDate && a.endDate === b.endDate
    : 'startDateTime' in a && 'startDateTime' in b && +a.startDateTime === +b.startDateTime && +a.endDateTime === +b.endDateTime;
}

function createCalendarDrag() {
  const targets = new Set<CalendarDropTarget>();
  let cancel: (() => void) | undefined;
  let active: { target: CalendarDropTarget; placement: ExternalPlacement } | undefined;

  function place(target?: CalendarDropTarget, placement?: ExternalPlacement, item?: KonaCalendarExternalItem) {
    if (active && active.target === target && placement && sameDates(active.placement.dates, placement.dates)) return;
    if (active?.target !== target || !placement) active?.target.preview();
    active = target && placement ? { target, placement } : undefined;
    if (active) active.target.preview(active.placement, item);
  }

  function start(element: HTMLElement, item: KonaCalendarExternalItem, changed: (active: boolean) => void, down?: globalThis.PointerEvent) {
    cancel?.();
    const doc = element.ownerDocument;
    prepareAnnouncements(doc);
    let started = false;
    let finished = false;
    let pointer = down && { x: down.clientX, y: down.clientY };
    let preview: ReturnType<typeof bindDragPreview> | undefined;
    let scroll: ReturnType<typeof createAutoScroll> | undefined;
    let stop: (() => void) | undefined;

    function update() {
      if (!started || !pointer) return;
      let found = false;
      for (const target of Array.from(targets).reverse()) {
        const placement = target.atPoint(pointer.x, pointer.y, item);
        if (!placement) continue;
        place(target, placement, item);
        found = true;
        break;
      }
      if (!found) place();
      if (preview) {
        preview.move(pointer.x, pointer.y);
        preview.el.style.visibility = active ? 'hidden' : '';
      }
      if (!active) scroll?.stop();
    }

    function cleanup() {
      if (finished) return;
      finished = true;
      stop?.();
      scroll?.stop();
      preview?.remove();
      place();
      element.removeAttribute('data-kona-external-dragging');
      doc.removeEventListener('keydown', keydown, true);
      doc.removeEventListener('scroll', update, true);
      doc.defaultView?.removeEventListener('blur', abort);
      if (started) changed(false);
      started = false;
      if (cancel === abort) cancel = undefined;
    }

    function abort() {
      const wasStarted = started;
      cleanup();
      if (wasStarted) announce(`Canceled scheduling ${item.title}.`, { doc });
    }

    function finish() {
      const destination = active;
      const wasStarted = started;
      cleanup();
      if (destination) {
        destination.target.drop({ item, dates: destination.placement.dates });
        announce(`Scheduled ${item.title}.`, { doc });
      } else if (wasStarted) announce(`Canceled scheduling ${item.title}.`, { doc });
    }

    function describe() {
      if (!active) return;
      const dates = active.placement.dates;
      const date = 'startDate' in dates ? `${dates.startDate}, all day` : dates.startDateTime.toLocaleString();
      announce(`${item.title}, ${date}.`, { doc });
    }

    function keydown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Tab') { abort(); return; }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        abort();
        return;
      }
      if (down || !started || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) finish();
      } else if (active && (event.key.startsWith('Arrow') || event.key.toLowerCase() === 'a')) {
        event.preventDefault();
        event.stopPropagation();
        const placement = active.target.step(active.placement, event.key, item);
        if (placement) { place(active.target, placement, item); describe(); }
      }
    }

    function begin() {
      started = true;
      changed(true);
      element.setAttribute('data-kona-external-dragging', '');
      doc.addEventListener('keydown', keydown, true);
      doc.defaultView?.addEventListener('blur', abort);
      announce(`Picked up ${item.title}. ${down ? 'Drop onto the calendar.' : 'Use arrow keys to choose a slot, A to toggle all day, and Enter to schedule.'} Escape cancels.`, { doc });
    }

    cancel = abort;
    if (down) {
      stop = bindDrag(element, down, {
        threshold: dragThreshold,
        cancelOnEscape: true,
        onStart: () => {
          begin();
          preview = bindDragPreview(element, { x: down.clientX, y: down.clientY });
          scroll = createAutoScroll({ ignore: () => preview?.el, onScroll: update });
          doc.addEventListener('scroll', update, true);
        },
        onMove: ({ x, y }) => {
          pointer = { x, y };
          update();
          if (!active) return;
          const viewport = active.target.element.querySelector('.kona-scheduler__days, .kona-scheduler__month');
          const bounds = viewport?.getBoundingClientRect();
          scroll?.update(x, active.placement.targetSurface === 'all-day' && bounds ? bounds.top + bounds.height / 2 : y);
        },
        onEnd: (event, canceled) => {
          pointer = { x: event.clientX, y: event.clientY };
          if (canceled) abort();
          else { update(); finish(); }
        },
      });
    } else {
      for (const target of targets) {
        const placement = target.initial(item);
        if (placement) { begin(); place(target, placement, item); describe(); break; }
      }
      if (!started) cleanup();
    }
    return abort;
  }

  return {
    start,
    register(target: CalendarDropTarget) {
      targets.add(target);
      return () => {
        targets.delete(target);
        if (active?.target === target) cancel?.();
      };
    },
    dispose() { cancel?.(); targets.clear(); },
  };
}

export const CalendarDragContext = createContext<ReturnType<typeof createCalendarDrag> | undefined>(undefined);
export const ExternalDropPreviewContext = createContext<string | undefined>(undefined);

export function CalendarDragProvider({ children }: { children: ReactNode }) {
  const [drag] = useState(createCalendarDrag);
  useLayoutEffect(() => () => drag.dispose(), [drag]);
  return <CalendarDragContext.Provider value={drag}>{children}</CalendarDragContext.Provider>;
}

export function useCalendarDraggable(item: KonaCalendarExternalItem, { disabled = false }: { disabled?: boolean } = {}) {
  const drag = useContext(CalendarDragContext);
  if (!drag) throw new Error('useCalendarDraggable requires CalendarDragProvider.');
  const [isDragging, setDragging] = useState(false);
  const stop = useRef<() => void>(undefined);
  useLayoutEffect(() => () => stop.current?.(), [drag, disabled, item.id]);
  return {
    isDragging,
    dragProps: {
      'aria-description': disabled ? undefined : 'Drag to the calendar, or press Space to pick up. Arrow keys choose a slot, A toggles all day, Enter schedules, and Escape cancels.',
      'aria-disabled': disabled || undefined,
      'data-kona-external-draggable': disabled ? undefined : '',
      onDragStart(event: DragEvent<HTMLElement>) { event.preventDefault(); },
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (disabled || event.button !== 0 || !event.isPrimary) return;
        stop.current = drag.start(event.currentTarget, item, setDragging, event.nativeEvent);
      },
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        if (disabled || event.repeat || event.altKey || event.ctrlKey || event.metaKey || (event.key !== ' ' && event.key !== 'Enter')) return;
        event.preventDefault();
        stop.current = drag.start(event.currentTarget, item, setDragging);
      },
    },
  };
}
