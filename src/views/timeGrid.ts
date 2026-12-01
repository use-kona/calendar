import type { WeekCalendarVisibleHours } from '../WeekCalendar.js';
import { eventTimeStep, minutesPerDay } from './eventDates.js';

export const fullDayHours: WeekCalendarVisibleHours = { startMinute: 0, endMinute: minutesPerDay };

export function validVisibleHours({ startMinute, endMinute }: WeekCalendarVisibleHours) {
  return Number.isInteger(startMinute) && Number.isInteger(endMinute)
    && startMinute >= 0 && startMinute < endMinute && endMinute <= minutesPerDay;
}

export function clipTimeSpan({ start, end }: { start: number; end: number }, hours: WeekCalendarVisibleHours) {
  return { start: Math.max(start, hours.startMinute), end: Math.min(end, hours.endMinute) };
}

export function timePosition(minute: number, { startMinute, endMinute }: WeekCalendarVisibleHours) {
  return (minute - startMinute) / (endMinute - startMinute);
}

export function timeColumnHours(column: HTMLElement): WeekCalendarVisibleHours {
  return {
    startMinute: Number(column.dataset.konaStartMinute ?? 0),
    endMinute: Number(column.dataset.konaEndMinute ?? minutesPerDay),
  };
}

export function minuteAtPoint(y: number, { top, height }: DOMRect, { startMinute, endMinute }: WeekCalendarVisibleHours) {
  return startMinute + (y - top) / height * (endMinute - startMinute);
}

export function timeSlots({ startMinute, endMinute }: WeekCalendarVisibleHours) {
  return {
    first: Math.ceil(startMinute / eventTimeStep) * eventTimeStep,
    last: Math.floor(endMinute / eventTimeStep) * eventTimeStep,
  };
}
