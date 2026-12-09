import { position } from '@ui-sdk/core';
import { toISODate } from '@ui-sdk/core/date';
import { useLayoutEffect, useRef } from 'react';
import type { KonaCalendarEvent, KonaCalendarEventDates, KonaCalendarRecurrenceScope } from '../KonaCalendar.js';

interface Props {
  event: KonaCalendarEvent;
  dates?: KonaCalendarEventDates;
  action?: 'Change' | 'Delete';
  onChoose: (scope: KonaCalendarRecurrenceScope) => void;
  onCancel: () => void;
}

export function RecurrenceScopePicker({ event, dates = event, action = 'Change', onChoose, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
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
      const visible = Array.from(calendar.querySelectorAll<HTMLElement>(selector)).filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.bottom > bounds.top && rect.top < bounds.bottom && rect.left < bounds.right && rect.right > bounds.left;
      });
      return visible.find(el => el.closest('.kona-scheduler__month-overflow'))
        ?? visible.find(el => el.dataset.konaEventDay === activeDay)
        ?? visible[0] ?? calendar.querySelector<HTMLElement>(`${cell} .kona-scheduler__month-more`)
        ?? calendar.querySelector<HTMLElement>(cell) ?? calendar;
    }
    dialog.showModal();
    const stop = position(anchor, dialog, { side: 'bottom', align: 'start', sideOffset: 4 });
    return () => {
      stop();
      dialog.close();
      if (dialog.ownerDocument.activeElement === dialog.ownerDocument.body) anchor().focus({ preventScroll: true });
    };
  }, [event, dates]);

  return (
    <dialog
      className="kona-scheduler__recurrence-picker"
      ref={ref}
      aria-label={`${action} recurring event: ${event.title}`}
      onCancel={event => { event.preventDefault(); onCancel(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onCancel();
      }}
    >
      {action === 'Delete' && <strong>Delete recurring event?</strong>}
      <button type="button" onClick={() => onChoose('this')}>This event only</button>
      <button type="button" onClick={() => onChoose('following')}>This and following events</button>
      <button type="button" onClick={() => onChoose('all')}>All events in this series</button>
    </dialog>
  );
}
