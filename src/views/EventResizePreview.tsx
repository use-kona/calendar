import type { CSSProperties } from 'react';

import type { KonaCalendarEvent, KonaCalendarEventRenderer } from '../KonaCalendar.js';
import { eventAppearance } from './eventAppearance.js';
import { withEventDates } from './eventDates.js';
import type { AllDayEventDates } from './eventDates.js';
import { EventTitle } from './EventTitle.js';
import { ResponseIcon } from './ResponseIcon.js';

export function EventResizePreview({
  event,
  dates,
  now,
  style,
  month,
  renderEvent,
}: {
  event: KonaCalendarEvent;
  dates: AllDayEventDates;
  now: Date | undefined;
  style: CSSProperties;
  month?: boolean;
  renderEvent?: KonaCalendarEventRenderer;
}) {
  const projected = withEventDates(event, dates);
  const element = (
    <div
      className="kona-scheduler__event"
      style={{ ...style, ...eventAppearance(event, dates, now) } as CSSProperties}
      data-kona-month-span={month ? '' : undefined}
      data-kona-response={event.responseStatus}
      data-kona-all-day-resize-preview=""
      aria-hidden="true"
    >
      <EventTitle event={projected} />
      <ResponseIcon status={event.responseStatus} />
    </div>
  );
  return renderEvent ? renderEvent(projected, element) : element;
}
