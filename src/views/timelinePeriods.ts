import {
  addDays,
  addMonths,
  dateParts,
  daysBetween,
  endOfMonth,
  formatDate,
  formatDateRange,
  startOfWeek,
  type ISODate,
} from '@ui-sdk/core/date';
import type { KonaCalendarTimelineZoom } from '../CalendarViews.js';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import { calendarTranslations } from '../translations.js';
import { createDatePeriods } from './datePeriods.js';
import type { AllDayEventDates } from './eventDates.js';

const columnWidths = { days: 80, weeks: 154, months: 186, quarters: 76 };

function monthIndex(date: ISODate) {
  const { year, month } = dateParts(date)!;
  return (year - 1) * 12 + month - 1;
}

const months = {
  firstIndex: 0,
  lastIndex: monthIndex('9999-12-31'),
  indexOf: monthIndex,
  dayAt: (index: number) => addMonths('0001-01-01', index),
};

export function timelinePeriods(zoom: KonaCalendarTimelineZoom, weekStartsOn: number) {
  const weekly = zoom === 'weeks' || zoom === 'quarters';
  const periods = zoom === 'months' ? months : createDatePeriods(weekly ? 'week' : 'day', weekStartsOn);
  const { firstIndex, lastIndex, indexOf, dayAt } = periods;

  function range(index: number) {
    const start = dayAt(index);
    const end = zoom === 'months' ? endOfMonth(start) : dayAt(index, weekly ? 6 : 0);
    return { start, end };
  }

  // Every column has equal width. Days occupy their actual fraction of that week or month.
  function position(date: ISODate) {
    const index = indexOf(date);
    if (zoom === 'days') return index;
    const { start, end } = range(index);
    return index + daysBetween(start, date) / (daysBetween(start, end) + 1);
  }

  function groupStart(day: ISODate) {
    if (zoom === 'days') return startOfWeek(day, weekStartsOn);
    return zoom === 'months' ? quarterStart(day) : months.dayAt(monthIndex(day));
  }

  function groupLabel(start: ISODate, locale?: string, compact = false, text = calendarTranslations(locale)) {
    if (zoom === 'months') return quarterLabel(start, text);
    if (weekly) {
      return formatDate(start, locale, compact ? { month: 'short' } : { month: 'long', year: 'numeric' });
    }

    const week = text.week(weekNumber(start, weekStartsOn));
    if (compact) return week;
    return `${week}  ${shortDateRange(start, addDays(start, 6), locale)}`;
  }

  return {
    firstIndex,
    lastIndex,
    indexOf,
    range,
    position,
    groupStart,
    groupLabel,
    width: columnWidths[zoom],
  };
}

export function timelineEvents(events: readonly KonaCalendarEvent[]) {
  return events
    .filter(
      (event): event is KonaCalendarEvent & AllDayEventDates =>
        'startDate' in event && event.startDate < event.endDate,
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function shortDateRange(start: ISODate, end: ISODate, locale?: string) {
  const format = { month: 'short', day: 'numeric' } as const;
  // Intl includes the year when the range crosses New Year, even with month/day options.
  if (start.slice(0, 4) !== end.slice(0, 4)) {
    return `${formatDate(start, locale, format)} – ${formatDate(end, locale, format)}`;
  }
  return formatDateRange(start, end, locale, format);
}

export function quarterStart(day: ISODate) {
  const month = monthIndex(day);
  return months.dayAt(month - (month % 3));
}

export function quarterLabel(day: ISODate, text = calendarTranslations()) {
  const { year, month } = dateParts(day)!;
  return text.quarter(Math.ceil(month / 3), year);
}

function weekNumber(start: ISODate, weekStartsOn: number) {
  // Monday-first uses ISO weeks. Sunday-first counts the week containing January 1.
  const iso = weekStartsOn === 1;
  const year = addDays(start, iso ? 3 : 6).slice(0, 4);
  const first = startOfWeek(`${year}-01-${iso ? '04' : '01'}`, weekStartsOn);
  return 1 + Math.floor(daysBetween(first, start) / 7);
}
