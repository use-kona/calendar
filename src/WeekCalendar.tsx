import type { ISODate } from '@ui-sdk/core/date';
import type { ComponentType } from 'react';
import { useState } from 'react';
import { DaysView as DefaultDaysView } from './views/DaysView.js';
import { MonthView as DefaultMonthView } from './views/MonthView.js';

export const WeekCalendarView = {
  Day: 'Day',
  Days3: 'Days3',
  WorkWeek: 'WorkWeek',
  Week: 'Week',
  Month: 'Month',
} as const;

export type WeekCalendarView = (typeof WeekCalendarView)[keyof typeof WeekCalendarView];

const daysCountByView = {
  Day: 1,
  Days3: 3,
  WorkWeek: 5,
  Week: 7,
} as const;

export type WeekCalendarEventDates =
  | { startDate: ISODate; endDate: ISODate }
  | { startDateTime: Date; endDateTime: Date };

export type WeekCalendarEvent = WeekCalendarEventDates & {
  id: string;
  title: string;
};

export type WeekCalendarEventChange = { event: WeekCalendarEvent; dates: WeekCalendarEventDates };

export type WeekCalendarArea = Extract<WeekCalendarEventDates, { startDateTime: Date }> & {
  id: string;
  title: string;
  color?: string;
};

export interface WeekCalendarVisibleRange {
  start: ISODate;
  end: ISODate;
}

/** Local wall-clock minutes since midnight, with an exclusive end. */
export interface WeekCalendarVisibleHours {
  startMinute: number;
  endMinute: number;
}

export type WeekCalendarTimeFormat = '12-hour' | '24-hour';

export type WeekCalendarTimeZone = string | { name: string; label?: string };

const emptyEvents: readonly WeekCalendarEvent[] = [];

export interface WeekCalendarViewProps {
  date: ISODate;
  locale?: string;
  weekStartsOn?: number;
  events: readonly WeekCalendarEvent[];
  eventDraft?: WeekCalendarEventDates;
  timeFormat?: WeekCalendarTimeFormat;
  onDateChange: (date: ISODate) => void;
  onVisibleRangeChange?: (range: WeekCalendarVisibleRange) => void;
  onEventCreate?: (dates: WeekCalendarEventDates) => void;
  onEventChange?: (dates: WeekCalendarEventDates, event: WeekCalendarEvent) => void;
  onEventsChange?: (changes: readonly WeekCalendarEventChange[]) => void;
  onEventSelect?: (event: WeekCalendarEvent) => void;
  selectedEventIds?: ReadonlySet<string>;
  onSelectedEventIdsChange?: (ids: ReadonlySet<string>) => void;
}

export interface WeekCalendarDaysViewProps extends WeekCalendarViewProps {
  view: keyof typeof daysCountByView;
  daysCount: (typeof daysCountByView)[keyof typeof daysCountByView];
  areas?: readonly WeekCalendarArea[];
  visibleHours?: WeekCalendarVisibleHours;
  /** Additional IANA time zones to display alongside local time. */
  timeZones?: readonly WeekCalendarTimeZone[];
}

export interface WeekCalendarProps extends Omit<WeekCalendarViewProps, 'events'> {
  view: WeekCalendarView;
  events?: readonly WeekCalendarEvent[];
  areas?: readonly WeekCalendarArea[];
  visibleHours?: WeekCalendarVisibleHours;
  timeZones?: readonly WeekCalendarTimeZone[];
  views?: {
    days?: ComponentType<WeekCalendarDaysViewProps>;
    month?: ComponentType<WeekCalendarViewProps>;
  };
  className?: string;
}

export function WeekCalendar({
  view, views, events = emptyEvents, areas, visibleHours, timeZones, className,
  selectedEventIds, onSelectedEventIdsChange, ...viewProps
}: WeekCalendarProps) {
  const [localSelection, setLocalSelection] = useState<ReadonlySet<string>>(() => new Set());
  const selection = selectedEventIds ?? localSelection;
  function changeSelection(ids: ReadonlySet<string>) {
    if (selectedEventIds === undefined) setLocalSelection(ids);
    onSelectedEventIdsChange?.(ids);
  }
  const selectionProps = { selectedEventIds: selection, onSelectedEventIdsChange: changeSelection };
  const { onEventsChange } = viewProps;
  const onEventChange = viewProps.onEventChange ?? (onEventsChange &&
    ((dates: WeekCalendarEventDates, event: WeekCalendarEvent) => onEventsChange([{ dates, event }])));
  const DaysView = views?.days ?? DefaultDaysView;
  const MonthView = views?.month ?? DefaultMonthView;
  return (
    <div
      className={className ? `kona-week-calendar ${className}` : 'kona-week-calendar'}
      data-view={view}
      onClickCapture={(click) => {
        if (!selection.size || click.altKey || !(click.target instanceof Element)) return;
        if (click.target.closest('[data-kona-event]') ||
          (!click.target.closest('button') && click.target.closest('[data-kona-drop-day]'))) {
          changeSelection(new Set());
        }
      }}
      onKeyDownCapture={(key) => {
        if (key.key === 'Escape' && selection.size) changeSelection(new Set());
      }}
    >
      {view === WeekCalendarView.Month ? (
        <MonthView key={view} {...viewProps} {...selectionProps} onEventChange={onEventChange} events={events} />
      ) : (
        <DaysView key={view} {...viewProps} {...selectionProps} onEventChange={onEventChange} events={events} areas={areas} visibleHours={visibleHours} timeZones={timeZones} view={view} daysCount={daysCountByView[view]} />
      )}
    </div>
  );
}
