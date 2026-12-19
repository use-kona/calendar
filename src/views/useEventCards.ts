import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { canChangeEvents } from '../eventPermissions.js';
import type {
  KonaCalendarEvent,
  KonaCalendarOccurrenceChange,
  KonaCalendarViewProps,
} from '../KonaCalendar.js';
import type { AllDayEventDates, AllDayResizePreview } from './eventDates.js';
import { createClockFormat, createDurationFormat, createEventTimeFormat } from './timeDisplay.js';
import { useCurrentMinute } from './useCurrentMinute.js';
import { useEventMovePreview } from './useEventMovePreview.js';

export function useEventCards({
  events,
  locale,
  timeFormat,
  selectedEventIds,
  onSelectedEventIdsChange,
  onEventsChange,
  onEventsDuplicate,
  onEventSelect,
  renderEvent,
  renderEventContextMenu,
}: KonaCalendarViewProps) {
  const now = useCurrentMinute();
  const clock = useMemo(() => createClockFormat(locale, timeFormat), [locale, timeFormat]);
  const formatDuration = useMemo(() => createDurationFormat(locale), [locale]);
  const formatEventTime = createEventTimeFormat(clock, formatDuration);

  const move = useEventMovePreview();
  const latest = useRef({ events, onEventsDuplicate });
  useLayoutEffect(() => {
    latest.current = { events, onEventsDuplicate };
  }, [events, onEventsDuplicate]);

  function duplicate(copies: readonly KonaCalendarOccurrenceChange[]) {
    const current = latest.current;
    if (canChangeEvents(copies, current.events)) current.onEventsDuplicate?.(copies);
  }

  const selectedEvents = useMemo(
    () => events.filter((event) => selectedEventIds?.has(event.id)),
    [events, selectedEventIds],
  );
  const [resizePreview, setResizePreview] = useState<AllDayResizePreview>();

  function previewResize(event: KonaCalendarEvent, dates?: AllDayEventDates) {
    if (dates) setResizePreview({ id: event.id, dates });
    else setResizePreview((current) => (current?.id === event.id ? undefined : current));
  }

  const cardProps = {
    now,
    locale,
    formatEventTime,
    move,
    selectedEvents,
    selectedEventIds,
    onSelectedEventIdsChange,
    onEventsChange,
    onEventsDuplicate: onEventsDuplicate ? duplicate : undefined,
    onEventSelect,
    renderEvent,
    renderEventContextMenu,
  };

  return { cardProps, resizePreview, previewResize, clock, formatDuration };
}

export type EventCards = ReturnType<typeof useEventCards>;
