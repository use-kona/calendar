import { useMemo, useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarViewProps } from '../KonaCalendar.js';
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
  onEventSelect,
  renderEvent,
  renderEventContextMenu,
}: KonaCalendarViewProps) {
  const now = useCurrentMinute();
  const clock = useMemo(() => createClockFormat(locale, timeFormat), [locale, timeFormat]);
  const formatDuration = useMemo(() => createDurationFormat(locale), [locale]);
  const formatEventTime = createEventTimeFormat(clock, formatDuration);

  const move = useEventMovePreview();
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
    onEventSelect,
    renderEvent,
    renderEventContextMenu,
  };

  return { cardProps, resizePreview, previewResize, clock, formatDuration };
}

export type EventCards = ReturnType<typeof useEventCards>;
