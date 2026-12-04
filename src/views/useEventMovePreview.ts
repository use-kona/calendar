import { useState } from 'react';
import type { WeekCalendarEvent, WeekCalendarEventDates } from '../WeekCalendar.js';
import { groupMoveChanges } from './eventDates.js';

export function useEventMovePreview() {
  const [movingIds, setMovingIds] = useState<ReadonlySet<string>>();
  const [preview, setPreview] = useState<ReadonlyMap<string, WeekCalendarEvent>>();

  function previewGroup(anchor: WeekCalendarEvent, group: readonly WeekCalendarEvent[], dates?: WeekCalendarEventDates) {
    if (!dates) {
      setPreview(undefined);
      return;
    }
    const changes = groupMoveChanges(anchor, dates, group);
    const placements = new Map(changes.map(({ event, dates }) => [event.id, dates]));
    // Include members that stay in place, such as an all-day event during a time-only move.
    setPreview(new Map(group.map((member) => {
      const { id, title } = member;
      return [id, { id, title, ...(placements.get(id) ?? member) }];
    })));
  }

  function isPreview(event: WeekCalendarEvent) {
    return preview?.get(event.id) === event;
  }

  return {
    preview, previewGroup, setMovingIds, isPreview,
    isMoving: (event: WeekCalendarEvent) => movingIds?.has(event.id) && !isPreview(event),
    keyFor: (event: WeekCalendarEvent) => `${isPreview(event) ? 'move' : 'event'}:${event.id}`,
  };
}

export type EventMovePreview = ReturnType<typeof useEventMovePreview>;
