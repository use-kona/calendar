import { useMemo, useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventChange, KonaCalendarEventDates, KonaCalendarProps, KonaCalendarRecurrenceScope } from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';
import { scopeIncludes, scopedChanges } from './recurringChanges.js';
import type { RecurrencePreview } from './RecurrencePreviewContext.js';
import { useConfirmedMoves } from './useConfirmedMoves.js';

interface PendingEdit {
  changes: readonly KonaCalendarEventChange[];
  batch: boolean;
  series: KonaCalendarEventChange[];
  scopes: KonaCalendarRecurrenceScope[];
  previewScope?: KonaCalendarRecurrenceScope;
}

function occurrenceUpdates(pending: PendingEdit, scopes: readonly KonaCalendarRecurrenceScope[], events: readonly KonaCalendarEvent[]) {
  const updates = new Map(pending.changes.map(change => [change.event.id, change]));
  scopes.forEach((scope, index) => {
    for (const change of scopedChanges(pending.series[index], scope, events)) {
      updates.set(change.event.id, change);
    }
  });
  return updates;
}

export function useRecurringEdits(
  suppliedEvents: readonly KonaCalendarEvent[],
  { onEventChange, onEventsChange }: Pick<KonaCalendarProps, 'onEventChange' | 'onEventsChange'>,
  onRecurringEventChange: KonaCalendarProps['onRecurringEventChange'],
) {
  const { displayed: events, keepPositions } = useConfirmedMoves(suppliedEvents);
  const [pending, setPending] = useState<PendingEdit>();
  const prompt = pending?.series[pending.scopes.length];
  const projection = useMemo<{ events: readonly KonaCalendarEvent[]; preview?: RecurrencePreview }>(() => {
    if (!pending) return { events };
    const scopes = pending.previewScope ? [...pending.scopes, pending.previewScope] : pending.scopes;
    const proposals = occurrenceUpdates(pending, scopes, events);
    return {
      preview: { action: 'edit', editSourceId: pending.changes[0].event.id, eventIds: new Set(proposals.keys()) },
      events: events.map(event => {
        const change = proposals.get(event.id);
        return change ? withEventDates(event, change.dates) : event;
      }),
    };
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
      setPending({ ...pending, scopes, previewScope: undefined });
      return;
    }
    setPending(undefined);
    const updates = occurrenceUpdates(pending, scopes, events);
    let changes: readonly KonaCalendarEventChange[];
    if (onRecurringEventChange) {
      pending.series.forEach((anchor, index) => {
        const choice = scopes[index];
        onRecurringEventChange(anchor.dates, anchor.event, choice);
        for (const { event, dates } of pending.changes) {
          if (event.recurringEventId !== anchor.event.recurringEventId) continue;
          if (!scopeIncludes(anchor.event, event, choice)) onRecurringEventChange(dates, event, 'this');
        }
      });
      changes = pending.changes.filter(change => !change.event.recurringEventId);
    } else {
      changes = [...updates.values()];
    }
    if (changes.length) publish(changes, pending.batch || changes.length > 1);
    keepPositions(updates);
  }

  function preview(previewScope?: KonaCalendarRecurrenceScope) {
    setPending(current => current && current.previewScope !== previewScope ? { ...current, previewScope } : current);
  }

  const editable = !!(onEventChange || onEventsChange);
  return {
    preview: projection.preview,
    edits: {
      events: projection.events,
      onEventChange: editable ? (dates: KonaCalendarEventDates, event: KonaCalendarEvent) => requestEdit([{ event, dates }], false) : undefined,
      onEventsChange: editable ? (changes: readonly KonaCalendarEventChange[]) => requestEdit(changes, true) : undefined,
    },
    picker: prompt && { ...prompt, onPreview: preview, onChoose: choose, onCancel: () => setPending(undefined) },
  };
}
