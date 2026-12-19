import { stackSpans } from '@ui-sdk/core';
import { useMemo, type CSSProperties } from 'react';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import type { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import { EventResizePreview } from './EventResizePreview.js';
import { periodCount, type useDateVirtualizer } from './useDateVirtualizer.js';
import type { EventCards } from './useEventCards.js';

interface AllDayTrackProps {
  events: readonly KonaCalendarEvent[];
  viewport: ReturnType<typeof useDateVirtualizer>;
  periods: ReturnType<typeof createDatePeriods>;
  cards: EventCards;
}

export function AllDayTrack({ events: layoutEvents, viewport, periods, cards }: AllDayTrackProps) {
  const { items, visible, size, reveal } = viewport;
  const { cardProps, resizePreview, previewResize } = cards;
  const { now, move, renderEvent } = cardProps;
  const { preview: movePreview, copying } = move;

  const allDaySpans = useMemo(() => {
    const spans = layoutEvents.flatMap((event) => {
      if (!('startDate' in event)) return [];
      const start = periods.indexAtOrAfter(event.startDate);
      const end = periods.indexAtOrAfter(event.endDate);
      if (!(start < end)) return [];
      const projected = movePreview?.get(event.id);
      const source = (!copying && !!projected && projected !== event) || resizePreview?.id === event.id;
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
  }, [layoutEvents, periods, resizePreview, movePreview, copying]);

  const firstItem = items[0];
  const windowStart = firstItem ? Number(firstItem.key) - firstItem.index : 0;
  const dayWidth = size / periodCount;
  const allDayBlocks = allDaySpans.flatMap(({ start, end, event, lane, source, preview }) => {
    if (!items.some((item) => Number(item.key) >= start && Number(item.key) < end)) return [];
    const first = Math.max(start, windowStart);
    const last = Math.min(end, windowStart + periodCount);
    const labelIndex = Math.min(last - 1, Math.max(first, visible?.first ?? first));
    const style = {
      '--kona-all-day-lane': lane,
      '--kona-all-day-label-offset': `${(labelIndex - first) * dayWidth}px`,
      left: `calc(${(first - windowStart) * dayWidth}px + 0.25rem)`,
      width: `calc(${(last - first) * dayWidth}px - 0.5rem)`,
    } as CSSProperties;

    return [
      {
        event,
        lane,
        labelIndex,
        source,
        preview,
        style,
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
        {allDayBlocks.map(
          ({ event, labelIndex, source, preview, style, resizeStart, resizeEnd, tabbable }) =>
            preview ? (
              <EventResizePreview
                key={`preview:${event.id}`}
                event={event}
                dates={resizePreview?.dates ?? event}
                now={now}
                style={style}
                renderEvent={renderEvent}
              />
            ) : (
              <EventBlock
                {...cardProps}
                key={move.keyFor(event)}
                event={event}
                day={periods.dayAt(labelIndex)}
                period={labelIndex}
                allDayIndex={periods.indexAtOrAfter}
                surface="all-day"
                allDayResizeStart={resizeStart}
                allDayResizeEnd={resizeEnd}
                allDayResizeSource={source}
                onAllDayResizePreview={previewResize}
                revealResizeDay={(day) => reveal(periods.indexOf(day))}
                nextDay={(direction, from) => {
                  const index = (from ? periods.indexOf(from) : labelIndex) + direction;
                  return periods.dayAt(Math.min(periods.lastIndex, Math.max(periods.firstIndex, index)));
                }}
                tabbable={tabbable}
                style={style}
              />
            ),
        )}
      </div>
    </div>
  );
}
