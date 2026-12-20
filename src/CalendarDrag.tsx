import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, PointerEvent, ReactNode } from 'react';

import type { KonaCalendarEventDates } from './KonaCalendar.js';
import { calendarTranslations, type KonaCalendarTranslations } from './translations.js';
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

interface DragContext {
  drag: ReturnType<typeof createCalendarDrag>;
  text: KonaCalendarTranslations;
  locale?: string;
}

export const CalendarDragContext = createContext<DragContext | undefined>(undefined);
export const ExternalDropPreviewContext = createContext<string | undefined>(undefined);

interface CalendarDragProviderProps {
  children: ReactNode;
  locale?: string;
  translations?: Partial<KonaCalendarTranslations>;
}

export function CalendarDragProvider({ children, locale, translations }: CalendarDragProviderProps) {
  const [drag] = useState(createCalendarDrag);
  useLayoutEffect(() => () => drag.dispose(), [drag]);
  const context = useMemo(
    () => ({ drag, locale, text: calendarTranslations(locale, translations) }),
    [drag, locale, translations],
  );
  return <CalendarDragContext.Provider value={context}>{children}</CalendarDragContext.Provider>;
}

export function useCalendarDraggable(
  item: KonaCalendarExternalItem,
  { disabled = false }: { disabled?: boolean } = {},
) {
  const context = useContext(CalendarDragContext);
  if (!context) throw new Error('useCalendarDraggable requires CalendarDragProvider.');
  const { drag, text, locale } = context;
  const [isDragging, setDragging] = useState(false);
  const source = { item, changed: setDragging, text, locale };
  const stop = useRef<() => void>(undefined);
  useLayoutEffect(() => () => stop.current?.(), [drag, disabled, item.id]);
  return {
    isDragging,
    dragProps: {
      'aria-description': disabled ? undefined : text.dragInstructions,
      'aria-disabled': disabled || undefined,
      'data-kona-external-draggable': disabled ? undefined : '',
      onDragStart(event: DragEvent<HTMLElement>) {
        event.preventDefault();
      },
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (disabled || event.button !== 0 || !event.isPrimary) return;
        stop.current = drag.start(event.currentTarget, source, event.nativeEvent);
      },
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        if (
          disabled ||
          event.repeat ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          (event.key !== ' ' && event.key !== 'Enter')
        ) {
          return;
        }
        event.preventDefault();
        stop.current = drag.start(event.currentTarget, source);
      },
    },
  };
}
