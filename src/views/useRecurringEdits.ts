import { useMemo, useState } from 'react';
import type { KonaCalendarEvent, KonaCalendarOccurrenceChange, KonaCalendarProps, KonaCalendarRecurrenceScope } from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';
import { scopedChanges } from './recurringChanges.js';
import type { RecurrencePreview } from './RecurrencePreviewContext.js';
import { useConfirmedMoves } from './useConfirmedMoves.js';

interface PendingEdit {
  change: KonaCalendarOccurrenceChange;
  previewScope?: KonaCalendarRecurrenceScope;
}

function byEventId(changes: readonly KonaCalendarOccurrenceChange[]) {
  return new Map(changes.map(change => [change.event.id, change]));
}

export function useRecurringEdits(
  suppliedEvents: readonly KonaCalendarEvent[],
  selection: ReadonlySet<string>,
  onEventsChange: KonaCalendarProps['onEventsChange'],
) {
  const { displayed: events, keepPositions } = useConfirmedMoves(suppliedEvents);
  const [pending, setPending] = useState<PendingEdit>();
  const projection = useMemo<{ events: readonly KonaCalendarEvent[]; preview?: RecurrencePreview }>(() => {
    if (!pending) return { events };
    const proposals = byEventId(scopedChanges(pending.change, pending.previewScope ?? 'this', events));
    return {
      preview: { action: 'edit', editSourceId: pending.change.event.id, eventIds: new Set(proposals.keys()) },
      events: events.map(event => {
        const change = proposals.get(event.id);
        return change ? withEventDates(event, change.dates) : event;
      }),
    };
  }, [events, pending]);

  function requestEdit(changes: readonly KonaCalendarOccurrenceChange[], gesture: 'move' | 'resize' = 'move') {
    if (!changes.length) return;
    const [change] = changes;
    if (changes.length === 1 && change.event.recurringEventId && (gesture === 'resize' || !selection.has(change.event.id))) {
      setPending({ change });
      return;
    }
    onEventsChange?.(changes.map(change => ({ ...change, scope: 'this' })));
    if (changes.some(change => change.event.recurringEventId)) keepPositions(byEventId(changes));
  }

  function choose(scope: KonaCalendarRecurrenceScope) {
    if (!pending) return;
    setPending(undefined);
    onEventsChange?.([{ ...pending.change, scope }]);
    keepPositions(byEventId(scopedChanges(pending.change, scope, events)));
  }

  function preview(previewScope?: KonaCalendarRecurrenceScope) {
    setPending(current => current && current.previewScope !== previewScope ? { ...current, previewScope } : current);
  }

  return {
    preview: projection.preview,
    edits: {
      events: projection.events,
      onEventsChange: onEventsChange ? requestEdit : undefined,
    },
    picker: pending && { ...pending.change, onPreview: preview, onChoose: choose, onCancel: () => setPending(undefined) },
  };
}
