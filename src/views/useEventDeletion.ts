import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { canDeleteEvents, eventDeletionAction, permittedRecurrenceScopes } from '../eventPermissions.js';
import type {
  KonaCalendarEvent,
  KonaCalendarEventDeletion,
  KonaCalendarEventMenuActions,
  KonaCalendarProps,
  KonaCalendarRecurrenceScope,
} from '../KonaCalendar.js';
import type { RecurrencePreview } from './RecurrencePreviewContext.js';
import { scopeIncludes } from './recurringChanges.js';

export function useEventDeletion(
  events: readonly KonaCalendarEvent[],
  selection: ReadonlySet<string>,
  changeSelection: (ids: ReadonlySet<string>) => void,
  onEventsDelete: KonaCalendarProps['onEventsDelete'],
) {
  const [deletion, setDeletion] = useState<{ id: string; scope?: KonaCalendarRecurrenceScope }>();
  const pendingDelete = deletion && events.find((event) => event.id === deletion.id);
  const deleteScopes =
    pendingDelete && onEventsDelete ? permittedRecurrenceScopes(pendingDelete, events, 'delete') : [];
  const deleteScope = deletion?.scope && deleteScopes.includes(deletion.scope) ? deletion.scope : undefined;

  // A consumer may keep a menu open while the provider replaces an occurrence.
  const deletionContext = useRef({ events, onEventsDelete });
  useLayoutEffect(() => {
    deletionContext.current = { events, onEventsDelete };
    if (deletion && !deleteScopes.length) setDeletion(undefined);
  }, [events, onEventsDelete, deletion, deleteScopes.length]);

  const deletePreview = useMemo<RecurrencePreview | undefined>(() => {
    if (!pendingDelete || !deleteScope || !onEventsDelete) return;
    const occurrences = events.filter((other) => scopeIncludes(pendingDelete, other, deleteScope));
    return { action: 'delete', eventIds: new Set(occurrences.map((other) => other.id)) };
  }, [pendingDelete, deleteScope, events, onEventsDelete]);

  function confirmDeletes(deletions: readonly KonaCalendarEventDeletion[]) {
    const current = deletionContext.current;
    if (!current.onEventsDelete || !canDeleteEvents(deletions, current.events)) return;

    const byId = new Map(current.events.map((event) => [event.id, event]));
    const confirmed = deletions.map((deletion) => ({ ...deletion, event: byId.get(deletion.event.id)! }));
    setDeletion(undefined);
    current.onEventsDelete(confirmed);

    if (!selection.size) return;

    const remaining = new Set(selection);
    for (const other of current.events) {
      if (!remaining.has(other.id)) continue;
      const deleted = confirmed.some(({ event, scope }) => scopeIncludes(event, other, scope));
      if (deleted) remaining.delete(other.id);
    }
    if (remaining.size !== selection.size) changeSelection(remaining);
  }

  function requestDelete(event: KonaCalendarEvent) {
    const latest = deletionContext.current.events.find((other) => other.id === event.id);
    const action = latest && eventDeletionAction(latest);
    if (!latest || !action || !deletionContext.current.onEventsDelete) return;

    if (action === 'delete' && latest.recurringEventId && !selection.has(latest.id)) {
      setDeletion({ id: latest.id });
      return;
    }

    confirmDeletes([{ event: latest, scope: 'this', action }]);
  }

  const selectedDeletions = useMemo(() => {
    if (!onEventsDelete || selection.size < 2) return;

    const deletions: KonaCalendarEventDeletion[] = [];
    for (const event of events) {
      if (!selection.has(event.id)) continue;
      const action = eventDeletionAction(event);
      if (!action) return;
      deletions.push({ event, scope: 'this', action });
    }
    if (deletions.length > 1) return deletions;
  }, [events, selection, onEventsDelete]);

  function actionsFor(event: KonaCalendarEvent): KonaCalendarEventMenuActions {
    const deletionAction = onEventsDelete ? eventDeletionAction(event) : undefined;
    return {
      deletionAction,
      deleteEvent: deletionAction ? () => requestDelete(event) : undefined,
      deleteSelectedEvents:
        selectedDeletions && selection.has(event.id) ? () => confirmDeletes(selectedDeletions) : undefined,
    };
  }

  const scopePicker =
    pendingDelete && deleteScopes.length
      ? {
          event: pendingDelete,
          action: 'Delete' as const,
          scopes: deleteScopes,
          onPreview: (scope?: KonaCalendarRecurrenceScope) =>
            setDeletion((current) => (current && current.scope !== scope ? { ...current, scope } : current)),
          onChoose: (scope: KonaCalendarRecurrenceScope) =>
            confirmDeletes([{ event: pendingDelete, scope, action: 'delete' }]),
          onCancel: () => setDeletion(undefined),
        }
      : undefined;

  return {
    actionsFor,
    picker: scopePicker,
    preview: deletePreview,
    onEventsDelete: onEventsDelete && confirmDeletes,
  };
}
