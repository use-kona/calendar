import { stackSpans } from '@ui-sdk/core';
import { addDays, firstDayOfWeek, formatDate, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { WeekCalendarDaysViewProps } from '../WeekCalendar.js';
import { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import { dateAtMinute, eventsOnDay, minuteOfDay, minutesPerDay } from './eventDates.js';
import { periodCount, useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const snapSlots = Array.from({ length: periodCount }, (_, slot) => slot);
const timeGutter = 60;

export function DaysView({
  date,
  daysCount,
  view,
  locale,
  weekStartsOn,
  events,
  onDateChange,
  onVisibleRangeChange,
  onEventChange,
  onEventSelect,
}: WeekCalendarDaysViewProps) {
  const firstWeekday = weekStartsOn ?? firstDayOfWeek(locale);
  const periods = createDatePeriods(view === 'WorkWeek' ? 'workday' : 'day', firstWeekday);
  const startsAtWeekBoundary = view === 'WorkWeek' || view === 'Week';
  const anchorFor = (day: string) => Math.max(
    periods.firstIndex,
    periods.indexOf(startsAtWeekBoundary ? startOfWeek(day, firstWeekday) : day),
  );
  const anchor = anchorFor(date);
  const { scroller, items, size, visible, preservePosition } = useDateVirtualizer({
    anchor,
    date,
    firstIndex: periods.firstIndex,
    lastIndex: periods.lastIndex,
    minSize: 108,
    visibleCount: daysCount,
    horizontal: true,
    inset: timeGutter,
  });
  useVisibleRange(
    periods.dayAt(visible?.first ?? anchor),
    periods.dayAt(visible?.last ?? anchor),
    !!visible,
    onVisibleRangeChange,
  );
  const scrolledToMorning = useRef(false);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || scrolledToMorning.current) return;
    const firstHour = element.querySelector<HTMLElement>('[data-kona-hour="0"]');
    const morningHour = element.querySelector<HTMLElement>('[data-kona-hour="8"]');
    if (firstHour && morningHour) {
      element.scrollTop = morningHour.offsetTop - firstHour.offsetTop;
      scrolledToMorning.current = true;
    }
  }, [scroller]);

  const today = todayDate();
  const hourFormat = new Intl.DateTimeFormat(locale, { hour: 'numeric', timeZone: 'UTC' });
  const dayEvents = items.map((item) => {
    const index = Number(item.key);
    const day = periods.dayAt(index);
    return {
      day,
      item,
      events: eventsOnDay(events, day),
      tabbable: !!visible && index >= visible.first && index <= visible.last,
      nextDay: (direction: -1 | 1) => periods.dayAt(index + direction),
    };
  });

  function selectDate(day: string) {
    preservePosition(day);
    onDateChange(day);
  }

  return (
    <div
      className="kona-week-calendar__days"
      style={{ '--kona-time-gutter': `${timeGutter}px` } as CSSProperties}
      ref={scroller}
      role="region"
      aria-label="Calendar days"
      tabIndex={0}
    >
      <div className="kona-week-calendar__days-grid" style={{ width: size + timeGutter }}>
        <div
          className="kona-week-calendar__day-snap-track"
          style={{ gridTemplateColumns: `repeat(${periodCount}, minmax(0, 1fr))` }}
          aria-hidden="true"
        >
          {snapSlots.map((slot) => <span key={slot} />)}
        </div>
        <div className="kona-week-calendar__day-header">
          <div className="kona-week-calendar__all-day-label">All day</div>
          {dayEvents.map(({ day, item, events, tabbable, nextDay }) => (
            <div
              className="kona-week-calendar__all-day"
              key={item.key}
              style={{ left: timeGutter + item.start, width: item.size }}
              data-kona-period={item.key}
              data-kona-drop-day={day}
              data-kona-drop-surface="all-day"
            >
              <Button
                className="kona-week-calendar__date"
                aria-current={day === today ? 'date' : undefined}
                tabIndex={tabbable ? undefined : -1}
                onClick={() => selectDate(day)}
              >
                {formatDate(day, locale, { weekday: 'short', month: 'short', day: 'numeric' })}
              </Button>
              <div className="kona-week-calendar__date-events">
                {events.filter((event) => 'startDate' in event).map((event) => (
                  <EventBlock
                    key={event.id}
                    event={event}
                    day={day}
                    surface="all-day"
                    locale={locale}
                    onEventChange={onEventChange}
                    onEventSelect={onEventSelect}
                    nextDay={nextDay}
                    tabbable={tabbable}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="kona-week-calendar__time-grid">
          <div className="kona-week-calendar__hours" aria-hidden="true">
            {hours.map((hour) => (
              <div key={hour} data-kona-hour={hour}>{hourFormat.format(Date.UTC(2000, 0, 1, hour))}</div>
            ))}
          </div>
          {dayEvents.map(({ day, item, events, tabbable, nextDay }) => {
            const dayStart = dateAtMinute(day);
            const dayEnd = dateAtMinute(addDays(day, 1));
            const spans = events.filter((event) => 'startDateTime' in event).map((event) => {
              const start = event.startDateTime <= dayStart ? 0 : minuteOfDay(event.startDateTime);
              const end = event.endDateTime >= dayEnd ? minutesPerDay : minuteOfDay(event.endDateTime);
              return { id: event.id, track: day, start, end: Math.max(start + 1, end), event };
            });
            const lanes = stackSpans(spans);

            return (
              <div
                className="kona-week-calendar__time-column"
                key={item.key}
                style={{ left: timeGutter + item.start, width: item.size }}
                data-kona-period={item.key}
                data-kona-drop-day={day}
                data-kona-drop-surface="time"
              >
                {spans.map(({ start, end, event }) => {
                  const { lane, lanes: count } = lanes.get(event.id) ?? { lane: 0, lanes: 1 };
                  const style = {
                    '--kona-event-top': `${start * 100 / minutesPerDay}%`,
                    '--kona-event-height': `${(end - start) * 100 / minutesPerDay}%`,
                    '--kona-event-start': `${lane * 100 / count}%`,
                    '--kona-event-width': `${100 / count}%`,
                  } as CSSProperties;
                  return (
                    <EventBlock
                      key={event.id}
                      event={event}
                      day={day}
                      surface="time"
                      style={style}
                      locale={locale}
                      onEventChange={onEventChange}
                      onEventSelect={onEventSelect}
                      nextDay={nextDay}
                      tabbable={tabbable}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
