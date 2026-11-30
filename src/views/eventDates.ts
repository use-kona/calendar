import { addDays, daysBetween } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import type { WeekCalendarEvent, WeekCalendarEventDates } from '../WeekCalendar.js';

export const minutesPerDay = 24 * 60;
export const eventMoveStep = 15;

export function dateAtMinute(day: ISODate, minute = 0) {
  const date = new Date(`${day}T00:00:00`);
  date.setHours(0, minute, 0, 0);
  return date;
}

export function minuteOfDay(date: Date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

export function eventsOnDay(events: readonly WeekCalendarEvent[], day: ISODate) {
  const start = dateAtMinute(day);
  const end = dateAtMinute(addDays(day, 1));

  return events.filter((event) => {
    if ('startDate' in event) return event.startDate <= day && day < event.endDate;
    return event.startDateTime < end && start < event.endDateTime
      && event.startDateTime < event.endDateTime;
  });
}

export function moveEvent(
  event: WeekCalendarEvent,
  fromDay: ISODate,
  toDay: ISODate,
  minute?: number,
): WeekCalendarEventDates | undefined {
  const offset = daysBetween(fromDay, toDay);

  if ('startDate' in event) {
    if (offset === 0) return;
    return { startDate: addDays(event.startDate, offset), endDate: addDays(event.endDate, offset) };
  }

  let start: Date;
  if (minute === undefined) {
    if (offset === 0) return;
    start = new Date(event.startDateTime);
    start.setDate(start.getDate() + offset);
  } else {
    const previousPartStart = Math.max(+dateAtMinute(fromDay), +event.startDateTime);
    const partOffset = previousPartStart - +event.startDateTime;
    start = new Date(+dateAtMinute(toDay, minute) - partOffset);
  }

  if (+start === +event.startDateTime) return;
  return {
    startDateTime: start,
    endDateTime: new Date(+start + (+event.endDateTime - +event.startDateTime)),
  };
}
