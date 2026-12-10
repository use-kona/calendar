import type { ISODate } from '@ui-sdk/core/date';
import type { ComponentPropsWithRef, HTMLAttributes, ReactElement, ReactNode, RefAttributes } from 'react';
import { cloneElement, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KonaCalendarExternalDrop } from './CalendarDrag.js';
import { ExternalDropPreviewContext } from './CalendarDrag.js';
import { useExternalDrop } from './views/useExternalDrop.js';
import { calendarViewDeclarations, KonaCalendarDaysCount } from './CalendarViews.js';
import { DaysView } from './views/DaysView.js';
import { MonthView } from './views/MonthView.js';
import { RecurrenceScopePicker } from './views/RecurrenceScopePicker.js';
import { RecurrencePreviewContext, type RecurrencePreview } from './views/RecurrencePreviewContext.js';
import { scopeIncludes } from './views/recurringChanges.js';
import { useRecurringEdits } from './views/useRecurringEdits.js';
import type { KonaCalendarEventPermissions } from './eventPermissions.js';
import { canDeleteEvents, eventDeletionAction, permittedRecurrenceScopes } from './eventPermissions.js';

export const KonaCalendarView = {
  Day: 'Day',
  Month: 'Month',
} as const;

export type KonaCalendarView = (typeof KonaCalendarView)[keyof typeof KonaCalendarView];

export type KonaCalendarEventDates =
  | { startDate: ISODate; endDate: ISODate }
  | { startDateTime: Date; endDateTime: Date };

export type KonaCalendarResponseStatus = 'needsAction' | 'tentative' | 'declined' | 'accepted';

export type KonaCalendarEvent = KonaCalendarEventDates & {
  /** Unique to this occurrence, including after a move or resize. */
  id: string;
  /** Shared ID of the recurring series that supplied this occurrence. */
  recurringEventId?: string;
  /** Original series slot, used to order occurrences even after rescheduling. */
  originalStart?: ISODate | Date;
  title: string;
  /** CSS accent color for the event. */
  color?: string;
  /** The current attendee's RSVP, when supplied by the calendar provider. */
  responseStatus?: KonaCalendarResponseStatus;
  /** Current viewer's capabilities. Omit to retain the default editable behavior. */
  permissions?: KonaCalendarEventPermissions;
};

export type KonaCalendarRecurrenceScope = 'this' | 'following' | 'all';

export type KonaCalendarOccurrenceChange = { event: KonaCalendarEvent; dates: KonaCalendarEventDates };

export type KonaCalendarEventChange = KonaCalendarOccurrenceChange & {
  scope: KonaCalendarRecurrenceScope;
};

export type KonaCalendarEventDeletion = {
  event: KonaCalendarEvent;
  scope: KonaCalendarRecurrenceScope;
  /** Removal only affects this calendar's copy; deletion cancels for everyone. */
  action: 'delete' | 'remove';
};

export type KonaCalendarCreationMode = 'event' | 'area';
export type KonaCalendarAreaDates = Extract<KonaCalendarEventDates, { startDateTime: Date }>;

export type KonaCalendarArea = KonaCalendarAreaDates & {
  id: string;
  title: string;
  color?: string;
};

type ContextMenuTrigger = ReactElement<HTMLAttributes<HTMLElement>>;

/** Preserve the supplied element's props, ref, and interaction children when customizing it. */
export type KonaCalendarEventRenderer = (
  event: KonaCalendarEvent,
  element: ReactElement<HTMLAttributes<HTMLElement> & RefAttributes<HTMLElement>>,
) => ReactElement;

/** Preserve the supplied element's props and ref when customizing it. */
export type KonaCalendarAreaRenderer = (
  area: KonaCalendarArea,
  element: ReactElement<ComponentPropsWithRef<'div'>>,
) => ReactElement;

export interface KonaCalendarEventMenuActions {
  /** Uses the recurrence scope picker when appropriate. */
  deleteEvent?: () => void;
  /** Label deleteEvent as "Remove from this calendar" when this is 'remove'. */
  deletionAction?: 'delete' | 'remove';
  /** Available when the target belongs to a multi-event selection. */
  deleteSelectedEvents?: () => void;
}

export interface KonaCalendarVisibleRange {
  start: ISODate;
  end: ISODate;
}

/** Local wall-clock minutes since midnight, with an exclusive end. */
export interface KonaCalendarVisibleHours {
  startMinute: number;
  endMinute: number;
}

export type KonaCalendarTimeFormat = '12-hour' | '24-hour';

export type KonaCalendarTimeZone = string | { name: string; label?: string };

const emptyEvents: readonly KonaCalendarEvent[] = [];

