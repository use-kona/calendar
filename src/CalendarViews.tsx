import { Children, Fragment, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type {
  KonaCalendarDaysViewProps,
  KonaCalendarEvent,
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

export type TimelineRowMarker = { icon: ReactNode; label: string } | { control: ReactNode };
export type TimelineRowLabel = { title: ReactNode; detail?: ReactNode };
export type TimelineRowGroup = { id: string; label: ReactNode };

export interface TimelineGroupHeaderProps {
  group: TimelineRowGroup;
  count: number;
  expanded: boolean;
  onToggle: () => void;
}

export type KonaCalendarTimelineViewOptions = KonaCalendarViewOptions & {
  /** Control the zoom level. Omit for local zoom starting at days. */
  zoom?: KonaCalendarTimelineZoom;
  /** Receive slider changes. A controlled zoom without this callback stays fixed. */
  onZoomChange?: (zoom: KonaCalendarTimelineZoom) => void;
  /** Replace the color dot with a labeled icon or an independently focusable control. */
  getRowMarker?: (event: KonaCalendarEvent) => TimelineRowMarker | undefined;
  /** Supply a custom title (such as a link) and optional detail beside the date range. */
  getRowLabel?: (event: KonaCalendarEvent) => TimelineRowLabel | undefined;
  /** Group rows by stable ID. Rows without a group appear first, without a header. */
  getRowGroup?: (event: KonaCalendarEvent) => TimelineRowGroup | undefined;
  /** Replace the pinned group header or return the built-in toggle for this group. */
  renderGroupHeader?: (props: TimelineGroupHeaderProps, defaultHeader: ReactElement) => ReactNode;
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
