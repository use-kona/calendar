import { dayCellAtPoint } from './dayCellAtPoint.js';
import { eventTimeStep, minutesPerDay, snapEventMinute } from './eventDates.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';
import { minuteAtPoint, timeColumnHours, timeSlots } from './timeGrid.js';

export function calendarCellAtPoint(viewport: HTMLElement, x: number, y: number) {
  if (!viewport.contains(viewport.ownerDocument.elementFromPoint(x, y))) return;
  return viewport.classList.contains('kona-scheduler__month')
    ? monthDayAtPoint(viewport, x, y) : dayCellAtPoint(viewport, x, y);
}

export function calendarDropSlot(target: HTMLElement, y: number, gripOffset = 0, hiddenStart = 0) {
  const destination = target.dataset.konaDropDay;
  if (!destination) return;
  const bounds = target.getBoundingClientRect();
  const targetSurface = target.dataset.konaDropSurface;
  const hours = targetSurface === 'time' ? timeColumnHours(target) : undefined;
  let minute: number | undefined;
  if (hours) {
    const { first, last } = timeSlots({
      startMinute: Math.max(0, hours.startMinute - hiddenStart),
      endMinute: Math.min(minutesPerDay - eventTimeStep, Math.ceil(hours.endMinute - hiddenStart) - 1),
    });
    if (first > last) return;
    const proposed = snapEventMinute(minuteAtPoint(y - gripOffset, bounds, hours) - hiddenStart);
    minute = Math.min(last, Math.max(first, proposed));
  }
  return { target, targetSurface, bounds, hours, destination, minute };
}

export type CalendarDropSlot = NonNullable<ReturnType<typeof calendarDropSlot>>;
