import { Children, Fragment, isValidElement } from 'react';
import type { ReactNode } from 'react';
import type {
  KonaCalendarDaysViewProps,
  KonaCalendarProps,
  KonaCalendarView,
  KonaCalendarViewProps,
} from './KonaCalendar.js';

export const KonaCalendarTimelineZoom = {
  Days: 'days',
  Weeks: 'weeks',
  Months: 'months',
  Quarters: 'quarters',
} as const;

export type KonaCalendarTimelineZoom =
  (typeof KonaCalendarTimelineZoom)[keyof typeof KonaCalendarTimelineZoom];

export enum KonaCalendarDaysCount {
  Day = 'day',
  TwoDays = 'twoDays',
  ThreeDays = 'threeDays',
  WorkWeek = 'workWeek',
  Week = 'week',
}

const visibleDaysByCount: Record<KonaCalendarDaysCount, number> = {
  [KonaCalendarDaysCount.Day]: 1,
  [KonaCalendarDaysCount.TwoDays]: 2,
  [KonaCalendarDaysCount.ThreeDays]: 3,
  [KonaCalendarDaysCount.WorkWeek]: 5,
  [KonaCalendarDaysCount.Week]: 7,
};

export function dailyViewDaysCount(value: KonaCalendarDaysCount) {
  return visibleDaysByCount[value];
}

/** Shared presentation overrides for one declared view. */
export type KonaCalendarViewOptions = Pick<
  KonaCalendarViewProps,
  'locale' | 'weekStartsOn' | 'timeFormat' | 'renderEvent'
> &
  Pick<KonaCalendarProps, 'renderEventContextMenu'>;

export type KonaCalendarDaysViewOptions = KonaCalendarViewOptions &
  Pick<
    KonaCalendarDaysViewProps,
    | 'creationMode'
    | 'areas'
    | 'areaDraft'
    | 'onAreaCreate'
    | 'onAreaSelect'
    | 'onAreaChange'
    | 'renderArea'
    | 'renderAreaContextMenu'
    | 'visibleHours'
    | 'renderHiddenHoursAction'
    | 'timeZones'
  > & {
    /** Visible day preset. WorkWeek shows Monday through Friday. Defaults to Day. */
    daysCount?: KonaCalendarDaysViewProps['daysCount'];
  };

/** Declares a time-grid view with a configurable number of visible days. */
export function DailyView(_props: KonaCalendarDaysViewOptions) {
  return null;
}

/** Declares the month view inside KonaCalendar. */
export function MonthlyView(_props: KonaCalendarViewOptions) {
  return null;
}

export type KonaCalendarTimelineViewOptions = KonaCalendarViewOptions & {
  /** Timeline zoom level. Defaults to days. */
  zoom?: KonaCalendarTimelineZoom;
};

/** Declares an all-day timeline with one row per event. */
export function TimelineView(_props: KonaCalendarTimelineViewOptions) {
  return null;
}

const viewByComponent = new Map<unknown, KonaCalendarView>([
  [DailyView, 'Day'],
  [MonthlyView, 'Month'],
  [TimelineView, 'Timeline'],
]);

export interface CalendarViewDeclaration {
  view: KonaCalendarView;
  props: KonaCalendarDaysViewOptions & KonaCalendarTimelineViewOptions;
}

export function calendarViewDeclarations(children: ReactNode): CalendarViewDeclaration[] {
  const declarations: CalendarViewDeclaration[] = [];
  const seen = new Set<KonaCalendarView>();

  function collect(nodes: ReactNode) {
    Children.forEach(nodes, (child) => {
      if (child === null) return;
      if (!isValidElement<CalendarViewDeclaration['props'] & { children?: ReactNode }>(child)) {
        throw new Error('KonaCalendar children must be calendar view components.');
      }
      if (child.type === Fragment) {
        collect(child.props.children);
        return;
      }

      const view = viewByComponent.get(child.type);
      if (!view) throw new Error('KonaCalendar children must be DailyView, MonthlyView or TimelineView.');
      if (seen.has(view)) throw new Error(`KonaCalendar declares the ${view} view more than once.`);

      const daysCount = child.props.daysCount;
      if (
        view === 'Day' &&
        daysCount !== undefined &&
        (typeof daysCount !== 'string' || !Object.hasOwn(visibleDaysByCount, daysCount))
      ) {
        throw new Error('DailyView daysCount must be a KonaCalendarDaysCount enum value.');
      }

      const zoom = child.props.zoom;
      if (
        view === 'Timeline' &&
        zoom !== undefined &&
        !Object.values(KonaCalendarTimelineZoom).includes(zoom)
      ) {
        throw new Error('TimelineView zoom must be days, weeks, months or quarters.');
      }

      seen.add(view);
      declarations.push({ view, props: child.props });
    });
  }

  collect(children);
  return declarations;
}
