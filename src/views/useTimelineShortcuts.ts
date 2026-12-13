import { useLayoutEffect, useMemo, useState } from 'react';
import type { timelineEvents, timelinePeriods } from './timelinePeriods.js';
import { periodCount, type useDateVirtualizer } from './useDateVirtualizer.js';

export type TimelineDirection = 'left' | 'right';

export function timelineDirection(start: number, end: number, left: number, right: number) {
  if (end <= left) return 'left';
  if (start >= right) return 'right';
}

export function useTimelineShortcuts(
  events: ReturnType<typeof timelineEvents>,
  periods: ReturnType<typeof timelinePeriods>,
  { items, size, scroller }: ReturnType<typeof useDateVirtualizer>,
  gutter: number,
) {
  const [directions, setDirections] = useState<(TimelineDirection | undefined)[]>([]);
  const spans = useMemo(
    () =>
      events.map(({ startDate, endDate }) => ({
        start: periods.position(startDate),
        end: periods.position(endDate),
      })),
    [events, periods],
  );

  const first = items[0];
  const origin = first && Number(first.key) - first.index;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || origin === undefined) return;

    // A bar can be hidden even when its week or month is partly visible.
    const width = size / periodCount;
    const update = () => {
      // A snapped fractional column can land half a pixel to either side of its boundary.
      const left = origin + (element.scrollLeft + 0.5) / width;
      const right = origin + (element.scrollLeft + element.clientWidth - gutter - 0.5) / width;
      const next = spans.map(({ start, end }) => timelineDirection(start, end, left, right));
      setDirections((previous) =>
        previous.length === next.length && previous.every((side, i) => side === next[i]) ? previous : next,
      );
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [scroller, origin, size, gutter, spans]);

  return directions;
}
