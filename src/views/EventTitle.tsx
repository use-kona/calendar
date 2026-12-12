import type { KonaCalendarEvent } from '../KonaCalendar.js';

export function EventTitle({ event }: { event: KonaCalendarEvent }) {
  return (
    <span>
      {event.recurringEventId && (
        <svg
          className="kona-scheduler__repeat-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M2.5 7V6a2 2 0 0 1 2-2h8m-2.5-2.5L12.5 4 10 6.5M13.5 9v1a2 2 0 0 1-2 2h-8M6 9.5 3.5 12 6 14.5" />
        </svg>
      )}
      {event.title}
    </span>
  );
}
