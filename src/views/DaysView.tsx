import { stackSpans } from '@ui-sdk/core';
import { addDays, firstDayOfWeek, formatDate, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import type { CSSProperties } from 'react';
import type { WeekCalendarDaysViewProps } from '../WeekCalendar.js';
import { EventBlock } from './EventBlock.js';
import { dateAtMinute, eventsOnDay, minuteOfDay, minutesPerDay } from './eventDates.js';

const hours = Array.from({ length: 24 }, (_, hour) => hour);

function scrollToMorning(element: HTMLDivElement | null) {
  const firstHour = element?.querySelector<HTMLElement>('[data-kona-hour="0"]');
  const morningHour = element?.querySelector<HTMLElement>('[data-kona-hour="8"]');
  if (element && firstHour && morningHour) {
    element.scrollTop = morningHour.offsetTop - firstHour.offsetTop;
  }
}

export function DaysView({
  date,
  daysCount,
  view,
  locale,
  weekStartsOn,
  events,
  onDateChange,
  onEventChange,
  onEventSelect,
}: WeekCalendarDaysViewProps) {
  const startsAtWeekBoundary = view === 'WorkWeek' || view === 'Week';
  const start = startsAtWeekBoundary ? startOfWeek(date, weekStartsOn ?? firstDayOfWeek(locale)) : date;
  const days = Array.from({ length: daysCount }, (_, index) => addDays(start, index));
  const today = todayDate();
  const hourFormat = new Intl.DateTimeFormat(locale, { hour: 'numeric', timeZone: 'UTC' });
  const dayEvents = days.map((day) => ({ day, events: eventsOnDay(events, day) }));

  return (
    <div className="kona-week-calendar__days" ref={scrollToMorning}>
      <div className="kona-week-calendar__days-grid" style={{ '--kona-days': daysCount } as CSSProperties}>
        <div className="kona-week-calendar__day-header">
          <div className="kona-week-calendar__all-day-label">All day</div>
          {dayEvents.map(({ day, events }) => (
            <div
              className="kona-week-calendar__all-day"
              key={day}
              data-kona-drop-day={day}
              data-kona-drop-surface="all-day"
            >
              <Button className="kona-week-calendar__date" aria-current={day === today ? 'date' : undefined} onClick={() => onDateChange(day)}>
                {formatDate(day, locale, { weekday: 'short', month: 'short', day: 'numeric' })}
              </Button>
              {events.filter((event) => 'startDate' in event).map((event) => (
                <EventBlock key={event.id} event={event} day={day} surface="all-day" locale={locale} onEventChange={onEventChange} onEventSelect={onEventSelect} />
              ))}
            </div>
          ))}
        </div>
        <div className="kona-week-calendar__hours" aria-hidden="true">
          {hours.map((hour) => (
            <div key={hour} data-kona-hour={hour}>{hourFormat.format(Date.UTC(2000, 0, 1, hour))}</div>
          ))}
        </div>
        {dayEvents.map(({ day, events }) => {
          const dayStart = dateAtMinute(day);
          const dayEnd = dateAtMinute(addDays(day, 1));
          const spans = events.filter((event) => 'startDateTime' in event).map((event) => {
            const start = event.startDateTime <= dayStart ? 0 : minuteOfDay(event.startDateTime);
            const end = event.endDateTime >= dayEnd ? minutesPerDay : minuteOfDay(event.endDateTime);
            return { id: event.id, track: day, start, end: Math.max(start + 1, end), event };
          });
          const lanes = stackSpans(spans);

          return (
            <div className="kona-week-calendar__time-column" key={day} data-kona-drop-day={day} data-kona-drop-surface="time">
              {spans.map(({ start, end, event }) => {
                const { lane, lanes: count } = lanes.get(event.id) ?? { lane: 0, lanes: 1 };
                const style = {
                  '--kona-event-top': `${start * 100 / minutesPerDay}%`,
                  '--kona-event-height': `${(end - start) * 100 / minutesPerDay}%`,
                  '--kona-event-start': `${lane * 100 / count}%`,
                  '--kona-event-width': `${100 / count}%`,
                } as CSSProperties;
                return <EventBlock key={event.id} event={event} day={day} surface="time" style={style} locale={locale} onEventChange={onEventChange} onEventSelect={onEventSelect} />;
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
