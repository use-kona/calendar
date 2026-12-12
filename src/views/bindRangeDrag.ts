import { bindDrag, dragThreshold, type BindDragOptions } from '@ui-sdk/core';

const holdDelay = 450;
const touchSlop = 8;

type RangeDrag = Pick<BindDragOptions, 'onMove' | 'onEnd'> & { onStart: () => void };

export function bindRangeDrag(viewport: HTMLElement, down: PointerEvent, drag: RangeDrag) {
  if (down.pointerType !== 'touch') {
    return bindDrag(viewport, down, { threshold: dragThreshold, cancelOnEscape: true, ...drag });
  }

  const doc = viewport.ownerDocument;
  const listeners = new AbortController();
  const { signal } = listeners;
  let held = false;
  let moved = false;
  const timer = setTimeout(() => {
    held = true;
    drag.onStart();
  }, holdDelay);

  function cleanup() {
    clearTimeout(timer);
    listeners.abort();
  }

  function end(event: PointerEvent, canceled: boolean) {
    cleanup();
    // Ignore finger jitter when releasing a stationary hold near a slot boundary.
    drag.onEnd(moved ? event : down, canceled || !held);
  }

  function cancel() {
    stop();
    end(down, true);
  }

  // Keep native panning until the hold wins. Changing touch-action mid-gesture is too late.
  function preventPan(event: TouchEvent) {
    if (held && event.cancelable) event.preventDefault();
  }

  function onScroll() {
    if (!held) cancel();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') cancel();
  }

  viewport.addEventListener('touchmove', preventPan, { passive: false, signal });
  viewport.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  viewport.addEventListener('scroll', onScroll, { capture: true, signal });
  doc.addEventListener('pointerdown', cancel, { capture: true, signal });
  doc.addEventListener('keydown', onKeyDown, { capture: true, signal });
  doc.defaultView?.addEventListener('blur', cancel, { signal });

  const stop = bindDrag(viewport, down, {
    threshold: touchSlop,
    onStart: () => {
      if (!held) {
        end(down, true);
        return false;
      }
      moved = true;
    },
    onMove: drag.onMove,
    onEnd: end,
  });

  return () => {
    stop();
    cleanup();
  };
}
