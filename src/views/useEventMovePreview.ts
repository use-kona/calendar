import { useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { groupMoveChanges, withEventDates } from './eventDates.js';

export function useEventMovePreview() {
  const [movingIds, setMovingIds] = useState<ReadonlySet<string>>();
  const [preview, setPreview] = useState<ReadonlyMap<string, KonaCalendarEvent>>();

  function previewGroup(anchor: KonaCalendarEvent, group: readonly KonaCalendarEvent[], dates?: KonaCalendarEventDates) {
    if (!dates) {
      setPreview(undefined);
      return;
    }
    const changes = groupMoveChanges(anchor, dates, group);
    const placements = new Map(changes.map(({ event, dates }) => [event.id, dates]));
    // Include members that stay in place, such as an all-day event during a time-only move.
    setPreview(new Map(group.map((member) => {
      const dates = placements.get(member.id);
      return [member.id, dates ? withEventDates(member, dates) : { ...member }];
    })));
  }

  function isPreview(event: KonaCalendarEvent) {
    return preview?.get(event.id) === event;
  }

  return {
    preview, previewGroup, setMovingIds, isPreview,
    isMoving: (event: KonaCalendarEvent) => movingIds?.has(event.id) && !isPreview(event),
    keyFor: (event: KonaCalendarEvent) => `${isPreview(event) ? 'move' : 'event'}:${event.id}`,
  };
}

export type EventMovePreview = ReturnType<typeof useEventMovePreview>;
