import type { KonaCalendarTimeFormat, KonaCalendarTimeZone } from '../KonaCalendar.js';
import { eventDurationMs, millisecondsPerMinute, type TimedEventDates } from './eventDates.js';

export function createEventTimeFormat(
  clock: Intl.DateTimeFormat,
  formatDuration: (minutes: number) => string,
) {
  return (dates: TimedEventDates) => {
    const { startDateTime, endDateTime } = dates;
    const minutes = Math.round(eventDurationMs(dates) / millisecondsPerMinute);
    return `${clock.format(startDateTime)} - ${clock.format(endDateTime)} (${formatDuration(minutes)})`;
  };
}

export function createDurationFormat(locale?: string) {
  const hours = new Intl.NumberFormat(locale, { style: 'unit', unit: 'hour', unitDisplay: 'narrow' });
  const minutes = new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'narrow' });
  return (total: number) => {
    const remainder = total % 60;
    if (!remainder) return hours.format(total / 60);
    if (total < 60) return minutes.format(total);
    return `${hours.format(Math.floor(total / 60))} ${minutes.format(remainder)}`;
  };
}

export function timeFormatOptions(timeFormat?: KonaCalendarTimeFormat): Intl.DateTimeFormatOptions {
  if (timeFormat === '24-hour') return { hourCycle: 'h23' };
  if (timeFormat === '12-hour') return { hour12: true };
  return {};
}

export function createClockFormat(
  locale?: string,
  timeFormat?: KonaCalendarTimeFormat,
  timeZone?: string,
  showMinutes = true,
) {
  return new Intl.DateTimeFormat(locale, {
    ...timeFormatOptions(timeFormat),
    timeZone,
    hour: timeFormat === '24-hour' ? '2-digit' : 'numeric',
    minute: showMinutes ? '2-digit' : undefined,
  });
}

export function timeZoneLabel(timeZone: string) {
  return (timeZone.split('/').at(-1) ?? timeZone).replaceAll('_', ' ');
}

export function createTimeZoneClocks(
  locale?: string,
  timeFormat?: KonaCalendarTimeFormat,
  timeZones?: readonly KonaCalendarTimeZone[],
) {
  if (!timeZones?.length) return [];
  const seen = new Set([Intl.DateTimeFormat().resolvedOptions().timeZone]);
  return timeZones.flatMap((zone) => {
    const { name, label } = typeof zone === 'string' ? { name: zone } : zone;
    let clock: Intl.DateTimeFormat;
    try {
      clock = createClockFormat(locale, timeFormat, name);
    } catch (error) {
      if (error instanceof RangeError) return [];
      throw error;
    }

    const timeZone = clock.resolvedOptions().timeZone;
    if (seen.has(timeZone)) return [];
    seen.add(timeZone);
    return [{ name, label: label ?? timeZoneLabel(name), clock }];
  });
}
