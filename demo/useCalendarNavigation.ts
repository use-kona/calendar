import { addDays, addMonths, formatDate, formatDateRange, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { useCallback, useState } from 'react';
import { KonaCalendarDaysCount, KonaCalendarView, type KonaCalendarVisibleRange } from '../src/bundle.js';
import { dailyViewDaysCount } from '../src/CalendarViews.js';
import { weekStartsOn } from './demoEvents.js';

function headingFor(view: KonaCalendarView, date: string, locale: string, daysCount: KonaCalendarDaysCount) {
  if (view === KonaCalendarView.Month) return formatDate(date, locale, { month: 'long', year: 'numeric' });
  if (daysCount === KonaCalendarDaysCount.Day) return formatDate(date, locale);
  const workWeek = daysCount === KonaCalendarDaysCount.WorkWeek;
  const count = dailyViewDaysCount(daysCount);
  const start = workWeek || daysCount === KonaCalendarDaysCount.Week ? startOfWeek(date, weekStartsOn) : date;
  return formatDateRange(start, addDays(start, count - 1), locale);
}

export function useCalendarNavigation(locale: string) {
  const [date, setDate] = useState(() => todayDate());
  const [view, setView] = useState<KonaCalendarView>(KonaCalendarView.Day);
  const [daysCount, setDaysCount] = useState<KonaCalendarDaysCount>(KonaCalendarDaysCount.Week);
  const [calendarKey, setCalendarKey] = useState(0);
  const [visible, setVisible] = useState<{
    view: KonaCalendarView;
    daysCount: typeof daysCount;
    range: KonaCalendarVisibleRange;
  }>();
  const currentRange = visible?.view === view && visible.daysCount === daysCount ? visible.range : undefined;
  const visibleDate =
    view === KonaCalendarView.Month && currentRange
      ? addDays(currentRange.start, 6)
      : (currentRange?.start ?? date);
  const heading =
    currentRange && view !== KonaCalendarView.Month
      ? formatDateRange(currentRange.start, currentRange.end, locale)
      : headingFor(view, visibleDate, locale, daysCount);
  const updateVisibleRange = useCallback(
    (range: KonaCalendarVisibleRange) => {
      setVisible({ view, daysCount, range });
    },
    [view, daysCount],
  );

  function jumpToDate(next: string) {
    if (next === date) setCalendarKey((key) => key + 1);
    else setDate(next);
  }

  function navigate(direction: -1 | 1) {
    if (view === KonaCalendarView.Month) {
      jumpToDate(addMonths(visibleDate, direction));
      return;
    }

    const stepDays = daysCount === KonaCalendarDaysCount.WorkWeek ? 7 : dailyViewDaysCount(daysCount);
    jumpToDate(addDays(visibleDate, direction * stepDays));
  }

  return {
    date,
    setDate,
    view,
    setView,
    daysCount,
    setDaysCount,
    calendarKey,
    heading,
    updateVisibleRange,
    jumpToDate,
    navigate,
  };
}
