import { useMemo, useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventChange, KonaCalendarEventDates, KonaCalendarProps, KonaCalendarRecurrenceScope } from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';
import { scopeIncludes, scopedChanges } from './recurringChanges.js';

interface PendingEdit {
  changes: readonly KonaCalendarEventChange[];
  batch: boolean;
  series: KonaCalendarEventChange[];
  scopes: KonaCalendarRecurrenceScope[];
}

export function useRecurringEdits(
  events: readonly KonaCalendarEvent[],
  { onEventChange, onEventsChange }: Pick<KonaCalendarProps, 'onEventChange' | 'onEventsChange'>,
  onRecurringEventChange: KonaCalendarProps['onRecurringEventChange'],
) {
  const [pending, setPending] = useState<PendingEdit>();
  const prompt = pending?.series[pending.scopes.length];
  const displayedEvents = useMemo(() => {
    if (!pending) return events;
    const proposals = new Map(pending.changes.map(({ event, dates }) => [event.id, dates]));
    return events.map(event => {
      const dates = proposals.get(event.id);
      return dates ? withEventDates(event, dates) : event;
    });
  }, [events, pending]);

  function publish(changes: readonly KonaCalendarEventChange[], batch: boolean) {
    if (onEventsChange && (batch || !onEventChange)) onEventsChange(changes);
    else for (const { event, dates } of changes) onEventChange?.(dates, event);
  }

  function requestEdit(changes: readonly KonaCalendarEventChange[], batch: boolean) {
    const series = new Map<string, KonaCalendarEventChange>();
    for (const change of changes) {
      const id = change.event.recurringEventId;
      if (id && !series.has(id)) series.set(id, change);
    }
    if (series.size) setPending({ changes, batch, series: [...series.values()], scopes: [] });
    else publish(changes, batch);
  }

  function choose(scope: KonaCalendarRecurrenceScope) {
    if (!pending) return;
    const scopes = [...pending.scopes, scope];
    if (scopes.length < pending.series.length) {
      setPending({ ...pending, scopes });
      return;
    }
    setPending(undefined);
    const updates = new Map(pending.changes.map(change => [change.event.id, change]));
    pending.series.forEach((anchor, index) => {
      const choice = scopes[index];
      if (onRecurringEventChange) {
        onRecurringEventChange(anchor.dates, anchor.event, choice);
        for (const { event, dates } of pending.changes) {
          if (event.recurringEventId !== anchor.event.recurringEventId) continue;
          if (!scopeIncludes(anchor.event, event, choice)) onRecurringEventChange(dates, event, 'this');
          updates.delete(event.id);
        }
      } else {
        for (const change of scopedChanges(anchor, choice, events)) {
          updates.set(change.event.id, change);
        }
      }
    });
    if (updates.size) publish([...updates.values()], pending.batch || updates.size > 1);
  }

  const editable = !!(onEventChange || onEventsChange);
  return {
    edits: {
      events: displayedEvents,
      onEventChange: editable ? (dates: KonaCalendarEventDates, event: KonaCalendarEvent) => requestEdit([{ event, dates }], false) : undefined,
      onEventsChange: editable ? (changes: readonly KonaCalendarEventChange[]) => requestEdit(changes, true) : undefined,
    },
    picker: prompt && { change: prompt, onChoose: choose, onCancel: () => setPending(undefined) },
  };
}
