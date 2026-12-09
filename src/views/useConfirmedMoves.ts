import { useEffect, useMemo, useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarOccurrenceChange, KonaCalendarEventDates } from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';

interface ConfirmedMove {
  source: KonaCalendarEvent;
  destinations: KonaCalendarEventDates[];
}

function sameDates(a: KonaCalendarEventDates, b: KonaCalendarEventDates) {
  if ('startDate' in a) return 'startDate' in b && a.startDate === b.startDate && a.endDate === b.endDate;
  return 'startDateTime' in b && +a.startDateTime === +b.startDateTime && +a.endDateTime === +b.endDateTime;
}

export function useConfirmedMoves(events: readonly KonaCalendarEvent[]) {
  const [moves, setMoves] = useState(() => new Map<string, ConfirmedMove>());
  const { displayed, remaining } = useMemo(() => {
    if (!moves.size) return { displayed: events, remaining: moves };
    const remaining = new Map<string, ConfirmedMove>();
    const displayed = events.map(event => {
      let move = moves.get(event.id);
      if (!move) return event;
      if (event !== move.source) {
        // A replacement occurrence is authoritative. If it acknowledges an earlier
        // move, keep showing the later move that is still awaiting its update.
        const index = move.destinations.findIndex(dates => sameDates(dates, event));
        if (index < 0 || index === move.destinations.length - 1) return event;
        move = { source: event, destinations: move.destinations.slice(index + 1) };
      }
      remaining.set(event.id, move);
      return withEventDates(event, move.destinations[move.destinations.length - 1]);
    });
    return { displayed, remaining };
  }, [events, moves]);

  useEffect(() => {
    if (remaining === moves) return;
    // Drop acknowledged, replaced, and unloaded occurrences.
    if (moves.size !== remaining.size || [...remaining].some(([id, move]) => moves.get(id) !== move)) {
      setMoves(current => current === moves ? remaining : current);
    }
  }, [moves, remaining]);

  function keepPositions(changes: ReadonlyMap<string, KonaCalendarOccurrenceChange>) {
    const next = new Map(remaining);
    for (const source of events) {
      const change = changes.get(source.id);
      if (!change || sameDates(change.event, change.dates)) continue;
      const previous = remaining.get(source.id);
      next.set(source.id, { source, destinations: [...(previous?.destinations ?? []), change.dates] });
    }
    setMoves(next);
  }

  return { displayed, keepPositions };
}
