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
import { previewRecurringEdit, scopedChanges } from './recurringChanges.js';
import { useConfirmedMoves } from './useConfirmedMoves.js';

interface PendingEdit {
  change: KonaCalendarOccurrenceChange;
  draft?: KonaCalendarProps['recurringEdit'];
}

function byEventId(changes: readonly KonaCalendarOccurrenceChange[]) {
  return new Map(changes.map((change) => [change.event.id, change]));
}

export function useRecurringEdits(
  suppliedEvents: readonly KonaCalendarEvent[],
  selection: ReadonlySet<string>,
  onEventsChange: KonaCalendarProps['onEventsChange'],
  draft?: KonaCalendarProps['recurringEdit'],
) {
  const { displayed: events, keepPositions } = useConfirmedMoves(suppliedEvents);
  const [requested, setPending] = useState<PendingEdit>();
  const [hoveredScope, setHoveredScope] = useState<KonaCalendarRecurrenceScope>();
  const id = draft?.eventId ?? requested?.change.event.id;
  const currentEvent = id === undefined ? undefined : suppliedEvents.find((event) => event.id === id);
  const external = useMemo(() => {
    if (!draft || !currentEvent?.recurringEventId) return;
    return { change: { event: currentEvent, dates: draft.dates ?? currentEvent }, draft };
  }, [draft, currentEvent]);
  const scopes =
    currentEvent && (external || onEventsChange)
      ? permittedRecurrenceScopes(currentEvent, suppliedEvents, 'modify')
      : [];
  const edit = draft ? external : requested;
  const pending = scopes.length ? edit : undefined;
  const scope = draft?.savingScope ?? hoveredScope;
  const previewScope = scope && scopes.includes(scope) ? scope : 'this';

  const context = useRef({ events: suppliedEvents, onEventsChange });
  useLayoutEffect(() => {
    context.current = { events: suppliedEvents, onEventsChange };
    if (requested && (!pending || draft)) setPending(undefined);
    if (draft && !draft.savingScope && !pending) draft.onCancel();
    if (!pending && hoveredScope) setHoveredScope(undefined);
  }, [suppliedEvents, onEventsChange, requested, pending, draft, hoveredScope]);

  const projection = useMemo<{ events: readonly KonaCalendarEvent[]; preview?: RecurrencePreview }>(() => {
    if (!pending) return { events };
    if (pending.draft) return previewRecurringEdit(pending.change.event, pending.draft, previewScope, events);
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
    if (!pending || !latest) return;
    if (!permittedRecurrenceScopes(latest, current.events, 'modify').includes(scope)) return;

    if (pending.draft) return pending.draft.onChoose(scope);
    if (!current.onEventsChange) return;
    setPending(undefined);
    current.onEventsChange([{ ...pending.change, scope }]);
    keepPositions(byEventId(scopedChanges(pending.change, scope, events)));
  }

  return {
    preview: projection.preview,
    edits: {
      events: projection.events,
      onEventsChange: onEventsChange ? requestEdit : undefined,
    },
    picker:
      pending && !draft?.savingScope
        ? {
            ...pending.change,
            scopes,
            onPreview: setHoveredScope,
            onChoose: choose,
            onCancel: pending.draft?.onCancel ?? (() => setPending(undefined)),
          }
        : undefined,
  };
}
