import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from '@ui-sdk/react/calendar';
import type { WeekCalendarViewProps } from '../WeekCalendar.js';
import { EventBlock } from './EventBlock.js';
import { eventsOnDay } from './eventDates.js';

export function MonthView({ date, locale, weekStartsOn, events, onDateChange, onEventChange, onEventSelect }: WeekCalendarViewProps) {
  return (
    <Calendar
      className="kona-week-calendar__month"
      value={date}
      month={date.slice(0, 7)}
      locale={locale}
      weekStartsOn={weekStartsOn}
      showOutsideDays
      onValueChange={(value) => {
        if (typeof value === 'string') onDateChange(value);
      }}
      onMonthChange={(month, details) => {
        if (details.reason !== 'item-press') onDateChange(`${month}-01`);
      }}
    >
      <CalendarHeading className="kona-week-calendar__month-heading" />
      <CalendarGrid>
        <CalendarWeekdays>{(index) => <CalendarWeekday index={index} />}</CalendarWeekdays>
        <CalendarWeeks>
          {({ date: day }) => (
            <CalendarDay value={day} data-kona-drop-day={day} data-kona-drop-surface="month">
              <span className="kona-week-calendar__month-date">{Number(day.slice(-2))}</span>
              {eventsOnDay(events, day).map((event) => (
                <EventBlock key={event.id} event={event} day={day} surface="month" locale={locale} onEventChange={onEventChange} onEventSelect={onEventSelect} />
              ))}
            </CalendarDay>
          )}
        </CalendarWeeks>
      </CalendarGrid>
    </Calendar>
  );
}
