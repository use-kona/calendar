import { dayCellAtPoint } from './dayCellAtPoint.js';
import { eventTimeStep, minutesPerDay, snapEventMinute } from './eventDates.js';
import { monthDayAtPoint } from './monthDayAtPoint.js';
import { minuteAtPoint, timeColumnHours, timeSlots } from './timeGrid.js';

export function calendarCellAtPoint(viewport: HTMLElement, x: number, y: number) {
  const hit = viewport.ownerDocument.elementFromPoint(x, y);
  if (!hit || !viewport.contains(hit)) return;

  return viewport.classList.contains('kona-scheduler__month')
    ? monthDayAtPoint(viewport, x, y)
    : dayCellAtPoint(viewport, hit, x, y);
}

export function calendarDropSlot(target: HTMLElement, y: number, gripOffsetPx = 0, hiddenStartMinutes = 0) {
  const destination = target.dataset.konaDropDay;
  if (!destination) return;
  const bounds = target.getBoundingClientRect();
  const targetSurface = target.dataset.konaDropSurface;
  const hours = targetSurface === 'time' ? timeColumnHours(target) : undefined;
  let minute: number | undefined;

  if (hours) {
    const { first, last } = timeSlots({
      startMinute: Math.max(0, hours.startMinute - hiddenStartMinutes),
      endMinute: Math.min(minutesPerDay - eventTimeStep, Math.ceil(hours.endMinute - hiddenStartMinutes) - 1),
    });
    if (first > last) return;
    const proposed = snapEventMinute(minuteAtPoint(y - gripOffsetPx, bounds, hours) - hiddenStartMinutes);
    minute = Math.min(last, Math.max(first, proposed));
  }

  return { target, targetSurface, bounds, hours, destination, minute };
}

export type CalendarDropSlot = NonNullable<ReturnType<typeof calendarDropSlot>>;
