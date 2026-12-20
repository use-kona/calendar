import { stackSpans } from '@ui-sdk/core';
import { type CSSProperties, memo, useMemo } from 'react';

import type { KonaCalendarEvent } from '../KonaCalendar.js';
import type { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import type { AllDayEventDates } from './eventDates.js';
import { EventResizePreview } from './EventResizePreview.js';
import { periodCount, type useDateVirtualizer } from './useDateVirtualizer.js';
import type { DayEventCards } from './useEventCards.js';
import { useTrackMove } from './useEventMovePreview.js';

interface AllDayTrackProps {
  events: readonly KonaCalendarEvent[];
  viewport: ReturnType<typeof useDateVirtualizer>;
  periods: ReturnType<typeof createDatePeriods>;
  cards: DayEventCards;
}

export function AllDayTrack({ events, viewport, periods, cards }: AllDayTrackProps) {
  const { items, visible, size } = viewport;
  const { moves, resizePreview, layout } = cards;
  const move = useTrackMove(moves, (event) => 'startDate' in event);

  const allDaySpans = useMemo(() => {
    const layoutEvents = layout(events, move.preview);
    const spans = layoutEvents.flatMap((event) => {
      if (!('startDate' in event)) return [];
      const start = periods.indexAtOrAfter(event.startDate);
      const end = periods.indexAtOrAfter(event.endDate);
      if (!(start < end)) return [];
      const source = (move.hasPreview && move.isMoving(event)) || resizePreview?.id === event.id;
      const span = { id: move.keyFor(event), track: 'all-day', start, end, event, source, preview: false };
      if (resizePreview?.id !== event.id) return [span];

      // Keep the original button mounted until its drag ends.
      const previewStart = periods.indexAtOrAfter(resizePreview.dates.startDate);
      const previewEnd = periods.indexAtOrAfter(resizePreview.dates.endDate);
      return previewStart < previewEnd
        ? [span, { ...span, start: previewStart, end: previewEnd, source: false, preview: true }]
        : [span];
    });
    const lanes = stackSpans(spans.filter(({ source }) => !source));
    return spans.map((span) => ({ ...span, lane: lanes.get(span.id)?.lane ?? 0 }));
  }, [events, periods, resizePreview, move, layout]);

  const firstItem = items[0];
  const windowStart = firstItem ? Number(firstItem.key) - firstItem.index : 0;
  const dayWidth = size / periodCount;
  const allDayBlocks = allDaySpans.flatMap(({ start, end, event, lane, source, preview }) => {
    if (!items.some((item) => Number(item.key) >= start && Number(item.key) < end)) return [];
    const first = Math.max(start, windowStart);
    const last = Math.min(end, windowStart + periodCount);
    const labelIndex = Math.min(last - 1, Math.max(first, visible?.first ?? first));
    return [
      {
        event,
        lane,
        labelIndex,
        source,
        preview,
        first,
        last,
        resizeStart: first === start ? periods.dayAt(start) : undefined,
        resizeEnd: last === end ? periods.dayAt(end - 1) : undefined,
        tabbable: !!visible && end > visible.first && start <= visible.last,
      },
    ];
  });
  const allDayLaneCount = allDayBlocks.reduce(
    (count, block) => (block.source ? count : Math.max(count, block.lane + 1)),
    0,
  );

  return (
    <div className="kona-scheduler__all-day-events">
      <div
        className="kona-scheduler__all-day-track"
        style={{ '--kona-all-day-lanes': allDayLaneCount } as CSSProperties}
      >
        {allDayBlocks.map((block) => (
          <AllDayEvent
            key={block.preview ? `preview:${block.event.id}` : move.keyFor(block.event)}
            {...block}
            moving={move.isMoving(block.event)}
            movePreview={move.isPreview(block.event)}
            cards={cards}
            periods={periods}
            viewport={viewport}
            windowStart={windowStart}
            dayWidth={dayWidth}
          />
        ))}
      </div>
    </div>
  );
}

interface AllDayEventProps extends Omit<AllDayTrackProps, 'events'> {
  event: KonaCalendarEvent & AllDayEventDates;
  first: number;
  last: number;
  labelIndex: number;
  lane: number;
  windowStart: number;
  dayWidth: number;
  source: boolean;
  preview: boolean;
  moving: boolean;
  movePreview: boolean;
  resizeStart?: string;
  resizeEnd?: string;
  tabbable: boolean;
}

const AllDayEvent = memo(function AllDayEvent({
  event,
  first,
  last,
  labelIndex,
  lane,
  windowStart,
  dayWidth,
  source,
  preview,
  moving,
  movePreview,
  resizeStart,
  resizeEnd,
  tabbable,
  cards,
  periods,
  viewport,
}: AllDayEventProps) {
  const { cardProps, resizePreview, previewResize } = cards;
  const style = {
    '--kona-all-day-lane': lane,
    '--kona-all-day-label-offset': `${(labelIndex - first) * dayWidth}px`,
    left: `calc(${(first - windowStart) * dayWidth}px + 0.25rem)`,
    width: `calc(${(last - first) * dayWidth}px - 0.5rem)`,
  } as CSSProperties;

  if (preview) {
    return (
      <EventResizePreview
        event={event}
        dates={resizePreview?.dates ?? event}
        now={cardProps.now}
        style={style}
        renderEvent={cardProps.renderEvent}
      />
    );
  }

  return (
    <EventBlock
      {...cardProps}
      event={event}
      moving={moving}
      movePreview={movePreview}
      day={periods.dayAt(labelIndex)}
      period={labelIndex}
      allDayIndex={periods.indexAtOrAfter}
      surface="all-day"
      allDayResizeStart={resizeStart}
      allDayResizeEnd={resizeEnd}
      allDayResizeSource={source}
      onAllDayResizePreview={previewResize}
      revealResizeDay={(day) => viewport.reveal(periods.indexOf(day))}
      nextDay={(direction, from) => {
        const index = (from ? periods.indexOf(from) : labelIndex) + direction;
        return periods.dayAt(Math.min(periods.lastIndex, Math.max(periods.firstIndex, index)));
      }}
      tabbable={tabbable}
      style={style}
    />
  );
});
