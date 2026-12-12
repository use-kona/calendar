import type {
  KonaCalendarEvent,
  KonaCalendarEventDeletion,
  KonaCalendarOccurrenceChange,
  KonaCalendarRecurrenceScope,
} from './KonaCalendar.js';
import { scopeIncludes } from './views/recurringChanges.js';

/** Capabilities of the current viewer on this event's calendar copy. */
export interface KonaCalendarEventPermissions {
  /** Change shared event details, including moving and resizing. */
  canModify: boolean;
  /** Cancel the event for everyone (organizer's copy). */
  canDelete: boolean;
  /** Remove only this calendar's copy; does not cancel other guests' copies. */
  canRemove: boolean;
  /** Respond on behalf of this calendar's attendee. RSVP UI is app-owned. */
  canRespond: boolean;
}

export type GoogleCalendarAccessRole =
  | 'none'
  | 'freeBusyReader'
  | 'reader'
  | 'writerWithoutPrivateAccess'
  | 'writer'
  | 'owner';

/** A structural subset of Google's CalendarList and Event resources. */
export interface GoogleCalendarEventAccess {
  accessRole: GoogleCalendarAccessRole;
  event: {
    organizer?: { self?: boolean };
    attendees?: readonly { self?: boolean }[];
    guestsCanModify?: boolean;
    locked?: boolean;
    visibility?: string;
  };
}

/** `self` is relative to the calendar containing this copy, not the signed-in email. */
export function googleCalendarEventPermissions({
  accessRole,
  event,
}: GoogleCalendarEventAccess): KonaCalendarEventPermissions {
  const writable =
    accessRole === 'owner' ||
    accessRole === 'writer' ||
    (accessRole === 'writerWithoutPrivateAccess' && event.visibility !== 'private');
  const organizer = event.organizer?.self === true;
  const attendee = event.attendees?.some((person) => person.self) === true;

  return {
    canModify: writable && !event.locked && (organizer || (attendee && event.guestsCanModify === true)),
    canDelete: writable && organizer,
    canRemove: writable && !organizer,
    canRespond: writable && attendee && !organizer,
  };
}

/** Omitted capabilities retain the package's original editable-event behavior. */
export function canModifyEvent(event: KonaCalendarEvent) {
  return event.permissions?.canModify ?? true;
}

export function eventDeletionAction(event: KonaCalendarEvent): 'delete' | 'remove' | undefined {
  if (!event.permissions || event.permissions.canDelete) return 'delete';
  if (event.permissions.canRemove) return 'remove';
}

/** Reject an entire gesture if any member disappeared or lost permission. */
export function canChangeEvents(
  changes: readonly KonaCalendarOccurrenceChange[],
  events: readonly KonaCalendarEvent[],
) {
  const current = new Map(events.map((event) => [event.id, event]));
  return (
    changes.length > 0 &&
    changes.every((change) => {
      const event = current.get(change.event.id);
      return !!event && canModifyEvent(event);
    })
  );
}

export function permittedRecurrenceScopes(
  event: KonaCalendarEvent,
  events: readonly KonaCalendarEvent[],
  action: 'modify' | 'delete',
) {
  const permitted =
    action === 'modify'
      ? canModifyEvent
      : (other: KonaCalendarEvent) => eventDeletionAction(other) === 'delete';
  if (!permitted(event)) return [];

  const scopes: KonaCalendarRecurrenceScope[] = event.recurringEventId
    ? ['this', 'following', 'all']
    : ['this'];
  return scopes.filter((scope) =>
    events.every((other) => !scopeIncludes(event, other, scope) || permitted(other)),
  );
}

export function canDeleteEvents(
  deletions: readonly KonaCalendarEventDeletion[],
  events: readonly KonaCalendarEvent[],
) {
  if (!deletions.length) return false;

  const current = new Map(events.map((event) => [event.id, event]));
  return deletions.every(({ event, scope, action }) => {
    const latest = current.get(event.id);
    if (!latest || eventDeletionAction(latest) !== action) return false;
    if (action === 'remove') return scope === 'this';

    return permittedRecurrenceScopes(latest, events, 'delete').includes(scope);
  });
}
