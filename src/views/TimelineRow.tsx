import { addDays } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import type { CSSProperties } from 'react';

import type { TimelineRowLabel, TimelineRowMarker } from '../CalendarViews.js';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import { useCalendarText } from '../translations.js';
import { EventBlock } from './EventBlock.js';
import type { AllDayEventDates } from './eventDates.js';
import { EventResizePreview } from './EventResizePreview.js';
import { shortDateRange, type timelinePeriods } from './timelinePeriods.js';
import { periodCount, type useDateVirtualizer } from './useDateVirtualizer.js';
import type { EventCards } from './useEventCards.js';
import type { TimelineLabel } from './useTimelineLabels.js';

type TimelineEvent = KonaCalendarEvent & AllDayEventDates;

export function projectTimelineRow(
  event: TimelineEvent,
  moves: ReadonlyMap<string, KonaCalendarEvent> | undefined,
  resize: EventCards['resizePreview'],
) {
  const moved = moves?.get(event.id);
  const preview = moved && 'startDate' in moved ? moved : undefined;
  const resized = resize?.id === event.id ? resize.dates : undefined;
  return { event, preview, resized, dates: resized ?? preview ?? event };
}

interface TimelineRowProps {
  row: ReturnType<typeof projectTimelineRow>;
  marker?: TimelineRowMarker;
  rowLabel?: TimelineRowLabel;
  cards: EventCards;
  label?: TimelineLabel;
  periods: ReturnType<typeof timelinePeriods>;
  viewport: ReturnType<typeof useDateVirtualizer>;
}

export function TimelineRow({ row, cards, periods, viewport, label, marker, rowLabel }: TimelineRowProps) {
  const text = useCalendarText();
  const { event, preview, resized, dates: labelDates } = row;
  const { cardProps, previewResize } = cards;
  const { locale, now, renderEvent } = cardProps;
  const { items, visible, size, reveal } = viewport;
  const direction = label === 'left' || label === 'right' ? label : undefined;
  const action = text.showOnTimeline(event.title);
  const dateRange = shortDateRange(labelDates.startDate, addDays(labelDates.endDate, -1), locale);

  function bar(occurrence: TimelineEvent, resizeDates?: AllDayEventDates) {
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
      '--kona-bar-start': `${(first - origin) * width}px`,
      '--kona-bar-end': `${(last - origin) * width}px`,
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
      <div className="kona-scheduler__timeline-label">
        {marker && 'control' in marker ? (
          <div className="kona-scheduler__timeline-control">{marker.control}</div>
        ) : (
          <span className="kona-scheduler__timeline-marker" aria-hidden="true" title={marker?.label}>
            {marker?.icon}
          </span>
        )}
        <span className="kona-scheduler__timeline-title">{rowLabel?.title ?? event.title}</span>
        <div className="kona-scheduler__timeline-summary">
          <Button
            className="kona-scheduler__timeline-reveal"
            aria-label={marker && 'label' in marker ? `${action}, ${marker.label}` : action}
            onClick={showEvent}
          >
            <small title={dateRange}>{dateRange}</small>
          </Button>
          {rowLabel?.detail}
        </div>
      </div>
      <div className="kona-scheduler__timeline-bars" data-label={label}>
        {bar(event)}
        {preview && bar(preview)}
        {resized && bar(event, resized)}
      </div>
      {direction && !preview && !resized && (
        <div className="kona-scheduler__timeline-shortcut" data-direction={direction}>
          <Button
            aria-label={direction === 'left' ? text.scrollLeft(event.title) : text.scrollRight(event.title)}
            title={text.showEvent(event.title)}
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
            <span aria-hidden="true">{event.title}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
