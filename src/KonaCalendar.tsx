import type { ISODate } from '@ui-sdk/core/date';
import type { ComponentPropsWithRef, HTMLAttributes, ReactElement, ReactNode, RefAttributes } from 'react';
import { useMemo, useState } from 'react';

import type { KonaCalendarExternalDrop } from './CalendarDrag.js';
import { ExternalDropPreviewContext } from './CalendarDrag.js';
import { calendarViewDeclarations, KonaCalendarDaysCount } from './CalendarViews.js';
import { calendarStyle, type KonaCalendarColorScheme } from './colorScheme.js';
import type { KonaCalendarEventPermissions } from './eventPermissions.js';
import { CalendarTextContext, calendarTranslations, type KonaCalendarTranslations } from './translations.js';
import { DaysView } from './views/DaysView.js';
import { MonthView } from './views/MonthView.js';
import { RecurrencePreviewContext } from './views/RecurrencePreviewContext.js';
import { RecurrenceScopePicker } from './views/RecurrenceScopePicker.js';
import { Timeline } from './views/Timeline.js';
import { useEventDeletion } from './views/useEventDeletion.js';
import { externalPreviewRenderer, useExternalDrop } from './views/useExternalDrop.js';
import { useRecurringEdits } from './views/useRecurringEdits.js';

export const KonaCalendarView = {
  Day: 'Day',
  Month: 'Month',
  Timeline: 'Timeline',
} as const;

export type KonaCalendarView = (typeof KonaCalendarView)[keyof typeof KonaCalendarView];

export type KonaCalendarEventDates =
  { startDate: ISODate; endDate: ISODate } | { startDateTime: Date; endDateTime: Date };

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

export type KonaCalendarAreaChange = { area: KonaCalendarArea; dates: KonaCalendarAreaDates };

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
  /** Alt/Option-drop requests independent copies. The consumer assigns IDs and persists them. */
  onEventsDuplicate?: (copies: readonly KonaCalendarOccurrenceChange[]) => void;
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
  /** In area mode, open an app-owned editor for the activated stripe. */
  onAreaSelect?: (area: KonaCalendarArea, anchor: HTMLElement) => void;
  /** In area mode, enable moving and resizing saved areas. */
  onAreaChange?: (change: KonaCalendarAreaChange) => void;
  visibleHours?: KonaCalendarVisibleHours;
  /** Content on the right of each hidden-hours panel, separate from the expand/collapse button. */
  renderHiddenHoursAction?: (panel: { side: 'earlier' | 'later'; expanded: boolean }) => ReactNode;
  /** Additional IANA time zones to display alongside local time. */
  timeZones?: readonly KonaCalendarTimeZone[];
}

/** A draft from an external editor. The editor owns persistence and dismissal. */
export interface KonaCalendarRecurringEdit {
  eventId: string;
  details?: Partial<Pick<KonaCalendarEvent, 'title' | 'color'>>;
  /** Omit to keep existing dates, or pass null to unschedule. */
  dates?: KonaCalendarEventDates | null;
  /** Keep the chosen projection visible without the picker while the editor saves. */
  savingScope?: KonaCalendarRecurrenceScope;
  onChoose: (scope: KonaCalendarRecurrenceScope) => void;
  onCancel: () => void;
}

export interface KonaCalendarProps extends Omit<
  KonaCalendarViewProps,
  'events' | 'onEventsChange' | 'renderEventContextMenu'
> {
  /** Active view. With declared children, unavailable views fall back to the first child. */
  view?: KonaCalendarView;
  /** DailyView, MonthlyView or TimelineView declarations. No views are enabled implicitly. */
  children: ReactNode;
  events?: readonly KonaCalendarEvent[];
  recurringEdit?: KonaCalendarRecurringEdit;
  onExternalDrop?: (drop: KonaCalendarExternalDrop) => void;
  onEventsChange?: (changes: readonly KonaCalendarEventChange[]) => void;
  renderEventContextMenu?: (
    event: KonaCalendarEvent,
    trigger: ContextMenuTrigger,
    actions: KonaCalendarEventMenuActions,
  ) => ReactElement;
  colorScheme?: KonaCalendarColorScheme;
  translations?: Partial<KonaCalendarTranslations>;
  className?: string;
}

