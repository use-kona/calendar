import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';
import { dateAtMinute } from './eventDates.js';

function eventElapsedPercent(dates: KonaCalendarEventDates, now: Date | undefined) {
  if (!now) return '0%';
  const start = 'startDate' in dates ? dateAtMinute(dates.startDate) : dates.startDateTime;
  const end = 'endDate' in dates ? dateAtMinute(dates.endDate) : dates.endDateTime;
  if (now >= end) return '100%';
  if (now <= start) return '0%';
  return `${(100 * (+now - +start)) / (+end - +start)}%`;
}

export function eventProgressStyle(dates: KonaCalendarEventDates, now: Date | undefined) {
  const elapsed = eventElapsedPercent(dates, now);
  return {
    '--kona-event-elapsed': elapsed,
    '--kona-event-text-opacity': elapsed === '100%' ? '0.76' : '1',
  };
}

export function eventAppearance(
  event: KonaCalendarEvent,
  dates: KonaCalendarEventDates,
  now: Date | undefined,
) {
  return {
    ...eventProgressStyle(dates, now),
    '--kona-event-accent': event.color,
    '--kona-event-fill':
      event.color && 'color-mix(in srgb, var(--kona-event-accent) 20%, var(--kona-surface))',
  };
}
