import {
  announce,
  bindDrag,
  bindDragPreview,
  createAutoScroll,
  dragThreshold,
  prepareAnnouncements,
} from '@ui-sdk/core';
import { formatDate } from '@ui-sdk/core/date';

import type { CalendarDropTarget, ExternalPlacement, KonaCalendarExternalItem } from '../CalendarDrag.js';
import type { KonaCalendarTranslations } from '../translations.js';
import { sameEventDates } from './eventDates.js';

interface DragSource {
  item: KonaCalendarExternalItem;
  changed: (active: boolean) => void;
  text: KonaCalendarTranslations;
  locale?: string;
}

export function createCalendarDrag() {
  const targets = new Set<CalendarDropTarget>();
  let cancel: (() => void) | undefined;
  let active: { target: CalendarDropTarget; placement: ExternalPlacement } | undefined;

  function place(
    target?: CalendarDropTarget,
    placement?: ExternalPlacement,
    item?: KonaCalendarExternalItem,
  ) {
    if (
      active &&
      active.target === target &&
      placement &&
      sameEventDates(active.placement.dates, placement.dates)
    ) {
      return;
    }
    if (active?.target !== target || !placement) active?.target.preview();
    active = target && placement ? { target, placement } : undefined;
    if (active) active.target.preview(active.placement, item);
  }

  function start(
    element: HTMLElement,
    { item, changed, text, locale }: DragSource,
    down?: globalThis.PointerEvent,
  ) {
    cancel?.();

    const doc = element.ownerDocument;
    prepareAnnouncements(doc);
    let started = false;
    let finished = false;
    let pointer = down && { x: down.clientX, y: down.clientY };
    let preview: ReturnType<typeof bindDragPreview> | undefined;
    let scroll: ReturnType<typeof createAutoScroll> | undefined;
    let stop: (() => void) | undefined;

    function targetAtPoint(x: number, y: number) {
      // Later registrations take precedence when calendars overlap.
      for (const target of Array.from(targets).reverse()) {
        const placement = target.atPoint(x, y, item);
        if (placement) return { target, placement };
      }
    }

    function update() {
      if (!started || !pointer) return;

      const hit = targetAtPoint(pointer.x, pointer.y);
      place(hit?.target, hit?.placement, item);
      if (preview) {
        preview.move(pointer.x, pointer.y);
        preview.el.style.visibility = active ? 'hidden' : '';
      }
      if (!active) scroll?.stop();
    }

    function cleanup() {
      if (finished) return;
      finished = true;
      stop?.();
      scroll?.stop();
      preview?.remove();
      place();
      element.removeAttribute('data-kona-external-dragging');
      doc.removeEventListener('keydown', keydown, true);
      doc.removeEventListener('scroll', update, true);
      doc.defaultView?.removeEventListener('blur', abort);
      if (started) changed(false);
      started = false;
      if (cancel === abort) cancel = undefined;
    }

    function abort() {
      const wasStarted = started;
      cleanup();
      if (wasStarted) announce(text.canceled(item.title), { doc });
    }

    function finish() {
      const destination = active;
      const wasStarted = started;
      cleanup();
      if (destination) {
        destination.target.drop({ item, dates: destination.placement.dates });
        announce(text.scheduled(item.title), { doc });
      } else if (wasStarted) announce(text.canceled(item.title), { doc });
    }

    function describe() {
      if (!active) return;
      const dates = active.placement.dates;
      const date =
        'startDate' in dates
          ? `${formatDate(dates.startDate, locale)}, ${text.allDay}`
          : dates.startDateTime.toLocaleString(locale);
      announce(text.dropTarget(item.title, date), { doc });
    }

    function keydown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Tab') {
        abort();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        abort();
        return;
      }
      if (down || !started || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) finish();
      } else if (active && (event.key.startsWith('Arrow') || event.key.toLowerCase() === 'a')) {
        event.preventDefault();
        event.stopPropagation();
        const placement = active.target.step(active.placement, event.key, item);
        if (placement) {
          place(active.target, placement, item);
          describe();
        }
      }
    }

    function begin() {
      started = true;
      changed(true);
      element.setAttribute('data-kona-external-dragging', '');
      doc.addEventListener('keydown', keydown, true);
      doc.defaultView?.addEventListener('blur', abort);
      announce(down ? text.pointerPickup(item.title) : text.keyboardPickup(item.title), { doc });
    }

    cancel = abort;
    if (down) {
      stop = bindDrag(element, down, {
        threshold: dragThreshold,
        cancelOnEscape: true,
        onStart: () => {
          begin();
          preview = bindDragPreview(element, { x: down.clientX, y: down.clientY });
          scroll = createAutoScroll({ ignore: () => preview?.el, onScroll: update });
          doc.addEventListener('scroll', update, true);
        },
        onMove: ({ x, y }) => {
          pointer = { x, y };
          update();
          if (!active) return;
          const viewport = active.target.element.querySelector(
            '.kona-scheduler__days, .kona-scheduler__month',
          );
          const bounds = viewport?.getBoundingClientRect();
          scroll?.update(
            x,
            active.placement.targetSurface === 'all-day' && bounds ? bounds.top + bounds.height / 2 : y,
          );
        },
        onEnd: (event, canceled) => {
          pointer = { x: event.clientX, y: event.clientY };
          if (canceled) abort();
          else {
            update();
            finish();
          }
        },
      });
    } else {
      for (const target of targets) {
        const placement = target.initial(item);
        if (placement) {
          begin();
          place(target, placement, item);
          describe();
          break;
        }
      }
      if (!started) cleanup();
    }
    return abort;
  }

  return {
    start,
    register(target: CalendarDropTarget) {
      targets.add(target);
      return () => {
        targets.delete(target);
        if (active?.target === target) cancel?.();
      };
    },
    dispose() {
      cancel?.();
      targets.clear();
    },
  };
}
