import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { KonaCalendarEventDates } from './KonaCalendar.js';
import type { CalendarDropSlot } from './views/calendarDropTarget.js';
import { createCalendarDrag } from './views/createCalendarDrag.js';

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
  step: (
    placement: ExternalPlacement,
    key: string,
    item: KonaCalendarExternalItem,
  ) => ExternalPlacement | undefined;
  preview: (placement?: ExternalPlacement, item?: KonaCalendarExternalItem) => void;
  drop: (drop: KonaCalendarExternalDrop) => void;
}

export const CalendarDragContext = createContext<ReturnType<typeof createCalendarDrag> | undefined>(
  undefined,
);
export const ExternalDropPreviewContext = createContext<string | undefined>(undefined);

export function CalendarDragProvider({ children }: { children: ReactNode }) {
  const [drag] = useState(createCalendarDrag);
  useLayoutEffect(() => () => drag.dispose(), [drag]);
  return <CalendarDragContext.Provider value={drag}>{children}</CalendarDragContext.Provider>;
}

export function useCalendarDraggable(
  item: KonaCalendarExternalItem,
  { disabled = false }: { disabled?: boolean } = {},
) {
  const drag = useContext(CalendarDragContext);
  if (!drag) throw new Error('useCalendarDraggable requires CalendarDragProvider.');
  const [isDragging, setDragging] = useState(false);
  const stop = useRef<() => void>(undefined);
  useLayoutEffect(() => () => stop.current?.(), [drag, disabled, item.id]);
  return {
    isDragging,
    dragProps: {
      'aria-description': disabled
        ? undefined
        : 'Drag to the calendar, or press Space to pick up. Arrow keys choose a slot, A toggles all day, Enter schedules, and Escape cancels.',
      'aria-disabled': disabled || undefined,
      'data-kona-external-draggable': disabled ? undefined : '',
      onDragStart(event: DragEvent<HTMLElement>) {
        event.preventDefault();
      },
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (disabled || event.button !== 0 || !event.isPrimary) return;
        stop.current = drag.start(event.currentTarget, item, setDragging, event.nativeEvent);
      },
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        if (
          disabled ||
          event.repeat ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          (event.key !== ' ' && event.key !== 'Enter')
        )
          return;
        event.preventDefault();
        stop.current = drag.start(event.currentTarget, item, setDragging);
      },
    },
  };
}
