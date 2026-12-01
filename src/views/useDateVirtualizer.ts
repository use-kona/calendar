import { createVirtualizer } from '@ui-sdk/core';
import type { VirtualItem } from '@ui-sdk/core';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { WeekCalendarVisibleRange } from '../WeekCalendar.js';

export const periodCount = 65;
const edgeBuffer = 12;
const centerIndex = Math.floor(periodCount / 2);
const alignmentTolerance = 0.5;
const scrollEndDelay = 150;
const coarseWheelDelta = 120;
const noItems: VirtualItem[] = [];
const getServerItems = () => noItems;

interface Options {
  anchor: number;
  date: WeekCalendarVisibleRange['start'];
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

  const [virtualizer] = useState(() => createVirtualizer({
    horizontal,
    count: () => periodCount,
    key: (index) => String(position.current.origin + index),
    estimate: () => position.current.itemSize,
    keep: () => pinnedPeriods().map((index) => index - position.current.origin)
      .filter((index) => index >= 0 && index < periodCount),
  }));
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

    if (allowRecenter && (first < edgeBuffer || last >= periodCount - edgeBuffer)) {
      let nextOrigin = centerOn(nextFirst);
      const dragged = readPeriod(element.querySelector('[data-kona-drag-source]')?.closest('[data-kona-period]'));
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

    setVisible((previous) => previous?.first === nextFirst && previous.last === nextLast
      ? previous
      : { first: nextFirst, last: nextLast });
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

  const viewportUpdates = useRef({ scroll: updateViewport, resize: updateSize });
  useLayoutEffect(() => {
    viewportUpdates.current = { scroll: updateViewport, resize: updateSize };
  });

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const disconnect = virtualizer.connect(element);
    const wheel = horizontal ? bindDayWheelNavigation(element, () => position.current.itemSize) : undefined;
    const hasScrollEnd = 'onscrollend' in element;
    let lastOffset = element.scrollLeft;
    let pendingRecenter = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finishScroll = () => {
      wheel?.reset();
      if (!pendingRecenter) return;
      pendingRecenter = false;
      // Moving the date window mid-gesture would interrupt native momentum.
      viewportUpdates.current.scroll();
      lastOffset = element.scrollLeft;
    };

    const handleScroll = () => {
      const dragging = horizontal && (
        element.hasAttribute('data-kona-creating') || !!element.querySelector('[data-kona-drag-source]')
      );
      viewportUpdates.current.scroll(!horizontal || dragging);
      if (!horizontal || element.scrollLeft === lastOffset) return;

      lastOffset = element.scrollLeft;
      pendingRecenter = true;
      if (!hasScrollEnd) {
        clearTimeout(timer);
        timer = setTimeout(finishScroll, scrollEndDelay);
      }
    };
    const stepDay = (event: KeyboardEvent) => {
      if (event.target !== element || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const width = position.current.itemSize;
      const day = Math.round(element.scrollLeft / width);
      element.scrollTo({ left: (day + direction) * width, behavior: 'instant' });
    };

    const observer = new ResizeObserver(() => viewportUpdates.current.resize());
    observer.observe(element);
    element.addEventListener('scroll', handleScroll, { passive: true });
    if (horizontal) {
      element.addEventListener('scrollend', finishScroll);
      element.addEventListener('keydown', stepDay);
    }
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      element.removeEventListener('scroll', handleScroll);
      element.removeEventListener('scrollend', finishScroll);
      element.removeEventListener('keydown', stepDay);
      wheel?.dispose();
      disconnect();
    };
  }, [horizontal, virtualizer]);

  useLayoutEffect(() => {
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

    if (((dateChanged || anchorChanged) && selectedDate.current !== date) || boundsChanged) {
      if (boundsChanged) state.origin = centerOn(anchor);
      jumpTo(anchor);
    } else {
      if (priorSize !== itemSize) {
        const priorOffset = resizeOffset.current ?? readOffset(element);
        writeOffset(element, priorOffset / priorSize * itemSize);
      }
      virtualizer.refresh();
      updateViewport(!horizontal || priorSize !== itemSize);
    }
    if (priorSize !== itemSize || dateChanged) resizeOffset.current = undefined;
    if (dateChanged) selectedDate.current = undefined;
  }, [anchor, date, firstIndex, lastIndex, itemSize, virtualizer]);

  useLayoutEffect(() => {
    viewportUpdates.current.resize();
  }, [minSize, visibleCount, inset]);

  return {
    scroller,
    items,
    size: periodCount * itemSize,
    visible,
    reveal,
    preservePosition: (nextDate: Options['date']) => {
      selectedDate.current = nextDate === date ? undefined : nextDate;
    },
  };
}

function bindDayWheelNavigation(element: HTMLElement, getDayWidth: () => number) {
  const reducedMotion = element.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
  let target: number | undefined;

  function handleWheel(event: WheelEvent) {
    if (event.ctrlKey || event.metaKey || !event.cancelable) return;
    const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    if (!delta || (!event.shiftKey && Math.abs(delta) <= Math.abs(event.deltaY))) return;

    const width = getDayWidth();
    if (event.deltaMode === 0 && Math.abs(delta) < Math.max(coarseWheelDelta, width / 2)) {
      target = undefined;
      return;
    }
    if (element.hasAttribute('data-kona-creating') || element.querySelector('[data-kona-drag-source]')) return;

    const current = element.scrollLeft;
    const direction = Math.sign(delta);
    const start = target !== undefined && Math.sign(target - current) === direction ? target : current;
    const distance = event.deltaMode === 2 ? delta * element.clientWidth : delta;
    const days = Math.max(1, Math.round(Math.abs(distance) / width));
    const left = (Math.round(start / width) + direction * days) * width;
    target = Math.max(0, Math.min(left, element.scrollWidth - element.clientWidth));

    // Large wheel steps can pass a boundary before native snapping begins.
    event.preventDefault();
    element.scrollTo({ left: target, behavior: reducedMotion?.matches ? 'instant' : 'smooth' });
  }

  element.addEventListener('wheel', handleWheel, { passive: false });
  return {
    reset() {
      target = undefined;
    },
    dispose() {
      element.removeEventListener('wheel', handleWheel);
    },
  };
}

export function useVisibleRange(
  start: WeekCalendarVisibleRange['start'],
  end: WeekCalendarVisibleRange['end'],
  ready: boolean,
  onChange: ((range: WeekCalendarVisibleRange) => void) | undefined,
) {
  const reported = useRef<WeekCalendarVisibleRange | undefined>(undefined);

  useEffect(() => {
    if (!ready || !onChange || (reported.current?.start === start && reported.current.end === end)) return;
    const range = { start, end };
    reported.current = range;
    onChange(range);
  }, [start, end, ready, onChange]);
}
