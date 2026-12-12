import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { canChangeEvents, permittedRecurrenceScopes } from '../eventPermissions.js';
import type {
  KonaCalendarEvent,
  KonaCalendarOccurrenceChange,
  KonaCalendarProps,
  KonaCalendarRecurrenceScope,
} from '../KonaCalendar.js';
import { withEventDates } from './eventDates.js';
import type { RecurrencePreview } from './RecurrencePreviewContext.js';
import { scopedChanges } from './recurringChanges.js';
import { useConfirmedMoves } from './useConfirmedMoves.js';

interface PendingEdit {
  change: KonaCalendarOccurrenceChange;
  previewScope?: KonaCalendarRecurrenceScope;
}

function byEventId(changes: readonly KonaCalendarOccurrenceChange[]) {
  return new Map(changes.map((change) => [change.event.id, change]));
}

export function useRecurringEdits(
  suppliedEvents: readonly KonaCalendarEvent[],
  selection: ReadonlySet<string>,
  onEventsChange: KonaCalendarProps['onEventsChange'],
) {
  const { displayed: events, keepPositions } = useConfirmedMoves(suppliedEvents);
  const [requested, setPending] = useState<PendingEdit>();
  const currentEvent = requested && suppliedEvents.find((event) => event.id === requested.change.event.id);
  const scopes =
    currentEvent && onEventsChange ? permittedRecurrenceScopes(currentEvent, suppliedEvents, 'modify') : [];
  const pending = scopes.length ? requested : undefined;
  const previewScope =
    pending?.previewScope && scopes.includes(pending.previewScope) ? pending.previewScope : 'this';

  const context = useRef({ events: suppliedEvents, onEventsChange });
  useLayoutEffect(() => {
    context.current = { events: suppliedEvents, onEventsChange };
    if (requested && !pending) setPending(undefined);
  });

  const projection = useMemo<{ events: readonly KonaCalendarEvent[]; preview?: RecurrencePreview }>(() => {
    if (!pending) return { events };
    const proposals = byEventId(scopedChanges(pending.change, previewScope, events));
    return {
      preview: { action: 'edit', editSourceId: pending.change.event.id, eventIds: new Set(proposals.keys()) },
      events: events.map((event) => {
        const change = proposals.get(event.id);
        return change ? withEventDates(event, change.dates) : event;
      }),
    };
  }, [events, pending, previewScope]);

  function requestEdit(
    changes: readonly KonaCalendarOccurrenceChange[],
    gesture: 'move' | 'resize' = 'move',
  ) {
    const current = context.current;
    if (!current.onEventsChange || !canChangeEvents(changes, current.events)) return;

    const [change] = changes;
    if (
      changes.length === 1 &&
      change.event.recurringEventId &&
      (gesture === 'resize' || !selection.has(change.event.id))
    ) {
      setPending({ change });
      return;
    }

    current.onEventsChange(changes.map((change) => ({ ...change, scope: 'this' })));
    if (changes.some((change) => change.event.recurringEventId)) keepPositions(byEventId(changes));
  }

  function choose(scope: KonaCalendarRecurrenceScope) {
    const current = context.current;
    const latest = pending && current.events.find((event) => event.id === pending.change.event.id);
    if (!pending || !latest || !current.onEventsChange) return;
    if (!permittedRecurrenceScopes(latest, current.events, 'modify').includes(scope)) return;

    setPending(undefined);
    current.onEventsChange([{ ...pending.change, scope }]);
    keepPositions(byEventId(scopedChanges(pending.change, scope, events)));
  }

  function preview(previewScope?: KonaCalendarRecurrenceScope) {
    setPending((current) =>
      current && current.previewScope !== previewScope ? { ...current, previewScope } : current,
    );
  }

  return {
    preview: projection.preview,
    edits: {
      events: projection.events,
      onEventsChange: onEventsChange ? requestEdit : undefined,
    },
    picker: pending && {
      ...pending.change,
      scopes,
      onPreview: preview,
      onChoose: choose,
      onCancel: () => setPending(undefined),
    },
  };
}
