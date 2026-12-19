import { useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';
import { groupMoveChanges, type EventDragAction } from './eventMovement.js';

export function useEventMovePreview() {
  const [drag, setActiveDrag] = useState<{ action: EventDragAction; ids: Set<string> }>();
  const [preview, setPreview] = useState<ReadonlyMap<string, KonaCalendarEvent>>();

  function setDrag(action: EventDragAction | undefined, group: readonly KonaCalendarEvent[]) {
    setActiveDrag(action && { action, ids: new Set(group.map((member) => member.id)) });
  }

  function previewGroup(
    anchor: KonaCalendarEvent,
    group: readonly KonaCalendarEvent[],
    dates?: KonaCalendarEventDates,
  ) {
    if (!dates) {
      setPreview(undefined);
      return;
    }

    // Even stationary members need their own preview identity during a group move.
    const placements = groupMoveChanges(anchor, dates, group, 'copy');
    setPreview(new Map(placements.map(({ event, dates }) => [event.id, withEventDates(event, dates)])));
  }

  function isPreview(event: KonaCalendarEvent) {
    return preview?.get(event.id) === event;
  }

  return {
    preview,
    previewGroup,
    setDrag,
    copying: drag?.action === 'copy',
    isPreview,
    isMoving: (event: KonaCalendarEvent) =>
      drag?.action === 'move' && drag.ids.has(event.id) && !isPreview(event),
    keyFor: (event: KonaCalendarEvent) => `${isPreview(event) ? 'move' : 'event'}:${event.id}`,
  };
}

export type EventMovePreview = ReturnType<typeof useEventMovePreview>;
