import { useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';
import { groupMoveChanges } from './eventMovement.js';

export function useEventMovePreview() {
  const [movingIds, setMovingIds] = useState<ReadonlySet<string>>();
  const [preview, setPreview] = useState<ReadonlyMap<string, KonaCalendarEvent>>();

  function previewGroup(
    anchor: KonaCalendarEvent,
    group: readonly KonaCalendarEvent[],
    dates?: KonaCalendarEventDates,
  ) {
    if (!dates) {
      setPreview(undefined);
      return;
    }

    const changes = groupMoveChanges(anchor, dates, group);
    const placements = new Map(changes.map(({ event, dates }) => [event.id, dates]));

    // Even stationary members need their own preview identity during a group move.
    const projected = new Map<string, KonaCalendarEvent>();
    for (const member of group) {
      const placement = placements.get(member.id);
      projected.set(member.id, placement ? withEventDates(member, placement) : { ...member });
    }
    setPreview(projected);
  }

  function isPreview(event: KonaCalendarEvent) {
    return preview?.get(event.id) === event;
  }

  return {
    preview,
    previewGroup,
    setMovingIds,
    isPreview,
    isMoving: (event: KonaCalendarEvent) => movingIds?.has(event.id) && !isPreview(event),
    keyFor: (event: KonaCalendarEvent) => `${isPreview(event) ? 'move' : 'event'}:${event.id}`,
  };
}

export type EventMovePreview = ReturnType<typeof useEventMovePreview>;
