import { useSyncExternalStore } from 'react';

import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { sameEventDates, withEventDates } from './eventDates.js';
import { type EventDragAction, groupMoveChanges } from './eventMovement.js';

type Preview = ReadonlyMap<string, KonaCalendarEvent>;
type Drag = { action: EventDragAction; group: readonly KonaCalendarEvent[]; ids: Set<string> };

// stackSpans breaks ties in input order. A copy precedes its own source, even on the same day.
export function createTrackLayout(events: readonly KonaCalendarEvent[]) {
  const order = new Map(events.map((event, index) => [event.id, index]));
  return (scheduled: readonly KonaCalendarEvent[], preview?: Preview) => {
    if (!preview) return scheduled;
    const projected = Array.from(preview.values()).filter((event) => order.has(event.id));
    return [...projected, ...scheduled].sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  };
}

export function createEventMoves() {
  const listeners = new Set<() => void>();
  let drag: Drag | undefined;

  function snapshot(active?: Drag, preview?: Preview, hasPreview = !!preview) {
    const isPreview = (event: KonaCalendarEvent) => preview?.get(event.id) === event;
    return {
      preview,
      hasPreview,
      previewGroup,
      setDrag,
      copying: active?.action === 'copy',
      isPreview,
      isMoving: (event: KonaCalendarEvent) =>
        active?.action === 'move' && active.ids.has(event.id) && !isPreview(event),
      keyFor: (event: KonaCalendarEvent) => `${isPreview(event) ? 'move' : 'event'}:${event.id}`,
    };
  }

  const idle = snapshot();
  let source = idle;
  let current = idle;

  function publish(next: typeof current) {
    if (current === next) return;
    current = next;
    for (const listener of listeners) listener();
  }

  function setDrag(action: EventDragAction | undefined, group: readonly KonaCalendarEvent[]) {
    drag = action && { action, group, ids: new Set(group.map((event) => event.id)) };
    source = drag ? snapshot(drag, undefined, current.hasPreview) : idle;
    publish(drag && current.preview ? snapshot(drag, current.preview) : source);
  }

  function previewGroup(
    anchor: KonaCalendarEvent,
    group: readonly KonaCalendarEvent[],
    dates?: KonaCalendarEventDates,
  ) {
    if (!drag) return;

    // Free the original lane only while the drag has a valid destination.
    if (!!dates !== source.hasPreview) source = snapshot(drag, undefined, !!dates);

    if (!dates) {
      publish(source);
      return;
    }

    // Reuse unchanged group members across slots, keeping previews distinct from originals.
    const placements = groupMoveChanges(anchor, dates, group, 'copy');
    const preview = new Map<string, KonaCalendarEvent>();
    for (const { event, dates } of placements) {
      const previous = current.preview?.get(event.id);
      preview.set(
        event.id,
        previous && sameEventDates(previous, dates) ? previous : withEventDates(event, dates),
      );
    }
    publish(snapshot(drag, preview));
  }

  // Only tracks containing a preview need its changing dates. The source keeps its own snapshot.
  function forTrack(inTrack: (event: KonaCalendarEvent) => boolean) {
    if (current.preview) {
      for (const event of current.preview.values()) {
        if (inTrack(event)) return current;
      }
    }
    return drag?.action === 'move' && drag.group.some(inTrack) ? source : idle;
  }

  return {
    idle,
    forTrack,
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type EventMoves = ReturnType<typeof createEventMoves>;
export type EventMovePreview = EventMoves['idle'];

export function useTrackMove(moves: EventMoves, inTrack: (event: KonaCalendarEvent) => boolean) {
  return useSyncExternalStore(
    moves.subscribe,
    () => moves.forTrack(inTrack),
    () => moves.idle,
  );
}