export interface KonaCalendarViewProps {
  date: ISODate;
  locale?: string;
  weekStartsOn?: number;
  events: readonly KonaCalendarEvent[];
  eventDraft?: KonaCalendarEventDates;
  timeFormat?: KonaCalendarTimeFormat;
  onDateChange: (date: ISODate) => void;
  onVisibleRangeChange?: (range: KonaCalendarVisibleRange) => void;
  onEventCreate?: (dates: KonaCalendarEventDates) => void;
  onEventsChange?: (changes: readonly KonaCalendarOccurrenceChange[], gesture?: 'move' | 'resize') => void;
  onEventsDelete?: (deletions: readonly KonaCalendarEventDeletion[]) => void;
  /** Customize each event segment and edit preview. Defaults to the built-in event card. */
  renderEvent?: KonaCalendarEventRenderer;
  renderEventContextMenu?: (event: KonaCalendarEvent, trigger: ContextMenuTrigger) => ReactElement;
  /** Built-in views pass the activated event element as an anchor for app-owned UI. */
  onEventSelect?: (event: KonaCalendarEvent, anchor?: HTMLElement) => void;
  selectedEventIds?: ReadonlySet<string>;
  onSelectedEventIdsChange?: (ids: ReadonlySet<string>) => void;
}

export interface KonaCalendarDaysViewProps extends KonaCalendarViewProps {
  daysCount: KonaCalendarDaysCount;
  creationMode?: KonaCalendarCreationMode;
  areas?: readonly KonaCalendarArea[];
  /** Customize each saved area segment. Defaults to the built-in stripe and hover label. */
  renderArea?: KonaCalendarAreaRenderer;
  renderAreaContextMenu?: (area: KonaCalendarArea, trigger: ContextMenuTrigger) => ReactElement;
  areaDraft?: KonaCalendarAreaDates;
  onAreaCreate?: (dates: KonaCalendarAreaDates) => void;
  visibleHours?: KonaCalendarVisibleHours;
  /** Additional IANA time zones to display alongside local time. */
  timeZones?: readonly KonaCalendarTimeZone[];
}

export interface KonaCalendarProps extends Omit<KonaCalendarViewProps, 'events' | 'onEventsChange' | 'renderEventContextMenu'> {
  /** Active view. With declared children, unavailable views fall back to the first child. */
  view?: KonaCalendarView;
  /** DailyView and/or MonthlyView declarations. No views are enabled implicitly. */
  children: ReactNode;
  events?: readonly KonaCalendarEvent[];
  onExternalDrop?: (drop: KonaCalendarExternalDrop) => void;
  onEventsChange?: (changes: readonly KonaCalendarEventChange[]) => void;
  renderEventContextMenu?: (event: KonaCalendarEvent, trigger: ContextMenuTrigger, actions: KonaCalendarEventMenuActions) => ReactElement;
  className?: string;
}

