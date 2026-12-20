import {
  addDays,
  addMonths,
  dateParts,
  daysBetween,
  endOfMonth,
  formatDate,
  formatDateRange,
  type ISODate,
  startOfWeek,
} from '@ui-sdk/core/date';

import type { KonaCalendarTimelineZoom } from '../CalendarViews.js';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import { calendarTranslations } from '../translations.js';
import { createDatePeriods } from './datePeriods.js';
import type { AllDayEventDates } from './eventDates.js';

const columnWidths = { days: 80, weeks: 154, months: 186, quarters: 240 };

function monthIndex(date: ISODate) {
  const { year, month } = dateParts(date)!;
  return (year - 1) * 12 + month - 1;
}

function monthPeriods(count: number) {
  const indexOf = (date: ISODate) => Math.floor(monthIndex(date) / count);
  return {
    firstIndex: 0,
    lastIndex: indexOf('9999-12-31'),
    indexOf,
    dayAt: (index: number) => addMonths('0001-01-01', index * count),
  };
}

const months = monthPeriods(1);
const quarters = monthPeriods(3);

function columnPeriods(zoom: KonaCalendarTimelineZoom, weekStartsOn: number) {
  if (zoom === 'quarters') return quarters;
  if (zoom === 'months') return months;
  return createDatePeriods(zoom === 'weeks' ? 'week' : 'day', weekStartsOn);
}

export function timelinePeriods(zoom: KonaCalendarTimelineZoom, weekStartsOn: number) {
  const { firstIndex, lastIndex, indexOf, dayAt } = columnPeriods(zoom, weekStartsOn);

  function range(index: number) {
    const start = dayAt(index);
    switch (zoom) {
      case 'days':
        return { start, end: start };
      case 'weeks':
        return { start, end: addDays(start, 6) };
      case 'months':
        return { start, end: endOfMonth(start) };
      case 'quarters':
        return { start, end: endOfMonth(addMonths(start, 2)) };
    }
  }

  // Every column has equal width. Days occupy their actual fraction of the period.
  function position(date: ISODate) {
    const index = indexOf(date);
    if (zoom === 'days') return index;
    const { start, end } = range(index);
    return index + daysBetween(start, date) / (daysBetween(start, end) + 1);
  }

  function groupStart(day: ISODate) {
    if (zoom === 'days') return startOfWeek(day, weekStartsOn);
    if (zoom === 'quarters') return `${day.slice(0, 4)}-01-01`;
    return zoom === 'months' ? quarterStart(day) : months.dayAt(monthIndex(day));
  }

  function groupLabel(start: ISODate, locale?: string, compact = false, text = calendarTranslations(locale)) {
    if (zoom === 'months') return quarterLabel(start, text);
    if (zoom === 'quarters') return formatDate(start, locale, { year: 'numeric' });
    if (zoom === 'weeks') {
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
  return quarters.dayAt(quarters.indexOf(day));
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
