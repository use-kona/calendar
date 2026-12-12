const scrollEndDelayMs = 150;
const coarseWheelDelta = 120;

function hasActiveDrag(element: HTMLElement) {
  return element.hasAttribute('data-kona-creating') || !!element.querySelector('[data-kona-drag-source]');
}

export function bindDateNavigation(
  element: HTMLDivElement,
  horizontal: boolean,
  getItemSize: () => number,
  updateViewport: (allowRecenter?: boolean) => void,
) {
  const wheel = horizontal ? bindDayWheelNavigation(element, getItemSize) : undefined;
  const hasScrollEnd = 'onscrollend' in element;
  let lastOffset = element.scrollLeft;
  let pendingRecenter = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const finishScroll = () => {
    wheel?.reset();
    if (!pendingRecenter) return;
    pendingRecenter = false;
    // Moving the date window mid-gesture would interrupt native momentum.
    updateViewport();
    lastOffset = element.scrollLeft;
  };

  const handleScroll = () => {
    updateViewport(!horizontal || hasActiveDrag(element));
    if (!horizontal || element.scrollLeft === lastOffset) return;

    lastOffset = element.scrollLeft;
    pendingRecenter = true;
    if (!hasScrollEnd) {
      clearTimeout(timer);
      timer = setTimeout(finishScroll, scrollEndDelayMs);
    }
  };

  const navigateGrid = (event: KeyboardEvent) => {
    if (event.target !== element || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.shiftKey && event.key !== ' ') return;

    // The focusable date strip owns horizontal movement. Its child owns vertical movement.
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      const hours = element.querySelector<HTMLElement>('.kona-scheduler__time-grid');
      if (!hours) return;
      const page = hours.clientHeight;
      const distance: Record<string, number> = {
        ArrowUp: -40,
        ArrowDown: 40,
        PageUp: -page,
        PageDown: page,
        Home: -hours.scrollHeight,
        End: hours.scrollHeight,
        ' ': event.shiftKey ? -page : page,
      };
      if (!Object.hasOwn(distance, event.key)) return;
      event.preventDefault();
      hours.scrollBy({ top: distance[event.key] });
      return;
    }

    event.preventDefault();
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    const width = getItemSize();
    const day = Math.round(element.scrollLeft / width);
    element.scrollTo({ left: (day + direction) * width, behavior: 'instant' });
  };

  element.addEventListener('scroll', handleScroll, { passive: true });
  if (horizontal) {
    element.addEventListener('scrollend', finishScroll);
    element.addEventListener('keydown', navigateGrid);
  }
  return () => {
    clearTimeout(timer);
    element.removeEventListener('scroll', handleScroll);
    element.removeEventListener('scrollend', finishScroll);
    element.removeEventListener('keydown', navigateGrid);
    wheel?.dispose();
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
    if (hasActiveDrag(element)) return;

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
