import { createVirtualizer } from '@ui-sdk/core';
import type { VirtualItem } from '@ui-sdk/core';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { KonaCalendarVisibleRange } from '../KonaCalendar.js';
import { bindDateNavigation } from './bindDateNavigation.js';

export const periodCount = 65;
const edgeBuffer = 12;
const centerIndex = Math.floor(periodCount / 2);
const alignmentTolerance = 0.5;
const noItems: VirtualItem[] = [];
const getServerItems = () => noItems;

interface Options {
  anchor: number;
  date: KonaCalendarVisibleRange['start'];
  firstIndex: number;
  lastIndex: number;
  minSize: number;
  visibleCount?: number;
  horizontal?: boolean;
  inset: number;
}

export function useDateVirtualizer({
  anchor,
  date,
  firstIndex,
  lastIndex,
  minSize,
  visibleCount,
  horizontal = false,
  inset,
}: Options) {
  const scroller = useRef<HTMLDivElement>(null);
  const selectedDate = useRef<Options['date'] | undefined>(undefined);
  const lastNavigation = useRef<{ anchor: number; date: Options['date'] } | undefined>(undefined);
  const resizeOffset = useRef<number | undefined>(undefined);
  const [itemSize, setItemSize] = useState(minSize);
  const [visible, setVisible] = useState<{ first: number; last: number }>();
  const position = useRef({ origin: centerOn(anchor), itemSize: minSize, firstIndex, lastIndex });

  // The DOM contains a sliding window of periods. Its origin is the absolute index of the first slot.
  function centerOn(index: number) {
    return Math.max(firstIndex, Math.min(lastIndex - periodCount + 1, index - centerIndex));
  }

  function pinnedPeriods() {
    const viewport = scroller.current;
    if (!viewport) return [];
    const active = viewport.ownerDocument.activeElement;
    const focused = active && viewport.contains(active) ? active.closest('[data-kona-period]') : null;
    const dragged = viewport.querySelector('[data-kona-drag-source]')?.closest('[data-kona-period]');
    return [focused, dragged].flatMap((element) => readPeriod(element) ?? []);
  }

  function readPeriod(element: Element | null | undefined) {
    const key = element?.getAttribute('data-kona-period');
    return key == null ? undefined : Number(key);
  }

  const [virtualizer] = useState(() =>
    createVirtualizer({
      horizontal,
      count: () => periodCount,
      key: (index) => String(position.current.origin + index),
      estimate: () => position.current.itemSize,
      keep: () =>
        pinnedPeriods()
          .map((index) => index - position.current.origin)
          .filter((index) => index >= 0 && index < periodCount),
    }),
  );
  const items = useSyncExternalStore(virtualizer.subscribe, virtualizer.items, getServerItems);

  function readOffset(element: HTMLDivElement) {
    return horizontal ? element.scrollLeft : element.scrollTop;
  }

  function writeOffset(element: HTMLDivElement, offset: number) {
    if (horizontal) element.scrollLeft = offset;
    else element.scrollTop = offset;
  }

  function viewportSize(element: HTMLDivElement) {
    return Math.max(0, (horizontal ? element.clientWidth : element.clientHeight) - inset);
  }

  function updateViewport(allowRecenter = true) {
    const element = scroller.current;
    if (!element) return;

    const state = position.current;
    const offset = Math.max(0, readOffset(element));
    const size = viewportSize(element);
    const first = Math.floor((offset + alignmentTolerance) / state.itemSize);
    const last = Math.max(first, Math.ceil((offset + size - alignmentTolerance) / state.itemSize) - 1);

    const nextFirst = state.origin + first;
    const nextLast = Math.min(state.lastIndex, state.origin + last);

    const nearEdge = first < edgeBuffer || last >= periodCount - edgeBuffer;
    if (allowRecenter && nearEdge) {
      let nextOrigin = centerOn(nextFirst);
      const dragged = readPeriod(
        element.querySelector('[data-kona-drag-source]')?.closest('[data-kona-period]'),
      );
      if (dragged !== undefined) {
        nextOrigin = Math.min(dragged, Math.max(dragged - periodCount + 1, nextOrigin));
      }
      if (nextOrigin !== state.origin) {
        const shift = (state.origin - nextOrigin) * state.itemSize;
        state.origin = nextOrigin;
        // Date keys stay mounted. Counter the coordinate change before the next paint.
        writeOffset(element, offset + shift);
        virtualizer.refresh();
      }
    }

    setVisible((previous) =>
      previous?.first === nextFirst && previous.last === nextLast
        ? previous
        : { first: nextFirst, last: nextLast },
    );
  }

  function jumpTo(index: number) {
    const element = scroller.current;
    if (!element) return;

    const state = position.current;
    if (index < state.origin + edgeBuffer || index >= state.origin + periodCount - edgeBuffer) {
      state.origin = centerOn(index);
    }
    writeOffset(element, (index - state.origin) * state.itemSize);
    virtualizer.refresh();
    updateViewport();
  }

  function reveal(index: number) {
    const element = scroller.current;
    if (!element) return;

    const state = position.current;
    if (index < state.origin || index >= state.origin + periodCount) {
      jumpTo(index);
      return;
    }
    const start = (index - state.origin) * state.itemSize;
    const offset = readOffset(element);
    const size = viewportSize(element);
    if (start < offset - alignmentTolerance) writeOffset(element, start);
    else if (start + state.itemSize > offset + size + alignmentTolerance) {
      writeOffset(element, start + state.itemSize - size);
    }
    virtualizer.refresh();
    updateViewport();
  }

  function updateSize() {
    const element = scroller.current;
    if (!element) return;

    const nextSize = visibleCount ? Math.max(minSize, viewportSize(element) / visibleCount) : minSize;
    if (nextSize !== position.current.itemSize) {
      resizeOffset.current = readOffset(element);
      setItemSize(nextSize);
    } else {
      updateViewport(!horizontal);
    }
  }

  const viewportUpdates = useRef({ scroll: updateViewport, resize: updateSize, syncPosition });
  useLayoutEffect(() => {
    viewportUpdates.current = { scroll: updateViewport, resize: updateSize, syncPosition };
  });

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;

    const disconnect = virtualizer.connect(element);

    const stopNavigation = bindDateNavigation(
      element,
      horizontal,
      () => position.current.itemSize,
      (allowRecenter) => viewportUpdates.current.scroll(allowRecenter),
    );
    const observer = new ResizeObserver(() => viewportUpdates.current.resize());
    observer.observe(element);

    return () => {
      stopNavigation();
      observer.disconnect();
      disconnect();
    };
  }, [horizontal, virtualizer]);

  function syncPosition() {
    const element = scroller.current;
    if (!element) return;

    const state = position.current;
    const priorSize = state.itemSize;
    const boundsChanged = firstIndex !== state.firstIndex || lastIndex !== state.lastIndex;
    const dateChanged = lastNavigation.current?.date !== date;
    const anchorChanged = lastNavigation.current?.anchor !== anchor;
    state.itemSize = itemSize;
    state.firstIndex = firstIndex;
    state.lastIndex = lastIndex;
    lastNavigation.current = { anchor, date };

    const externalNavigation = (dateChanged || anchorChanged) && selectedDate.current !== date;
    if (externalNavigation || boundsChanged) {
      if (boundsChanged) state.origin = centerOn(anchor);
      jumpTo(anchor);
    } else {
      if (priorSize !== itemSize) {
        const priorOffset = resizeOffset.current ?? readOffset(element);
        writeOffset(element, (priorOffset / priorSize) * itemSize);
      }
      virtualizer.refresh();
      updateViewport(!horizontal || priorSize !== itemSize);
    }
    if (priorSize !== itemSize || dateChanged) resizeOffset.current = undefined;
    if (dateChanged) selectedDate.current = undefined;
  }

  useLayoutEffect(() => {
    viewportUpdates.current.syncPosition();
  }, [anchor, date, firstIndex, lastIndex, itemSize, horizontal]);

  useLayoutEffect(() => {
    viewportUpdates.current.resize();
  }, [minSize, visibleCount, inset]);

  return {
    scroller,
    items,
    size: periodCount * itemSize,
    visible,
    jumpTo,
    reveal,
    preservePosition: (nextDate: Options['date']) => {
      selectedDate.current = nextDate === date ? undefined : nextDate;
    },
  };
}

export function useVisibleRange(
  start: KonaCalendarVisibleRange['start'],
  end: KonaCalendarVisibleRange['end'],
  ready: boolean,
  onChange: ((range: KonaCalendarVisibleRange) => void) | undefined,
) {
  const reported = useRef<KonaCalendarVisibleRange | undefined>(undefined);

  useEffect(() => {
    if (!ready || !onChange || (reported.current?.start === start && reported.current.end === end)) return;
    const range = { start, end };
    reported.current = range;
    onChange(range);
  }, [start, end, ready, onChange]);
}
