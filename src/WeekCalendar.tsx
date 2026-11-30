import type { ISODate } from '@ui-sdk/core/date';
import type { ComponentType } from 'react';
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

export interface WeekCalendarVisibleRange {
  start: ISODate;
  end: ISODate;
}

const emptyEvents: readonly WeekCalendarEvent[] = [];

export interface WeekCalendarViewProps {
  date: ISODate;
  locale?: string;
  weekStartsOn?: number;
  events: readonly WeekCalendarEvent[];
  onDateChange: (date: ISODate) => void;
  onVisibleRangeChange?: (range: WeekCalendarVisibleRange) => void;
  onEventChange?: (dates: WeekCalendarEventDates, event: WeekCalendarEvent) => void;
  onEventSelect?: (event: WeekCalendarEvent) => void;
}

export interface WeekCalendarDaysViewProps extends WeekCalendarViewProps {
  view: keyof typeof daysCountByView;
  daysCount: (typeof daysCountByView)[keyof typeof daysCountByView];
}

export interface WeekCalendarProps extends Omit<WeekCalendarViewProps, 'events'> {
  view: WeekCalendarView;
  events?: readonly WeekCalendarEvent[];
  views?: {
    days?: ComponentType<WeekCalendarDaysViewProps>;
    month?: ComponentType<WeekCalendarViewProps>;
  };
  className?: string;
}

export function WeekCalendar({ view, views, events = emptyEvents, className, ...viewProps }: WeekCalendarProps) {
  const DaysView = views?.days ?? DefaultDaysView;
  const MonthView = views?.month ?? DefaultMonthView;
  return (
    <div
      className={className ? `kona-week-calendar ${className}` : 'kona-week-calendar'}
      data-view={view}
    >
      {view === WeekCalendarView.Month ? (
        <MonthView key={view} {...viewProps} events={events} />
      ) : (
        <DaysView key={view} {...viewProps} events={events} view={view} daysCount={daysCountByView[view]} />
      )}
    </div>
  );
}
