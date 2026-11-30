import { addDays, addMonths, firstDayOfWeek, formatDate, startOfMonth, todayDate, weekdayNames } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { WeekCalendarViewProps } from '../WeekCalendar.js';
import { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import { eventsOnDay } from './eventDates.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';

const headerHeight = 32;
const weekHeight = 96;
const weekdays = [0, 1, 2, 3, 4, 5, 6];

export function MonthView({
  date,
  locale,
  weekStartsOn,
  events,
  onDateChange,
  onVisibleRangeChange,
  onEventChange,
  onEventSelect,
}: WeekCalendarViewProps) {
  const firstWeekday = weekStartsOn ?? firstDayOfWeek(locale);
  const periods = createDatePeriods('week', firstWeekday);
  const anchorFor = (day: ISODate) => periods.indexOf(startOfMonth(day));
  const anchor = anchorFor(date);
  const { scroller, items, size, visible, reveal, preservePosition } = useDateVirtualizer({
    anchor,
    date,
    firstIndex: periods.firstIndex,
    lastIndex: periods.lastIndex,
    minSize: weekHeight,
    inset: headerHeight,
  });
  const visibleStart = periods.dayAt(visible?.first ?? anchor);
  const visibleEnd = periods.dayAt(visible?.last ?? anchor, 6);
  useVisibleRange(visibleStart, visibleEnd, !!visible, onVisibleRangeChange);
  const [focusedDate, setFocusedDate] = useState<ISODate>();
  const pendingFocus = useRef<ISODate | undefined>(undefined);
  const today = todayDate();
  const names = weekdayNames(locale, 'short');
  const fullNames = weekdayNames(locale, 'long');
  const dateNumber = new Intl.NumberFormat(locale, { useGrouping: false });
  const focusableDate = focusedDate && focusedDate >= visibleStart && focusedDate <= visibleEnd
    ? focusedDate
    : date >= visibleStart && date <= visibleEnd ? date : visibleStart;

  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    const button = scroller.current?.querySelector<HTMLElement>(
      `[data-kona-month-date="${pendingFocus.current}"]`,
    );
    if (button) {
      pendingFocus.current = undefined;
      button.focus({ preventScroll: true });
    }
  });

  function selectDate(day: ISODate) {
    preservePosition(day);
    onDateChange(day);
  }

  function navigateDate(event: KeyboardEvent<HTMLElement>, day: ISODate, column: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    let destination: ISODate;
    switch (event.key) {
      case 'ArrowLeft': destination = addDays(day, rtl ? 1 : -1); break;
      case 'ArrowRight': destination = addDays(day, rtl ? -1 : 1); break;
      case 'ArrowUp': destination = addDays(day, -7); break;
      case 'ArrowDown': destination = addDays(day, 7); break;
      case 'Home': destination = addDays(day, -column); break;
      case 'End': destination = addDays(day, 6 - column); break;
      case 'PageUp': destination = addMonths(day, event.shiftKey ? -12 : -1); break;
      case 'PageDown': destination = addMonths(day, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    pendingFocus.current = destination;
    setFocusedDate(destination);
    reveal(periods.indexOf(destination));
  }

  return (
    <div className="kona-week-calendar__month" ref={scroller} role="region" aria-label="Calendar weeks" tabIndex={0}>
      <div
        className="kona-week-calendar__month-grid"
        role="grid"
        aria-label="Calendar months"
        aria-rowcount={periods.lastIndex - periods.firstIndex + 2}
        aria-colcount={7}
      >
        <div className="kona-week-calendar__month-weekdays" role="row" aria-rowindex={1} style={{ height: headerHeight }}>
          {weekdays.map((column) => {
            const weekday = (column + firstWeekday) % 7;
            return <div key={column} role="columnheader" aria-label={fullNames[weekday]}>{names[weekday]}</div>;
          })}
        </div>
        <div className="kona-week-calendar__month-weeks" role="rowgroup" style={{ height: size }}>
          {items.map((item) => {
            const index = Number(item.key);
            return (
              <div
                className="kona-week-calendar__month-week"
                key={item.key}
                role="row"
                aria-rowindex={index - periods.firstIndex + 2}
                style={{ top: item.start, height: item.size }}
                data-kona-period={item.key}
              >
                {weekdays.map((column) => {
                  if (!periods.hasDay(index, column)) {
                    return <div className="kona-week-calendar__month-day" key={column} role="gridcell" aria-disabled />;
                  }
                  const day = periods.dayAt(index, column);
                  const monthStart = day.endsWith('-01');
                  return (
                    <div
                      className="kona-week-calendar__month-day"
                      key={column}
                      role="gridcell"
                      aria-label={formatDate(day, locale)}
                      aria-selected={day === date}
                      data-today={day === today ? '' : undefined}
                      data-selected={day === date ? '' : undefined}
                      data-kona-drop-day={day}
                      data-kona-drop-surface="month"
                    >
                      <Button
                        className="kona-week-calendar__month-date"
                        aria-label={formatDate(day, locale)}
                        aria-current={day === today ? 'date' : undefined}
                        data-kona-month-date={day}
                        tabIndex={day === focusableDate ? 0 : -1}
                        onFocus={() => setFocusedDate(day)}
                        onKeyDown={(event) => navigateDate(event, day, column)}
                        onClick={() => selectDate(day)}
                      >
                        {monthStart ? formatDate(day, locale, { month: 'short', day: 'numeric' }) : dateNumber.format(Number(day.slice(-2)))}
                      </Button>
                      <div className="kona-week-calendar__date-events">
                        {eventsOnDay(events, day).map((event) => (
                          <EventBlock
                            key={event.id}
                            event={event}
                            day={day}
                            surface="month"
                            locale={locale}
                            onEventChange={onEventChange}
                            onEventSelect={onEventSelect}
                            tabbable={day >= visibleStart && day <= visibleEnd}
                          />
                        ))}
                      </div>
                    </div>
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
