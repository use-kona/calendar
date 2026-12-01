import type { WeekCalendarTimeFormat, WeekCalendarTimeZone } from '../WeekCalendar.js';

export function timeFormatOptions(timeFormat?: WeekCalendarTimeFormat): Intl.DateTimeFormatOptions {
  if (timeFormat === '24-hour') return { hourCycle: 'h23' };
  if (timeFormat === '12-hour') return { hour12: true };
  return {};
}

export function createClockFormat(locale?: string, timeFormat?: WeekCalendarTimeFormat, timeZone?: string, showMinutes = true) {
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

export function createTimeZoneClocks(locale?: string, timeFormat?: WeekCalendarTimeFormat, timeZones?: readonly WeekCalendarTimeZone[]) {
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
