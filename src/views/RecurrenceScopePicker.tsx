import { position } from '@ui-sdk/core';
import { toISODate } from '@ui-sdk/core/date';
import { useLayoutEffect, useRef } from 'react';

import type {
  KonaCalendarEvent,
  KonaCalendarEventDates,
  KonaCalendarRecurrenceScope,
} from '../KonaCalendar.js';
import { useCalendarText } from '../translations.js';

interface Props {
  event: KonaCalendarEvent;
  dates?: KonaCalendarEventDates;
  action?: 'Change' | 'Delete';
  onPreview?: (scope?: KonaCalendarRecurrenceScope) => void;
  onChoose: (scope: KonaCalendarRecurrenceScope) => void;
  onCancel: () => void;
  scopes?: readonly KonaCalendarRecurrenceScope[];
}

const options = [
  ['this', 'thisEvent'],
  ['following', 'followingEvents'],
  ['all', 'allEvents'],
] as const;

// The card can unmount while a delete preview is visible. Keep its last bounds.
function deletionAnchor(element: HTMLElement) {
  const bounds = element.getBoundingClientRect();
  return {
    getBoundingClientRect() {
      // App-owned menus can invoke deletion after the event has scrolled offscreen.
      const { clientWidth, clientHeight } = element.ownerDocument.documentElement;
      const x = Math.max(8, Math.min(bounds.left, clientWidth - 8));
      const y = Math.max(8, Math.min(bounds.top, clientHeight - 8));
      return {
        x,
        y,
        width: Math.max(0, Math.min(bounds.right, clientWidth - 8) - x),
        height: Math.max(0, Math.min(bounds.bottom, clientHeight - 8) - y),
      };
    },
  };
}

export function RecurrenceScopePicker({
  event,
  dates = event,
  action = 'Change',
  scopes,
  onPreview,
  onChoose,
  onCancel,
}: Props) {
  const text = useCalendarText();
  const ref = useRef<HTMLDialogElement>(null);
  const hoveredScope = useRef<KonaCalendarRecurrenceScope | undefined>(undefined);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const calendar = dialog.closest<HTMLElement>('.kona-scheduler')!;
    const day = 'startDate' in dates ? dates.startDate : toISODate(dates.startDateTime)!;
    const selector = `[data-kona-event="${CSS.escape(event.id)}"]`;
    const cell = `[data-kona-drop-day="${CSS.escape(day)}"]`;
    const active = dialog.ownerDocument.activeElement;
    const activeDay = active?.closest('[data-kona-event]')?.getAttribute('data-kona-event-day');

    function anchor() {
      const bounds = calendar.getBoundingClientRect();
      const visible = Array.from(calendar.querySelectorAll<HTMLElement>(selector)).filter((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.bottom > bounds.top &&
          rect.top < bounds.bottom &&
          rect.left < bounds.right &&
          rect.right > bounds.left
        );
      });
      return (
        visible.find((el) => el.closest('.kona-scheduler__month-overflow')) ??
        visible.find((el) => el.dataset.konaEventDay === activeDay) ??
        visible[0] ??
        calendar.querySelector<HTMLElement>(`${cell} .kona-scheduler__month-more`) ??
        calendar.querySelector<HTMLElement>(cell) ??
        calendar
      );
    }

    dialog.showModal();
    const target = action === 'Delete' ? deletionAnchor(anchor()) : anchor;
    const stop = position(target, dialog, { side: 'bottom', align: 'start', sideOffset: 4 });

    return () => {
      stop();
      dialog.close();
      if (dialog.ownerDocument.activeElement === dialog.ownerDocument.body) {
        anchor().focus({ preventScroll: true });
      }
    };
  }, [event, dates, action]);

  return (
    <dialog
      className="kona-scheduler__recurrence-picker"
      ref={ref}
      aria-label={action === 'Delete' ? text.deleteRecurring(event.title) : text.changeRecurring(event.title)}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          onCancel();
        }
      }}
    >
      {action === 'Delete' && (
        <strong tabIndex={-1} autoFocus>
          {text.confirmDeleteRecurring}
        </strong>
      )}
      {options
        .filter(([scope]) => !scopes || scopes.includes(scope))
        .map(([scope, label]) => (
          <button
            key={scope}
            type="button"
            onPointerEnter={() => {
              hoveredScope.current = scope;
              onPreview?.(scope);
            }}
            onPointerLeave={() => {
              hoveredScope.current = undefined;
              onPreview?.();
            }}
            onFocus={() => onPreview?.(scope)}
            onBlur={() => onPreview?.(hoveredScope.current)}
            onClick={() => onChoose(scope)}
          >
            {text[label]}
          </button>
        ))}
    </dialog>
  );
}
