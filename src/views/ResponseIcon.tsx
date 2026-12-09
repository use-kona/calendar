import type { KonaCalendarResponseStatus } from '../KonaCalendar.js';

const symbols = {
  accepted: 'M5 8l2 2 4-4',
  declined: 'M6 6l4 4m0-4-4 4',
  tentative: 'M6.2 6.4a1.8 1.8 0 0 1 3.6 0c0 1.2-1.8 1.3-1.8 2.7M8 11h.01',
  needsAction: 'M8 4.5V8l2.4 1.4',
} satisfies Record<KonaCalendarResponseStatus, string>;

export function ResponseIcon({ status }: { status?: KonaCalendarResponseStatus }) {
  if (!status) return null;
  return (
    <svg
      className="kona-scheduler__response-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="8" cy="8" r="6.5" />
      <path d={symbols[status]} />
    </svg>
  );
}
