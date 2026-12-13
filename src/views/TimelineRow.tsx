import { addDays } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import type { CSSProperties } from 'react';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import { EventBlock } from './EventBlock.js';
import type { AllDayEventDates } from './eventDates.js';
import { EventResizePreview } from './EventResizePreview.js';
import { shortDateRange, type timelinePeriods } from './timelinePeriods.js';
import { periodCount, type useDateVirtualizer } from './useDateVirtualizer.js';
import type { EventCards } from './useEventCards.js';
import type { TimelineDirection } from './useTimelineShortcuts.js';

interface TimelineRowProps {
  event: KonaCalendarEvent & AllDayEventDates;
  cards: EventCards;
  direction?: TimelineDirection;
  periods: ReturnType<typeof timelinePeriods>;
  viewport: ReturnType<typeof useDateVirtualizer>;
}

export function TimelineRow({ event, cards, periods, viewport, direction }: TimelineRowProps) {
  const { cardProps, resizePreview, previewResize } = cards;
  const { locale, move, now, renderEvent } = cardProps;
  const { items, visible, size, reveal } = viewport;
  const moved = move.preview?.get(event.id);
  const resized = resizePreview?.id === event.id ? resizePreview.dates : undefined;
  const preview = moved && 'startDate' in moved ? moved : undefined;
  const labelDates = resized ?? preview ?? event;

  function bar(occurrence: TimelineRowProps['event'], resizeDates?: AllDayEventDates) {
    const dates = resizeDates ?? occurrence;
    const firstItem = items[0];
    if (!firstItem || !visible) return null;

    const origin = Number(firstItem.key) - firstItem.index;
    const start = periods.position(dates.startDate);
    const end = periods.position(dates.endDate);
    if (start >= origin + periodCount || end <= origin) return null;

    const first = Math.max(start, origin);
    const last = Math.min(end, origin + periodCount);
    const width = size / periodCount;
    const style = {
      left: (first - origin) * width,
      width: (last - first) * width,
      '--kona-timeline-offset': `${Math.max(0, visible.first - first) * width}px`,
    } as CSSProperties;

    if (resizeDates) {
      return (
        <EventResizePreview event={event} dates={dates} now={now} style={style} renderEvent={renderEvent} />
      );
    }

    const labelIndex = Math.max(Math.floor(first), Math.min(visible.first, Math.ceil(last) - 1));
    return (
      <EventBlock
        {...cardProps}
        surface="timeline"
        event={occurrence}
        day={labelIndex > start ? periods.range(labelIndex).start : dates.startDate}
        period={labelIndex}
        style={style}
        tabbable={!direction && start < visible.last + 1 && end > visible.first}
        allDayResizeStart={first === start ? dates.startDate : undefined}
        allDayResizeEnd={last === end ? addDays(dates.endDate, -1) : undefined}
        allDayResizeSource={!!resized}
        onAllDayResizePreview={previewResize}
        revealResizeDay={(day) => reveal(periods.indexOf(day))}
      />
    );
  }

  function showEvent() {
    const index = periods.indexOf(event.startDate);
    if (direction) viewport.jumpTo(index);
    else reveal(index);
  }

  return (
    <div
      className="kona-scheduler__timeline-row"
      style={{ '--kona-event-accent': event.color } as CSSProperties}
    >
      <Button
        className="kona-scheduler__timeline-label"
        aria-label={`Show ${event.title} on timeline`}
        onClick={showEvent}
      >
        <span>{event.title}</span>
        <small>{shortDateRange(labelDates.startDate, addDays(labelDates.endDate, -1), locale)}</small>
      </Button>
      <div className="kona-scheduler__timeline-bars">
        {bar(event)}
        {preview && bar(preview)}
        {resized && bar(event, resized)}
      </div>
      {direction && !preview && !resized && (
        <div className="kona-scheduler__timeline-shortcut" data-direction={direction}>
          <Button
            aria-label={`Scroll ${direction} to ${event.title}`}
            title={`Show ${event.title}`}
            onClick={() => {
              viewport.scroller.current?.focus({ preventScroll: true });
              showEvent();
            }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M10 4 6 8l4 4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Button>
        </div>
      )}
    </div>
  );
}
