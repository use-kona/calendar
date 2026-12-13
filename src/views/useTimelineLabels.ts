import { useLayoutEffect, useMemo, useState } from 'react';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import type { AllDayEventDates } from './eventDates.js';
import type { timelinePeriods } from './timelinePeriods.js';
import { periodCount, type useDateVirtualizer } from './useDateVirtualizer.js';

export type TimelineLabel = 'left' | 'right' | 'before' | 'after' | 'inside';

export function timelineDirection(start: number, end: number, left: number, right: number) {
  if (end <= left) return 'left';
  if (start >= right) return 'right';
}

// Match the title padding and outside gap in timeline.css.
const insidePadding = 10;
const outsideGap = 8;

export function timelineLabel(start: number, end: number, width: number, titleWidth: number): TimelineLabel {
  // A snapped fractional column can land half a pixel to either side of its boundary.
  const direction = timelineDirection(start, end, 0.5, width - 0.5);
  if (direction) return direction;

  const inside = Math.min(end, width) - Math.max(start, 0) - 2 * insidePadding;
  if (inside >= titleWidth) return 'inside';

  const after = width - end - 2 * outsideGap;
  const before = start - 2 * outsideGap;
  if (after >= titleWidth) return 'after';
  if (before >= titleWidth) return 'before';

  // For a very long title, truncate in the largest available space.
  if (inside >= Math.max(before, after)) return 'inside';
  return after >= before ? 'after' : 'before';
}

export function useTimelineLabels(
  rows: readonly { event: KonaCalendarEvent; dates: AllDayEventDates }[],
  periods: ReturnType<typeof timelinePeriods>,
  { items, size, scroller }: ReturnType<typeof useDateVirtualizer>,
  gutter: number,
) {
  const [labels, setLabels] = useState<TimelineLabel[]>([]);
  const spans = useMemo(
    () =>
      rows.map(({ dates: { startDate, endDate } }) => ({
        start: periods.position(startDate),
        end: periods.position(endDate),
      })),
    [rows, periods],
  );

  const first = items[0];
  const origin = first && Number(first.key) - first.index;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || origin === undefined) return;

    const columnWidth = size / periodCount;
    const titles = element.querySelectorAll<HTMLElement>('.kona-scheduler__timeline-label > span');
    let widths: number[] = [];

    const update = () => {
      const offset = element.scrollLeft;
      const width = element.clientWidth - gutter;
      element.style.setProperty('--kona-timeline-left', `${offset}px`);
      element.style.setProperty('--kona-timeline-right', `${offset + width}px`);
      const next = spans.map(({ start, end }, index) =>
        timelineLabel(
          (start - origin) * columnWidth - offset,
          (end - origin) * columnWidth - offset,
          width,
          widths[index],
        ),
      );
      setLabels((previous) =>
        previous.length === next.length && previous.every((label, i) => label === next[i]) ? previous : next,
      );
    };

    // The pinned row titles use the same font and stay mounted even when the bars leave the window.
    function measure() {
      widths = Array.from(titles, (title, index) => {
        const { recurringEventId, responseStatus } = rows[index].event;
        return title.scrollWidth + (recurringEventId ? 16 : 0) + (responseStatus ? 12 : 0);
      });
      update();
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    titles.forEach((title) => observer.observe(title));
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [scroller, origin, size, gutter, spans, rows]);

  return labels;
}