export function KonaCalendar(props: KonaCalendarProps) {
  const {
    children,
    view: requestedView,
    events = emptyEvents,
    className,
    colorScheme,
    translations,
    onExternalDrop,
    selectedEventIds,
    onSelectedEventIdsChange,
    onEventsDelete,
    onEventsChange,
    recurringEdit,
    renderEventContextMenu: parentEventMenu,
    ...sharedProps
  } = props;

  const declarations = calendarViewDeclarations(children);
  const active = declarations.find(({ view }) => view === requestedView) ?? declarations[0];
  const view = active?.view;
  const {
    renderEventContextMenu = parentEventMenu,
    daysCount = KonaCalendarDaysCount.Day,
    zoom,
    onZoomChange,
    getRowMarker,
    getRowLabel,
    getRowGroup,
    renderGroupHeader,
    ...options
  } = active?.props ?? {};
  const viewProps = { ...sharedProps, ...options };
  const text = useMemo(
    () => calendarTranslations(viewProps.locale, translations),
    [viewProps.locale, translations],
  );

  const [localSelection, setLocalSelection] = useState<ReadonlySet<string>>(() => new Set());
  const selection = selectedEventIds ?? localSelection;

  function changeSelection(ids: ReadonlySet<string>) {
    if (selectedEventIds === undefined) setLocalSelection(ids);
    onSelectedEventIdsChange?.(ids);
  }

  const external = useExternalDrop(onExternalDrop, view);
  const {
    edits,
    picker,
    preview: editPreview,
  } = useRecurringEdits(events, selection, onEventsChange, recurringEdit);
  const deletion = useEventDeletion(events, selection, changeSelection, onEventsDelete);
  const scopePicker = deletion.picker ?? picker;

  const displayEvents = useMemo(
    () => (external.preview ? [external.preview, ...edits.events] : edits.events),
    [edits.events, external.preview],
  );

  const sharedViewProps: KonaCalendarViewProps = {
    ...viewProps,
    onEventsChange: edits.onEventsChange,
    events: displayEvents,
    selectedEventIds: selection,
    onSelectedEventIdsChange: changeSelection,
    onEventsDelete: deletion.onEventsDelete,
    renderEvent: externalPreviewRenderer(external.preview, viewProps.renderEvent),
    renderEventContextMenu:
      renderEventContextMenu &&
      ((event, trigger) => {
        if (event.id === external.preview?.id) return trigger;
        return renderEventContextMenu(event, trigger, deletion.actionsFor(event));
      }),
  };

  return (
    <div
      ref={external.root}
      style={calendarStyle(colorScheme)}
      className={className ? `kona-scheduler ${className}` : 'kona-scheduler'}
      data-view={view}
      onClickCapture={(click) => {
        if (!selection.size || click.altKey || !(click.target instanceof Element)) return;
        if (
          click.target.closest('[data-kona-event]') ||
          (!click.target.closest('button') && click.target.closest('[data-kona-drop-day]'))
        ) {
          changeSelection(new Set());
        }
      }}
      onKeyDownCapture={(key) => {
        if (key.key !== 'Escape' || scopePicker || !selection.size) return;
        if (key.target instanceof Element && key.target.closest('[role="menu"]')) return;
        changeSelection(new Set());
      }}
    >
      <CalendarTextContext.Provider value={text}>
        <ExternalDropPreviewContext.Provider value={external.preview?.id}>
          <RecurrencePreviewContext.Provider value={deletion.preview ?? editPreview}>
            {view === KonaCalendarView.Day && <DaysView {...sharedViewProps} daysCount={daysCount} />}
            {view === KonaCalendarView.Month && <MonthView {...sharedViewProps} />}
            {view === KonaCalendarView.Timeline && (
              <Timeline
                {...sharedViewProps}
                zoom={zoom}
                onZoomChange={onZoomChange}
                getRowMarker={getRowMarker}
                getRowLabel={getRowLabel}
                getRowGroup={getRowGroup}
                renderGroupHeader={renderGroupHeader}
              />
            )}
          </RecurrencePreviewContext.Provider>
        </ExternalDropPreviewContext.Provider>
        {scopePicker && <RecurrenceScopePicker key={scopePicker.event.id} {...scopePicker} />}
      </CalendarTextContext.Provider>
    </div>
  );
}
