import type { ISODate } from '@ui-sdk/core/date';
import type { ComponentType } from 'react';
import { useState } from 'react';
import { DaysView as DefaultDaysView } from './views/DaysView.js';
import { MonthView as DefaultMonthView } from './views/MonthView.js';
import { RecurrenceScopePicker } from './views/RecurrenceScopePicker.js';
import { useRecurringEdits } from './views/useRecurringEdits.js';

export const KonaCalendarView = {
  Day: 'Day',
  Days3: 'Days3',
  WorkWeek: 'WorkWeek',
  Week: 'Week',
  Month: 'Month',
} as const;

export type KonaCalendarView = (typeof KonaCalendarView)[keyof typeof KonaCalendarView];

const daysCountByView = {
  Day: 1,
  Days3: 3,
  WorkWeek: 5,
  Week: 7,
} as const;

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
};

export type KonaCalendarRecurrenceScope = 'this' | 'following' | 'all';

export type KonaCalendarEventChange = { event: KonaCalendarEvent; dates: KonaCalendarEventDates };

export type KonaCalendarCreationMode = 'event' | 'area';
export type KonaCalendarAreaDates = Extract<KonaCalendarEventDates, { startDateTime: Date }>;

export type KonaCalendarArea = KonaCalendarAreaDates & {
  id: string;
  title: string;
  color?: string;
};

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
  creationMode?: KonaCalendarCreationMode;
  eventDraft?: KonaCalendarEventDates;
  timeFormat?: KonaCalendarTimeFormat;
  onDateChange: (date: ISODate) => void;
  onVisibleRangeChange?: (range: KonaCalendarVisibleRange) => void;
  onEventCreate?: (dates: KonaCalendarEventDates) => void;
  onEventChange?: (dates: KonaCalendarEventDates, event: KonaCalendarEvent) => void;
  onEventsChange?: (changes: readonly KonaCalendarEventChange[]) => void;
  onEventSelect?: (event: KonaCalendarEvent) => void;
  selectedEventIds?: ReadonlySet<string>;
  onSelectedEventIdsChange?: (ids: ReadonlySet<string>) => void;
}

export interface KonaCalendarDaysViewProps extends KonaCalendarViewProps {
  view: keyof typeof daysCountByView;
  daysCount: (typeof daysCountByView)[keyof typeof daysCountByView];
  areas?: readonly KonaCalendarArea[];
  areaDraft?: KonaCalendarAreaDates;
  onAreaCreate?: (dates: KonaCalendarAreaDates) => void;
  visibleHours?: KonaCalendarVisibleHours;
  /** Additional IANA time zones to display alongside local time. */
  timeZones?: readonly KonaCalendarTimeZone[];
}

export interface KonaCalendarProps extends Omit<KonaCalendarDaysViewProps, 'events' | 'view' | 'daysCount'> {
  view: KonaCalendarView;
  events?: readonly KonaCalendarEvent[];
  /** Persist a scoped edit on the provider, including occurrences outside the loaded range. */
  onRecurringEventChange?: (dates: KonaCalendarEventDates, event: KonaCalendarEvent, scope: KonaCalendarRecurrenceScope) => void;
  views?: {
    days?: ComponentType<KonaCalendarDaysViewProps>;
    month?: ComponentType<KonaCalendarViewProps>;
  };
  className?: string;
}

export function KonaCalendar({
  view, views, events = emptyEvents, areas, areaDraft, onAreaCreate, visibleHours, timeZones, className,
  selectedEventIds, onSelectedEventIdsChange, onRecurringEventChange, ...viewProps
}: KonaCalendarProps) {
  const [localSelection, setLocalSelection] = useState<ReadonlySet<string>>(() => new Set());
  const selection = selectedEventIds ?? localSelection;
  function changeSelection(ids: ReadonlySet<string>) {
    if (selectedEventIds === undefined) setLocalSelection(ids);
    onSelectedEventIdsChange?.(ids);
  }
  const selectionProps = { selectedEventIds: selection, onSelectedEventIdsChange: changeSelection };
  const { edits, picker } = useRecurringEdits(events, viewProps, onRecurringEventChange);
  const DaysView = views?.days ?? DefaultDaysView;
  const MonthView = views?.month ?? DefaultMonthView;
  return (
    <div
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
        if (key.key === 'Escape' && !picker && selection.size) changeSelection(new Set());
      }}
    >
      {view === KonaCalendarView.Month ? (
        <MonthView key={view} {...viewProps} {...selectionProps} {...edits} />
      ) : (
        <DaysView key={view} {...viewProps} {...selectionProps} {...edits} areas={areas} areaDraft={areaDraft} onAreaCreate={onAreaCreate} visibleHours={visibleHours} timeZones={timeZones} view={view} daysCount={daysCountByView[view]} />
      )}
      {picker && <RecurrenceScopePicker key={picker.change.event.id} {...picker} />}
    </div>
  );
}