export function KonaCalendar(props: KonaCalendarProps) {
  const declarations = calendarViewDeclarations(props.children);
  const active = declarations.find(({ view }) => view === props.view) ?? declarations[0];
  const view = active?.view;
  const {
    view: _requestedView, children: _children, events = emptyEvents, className, onExternalDrop,
    selectedEventIds, onSelectedEventIdsChange, onEventsDelete,
    renderEventContextMenu: parentEventMenu, ...sharedProps
  } = props;
  const {
    daysCount = KonaCalendarDaysCount.Day, creationMode, areas, areaDraft, onAreaCreate,
    visibleHours, timeZones, renderArea, renderAreaContextMenu,
    renderEventContextMenu = parentEventMenu, ...presentation
  } = active?.props ?? {};
  const viewProps = { ...sharedProps, ...presentation };
  const external = useExternalDrop(onExternalDrop, view);
  const renderExternalPreview: KonaCalendarEventRenderer | undefined = external.preview
    ? (event, element) => {
      const previewProps: HTMLAttributes<HTMLElement> & { 'data-kona-external-preview': string } = {
        inert: true, 'aria-hidden': true, tabIndex: -1, 'data-kona-external-preview': '',
      };
      const card = event.id === external.preview?.id ? cloneElement(element, previewProps) : element;
      return viewProps.renderEvent ? viewProps.renderEvent(event, card) : card;
    } : viewProps.renderEvent;
  const [localSelection, setLocalSelection] = useState<ReadonlySet<string>>(() => new Set());
  const selection = selectedEventIds ?? localSelection;
  function changeSelection(ids: ReadonlySet<string>) {
    if (selectedEventIds === undefined) setLocalSelection(ids);
    onSelectedEventIdsChange?.(ids);
  }
  const { edits, picker, preview: editPreview } = useRecurringEdits(events, selection, viewProps.onEventsChange);
  const displayEvents = useMemo(() => external.preview ? [external.preview, ...edits.events] : edits.events, [edits.events, external.preview]);
  const [deletion, setDeletion] = useState<{ id: string; scope?: KonaCalendarRecurrenceScope }>();
  const pendingDelete = deletion && events.find(event => event.id === deletion.id);
  const deleteScopes = pendingDelete && onEventsDelete ? permittedRecurrenceScopes(pendingDelete, events, 'delete') : [];
  const deleteScope = deletion?.scope && deleteScopes.includes(deletion.scope) ? deletion.scope : undefined;
  const deletionContext = useRef({ events, onEventsDelete });
  useLayoutEffect(() => {
    deletionContext.current = { events, onEventsDelete };
    if (deletion && !deleteScopes.length) setDeletion(undefined);
  });
  const deletePreview = useMemo<RecurrencePreview | undefined>(() => {
    if (!pendingDelete || !deleteScope || !onEventsDelete) return;
    const occurrences = events.filter(other => scopeIncludes(pendingDelete, other, deleteScope));
    return { action: 'delete', eventIds: new Set(occurrences.map(other => other.id)) };
  }, [pendingDelete, deleteScope, events, onEventsDelete]);
  function confirmDeletes(deletions: readonly KonaCalendarEventDeletion[]) {
    if (!deletions.length) return;
    const current = deletionContext.current;
    if (!current.onEventsDelete) return;
    const byId = new Map(current.events.map(event => [event.id, event]));
    if (!canDeleteEvents(deletions, current.events)) return;
    setDeletion(undefined);
    current.onEventsDelete(deletions.map(deletion => ({ ...deletion, event: byId.get(deletion.event.id)! })));
    if (selection.size) {
      const remaining = new Set(selection);
      for (const other of events) {
        if (remaining.has(other.id) && deletions.some(({ event, scope }) => scopeIncludes(event, other, scope))) {
          remaining.delete(other.id);
        }
      }
      if (remaining.size !== selection.size) changeSelection(remaining);
    }
  }
  function requestDelete(event: KonaCalendarEvent) {
    const latest = deletionContext.current.events.find(other => other.id === event.id);
    const action = latest && eventDeletionAction(latest);
    if (!latest || !action || !deletionContext.current.onEventsDelete) return;
    if (action === 'delete' && latest.recurringEventId && !selection.has(latest.id)) setDeletion({ id: latest.id });
    else confirmDeletes([{ event: latest, scope: 'this', action }]);
  }
  const selectedEvents = useMemo(() => selection.size > 1 ? events.filter(event => selection.has(event.id)) : [], [events, selection]);
  const canDeleteSelection = selectedEvents.length > 1 && selectedEvents.every(event => eventDeletionAction(event));
  const renderEventMenu: KonaCalendarViewProps['renderEventContextMenu'] = renderEventContextMenu &&
    ((event, trigger) => event.id === external.preview?.id ? trigger : renderEventContextMenu(event, trigger, {
      deleteEvent: onEventsDelete && eventDeletionAction(event) ? () => requestDelete(event) : undefined,
      deletionAction: onEventsDelete ? eventDeletionAction(event) : undefined,
      deleteSelectedEvents: onEventsDelete && canDeleteSelection && selection.has(event.id)
        ? () => confirmDeletes(selectedEvents.map(event => ({ event, scope: 'this', action: eventDeletionAction(event)! })))
        : undefined,
    }));
  const scopePicker = pendingDelete && deleteScopes.length ? {
    event: pendingDelete,
    action: 'Delete' as const,
    scopes: deleteScopes,
    onPreview: (scope?: KonaCalendarRecurrenceScope) =>
      setDeletion(current => current && current.scope !== scope ? { ...current, scope } : current),
    onChoose: (scope: KonaCalendarRecurrenceScope) => confirmDeletes([{ event: pendingDelete, scope, action: 'delete' }]),
    onCancel: () => setDeletion(undefined),
  } : picker;
  const sharedViewProps = {
    ...viewProps,
    renderEvent: renderExternalPreview,
    ...edits,
    events: displayEvents,
    selectedEventIds: selection,
    onSelectedEventIdsChange: changeSelection,
    onEventsDelete: onEventsDelete && confirmDeletes,
    renderEventContextMenu: renderEventMenu,
  };
  return (
    <div
      ref={external.root}
      className={className ? `kona-scheduler ${className}` : 'kona-scheduler'}
      data-view={view}
      onClickCapture={(click) => {
        if (!selection.size || click.altKey || !(click.target instanceof Element)) return;
        if (click.target.closest('[data-kona-event]') ||
          (!click.target.closest('button') && click.target.closest('[data-kona-drop-day]'))) {
          changeSelection(new Set());
        }
      }}
      onKeyDownCapture={(key) => {
        if (key.key !== 'Escape' || scopePicker || !selection.size) return;
        if (key.target instanceof Element && key.target.closest('[role="menu"]')) return;
        changeSelection(new Set());
      }}
    >
      <ExternalDropPreviewContext.Provider value={external.preview?.id}>
        <RecurrencePreviewContext.Provider value={deletePreview ?? editPreview}>
          {view && (view === KonaCalendarView.Month ? (
            <MonthView key={view} {...sharedViewProps} />
          ) : (
            <DaysView
              key={view}
              {...sharedViewProps}
              daysCount={daysCount}
              creationMode={creationMode}
              areas={areas}
              renderArea={renderArea}
              areaDraft={areaDraft}
              onAreaCreate={onAreaCreate}
              renderAreaContextMenu={renderAreaContextMenu}
              visibleHours={visibleHours}
              timeZones={timeZones}
            />
          ))}
        </RecurrencePreviewContext.Provider>
      </ExternalDropPreviewContext.Provider>
      {scopePicker && <RecurrenceScopePicker key={scopePicker.event.id} {...scopePicker} />}
    </div>
  );
}
