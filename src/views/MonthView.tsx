import { stackSpans } from '@ui-sdk/core';
import { addDays, addMonths, firstDayOfWeek, formatDate, startOfMonth, todayDate, weekdayNames } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { WeekCalendarEvent, WeekCalendarViewProps } from '../WeekCalendar.js';
import { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import { eventsOnDay } from './eventDates.js';
import type { AllDayEventDates } from './eventDates.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';

const headerHeight = 32;
const weekHeight = 96;
const weekdays = [0, 1, 2, 3, 4, 5, 6];
type AllDayEvent = WeekCalendarEvent & AllDayEventDates;
type ResizePreview = { id: string; dates: AllDayEventDates };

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
  const [resizePreview, setResizePreview] = useState<ResizePreview>();
  const [allDayEvents, timedEvents] = useMemo(() => [
    events.filter((event) => 'startDate' in event),
    events.filter((event) => 'startDateTime' in event),
  ], [events]);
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

  function previewResize(event: WeekCalendarEvent, dates?: AllDayEventDates) {
    setResizePreview((current) => dates ? { id: event.id, dates } : current?.id === event.id ? undefined : current);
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
            const days = weekdays.map((column) => periods.hasDay(index, column) ? periods.dayAt(index, column) : undefined);
            const allDaySpans = allDayEvents.flatMap((event) => {
              const preview = resizePreview?.id === event.id ? resizePreview.dates : undefined;
              const original = monthSpan(days, event, event, !!preview);
              return preview ? [...original, ...monthSpan(days, event, preview, false, true)] : original;
            });
            const lanes = stackSpans(allDaySpans.filter((span) => !span.source));
            const lanesByDay = days.map(() => 0);
            for (const { id, start, end, source } of allDaySpans) {
              if (source) continue;
              const lane = lanes.get(id)?.lane ?? 0;
              for (let column = start; column < end; column++) {
                lanesByDay[column] = Math.max(lanesByDay[column], lane + 1);
              }
            }
            return (
              <div
                className="kona-week-calendar__month-week"
                key={item.key}
                role="row"
                aria-rowindex={index - periods.firstIndex + 2}
                style={{ top: item.start, height: item.size }}
                data-kona-period={item.key}
              >
                {days.map((day, column) => {
                  if (!day) {
                    return <div className="kona-week-calendar__month-day" key={column} role="gridcell" aria-disabled />;
                  }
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
                      <div className="kona-week-calendar__month-day-header">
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
                      </div>
                      <div
                        className="kona-week-calendar__date-events"
                        style={{ '--kona-month-all-day-lanes': lanesByDay[column] } as CSSProperties}
                      >
                        {allDaySpans.filter((span) => span.start === column).map(({ event, end, id, source, preview }) => {
                          const style = {
                            '--kona-month-event-days': end - column,
                            '--kona-month-event-lane': lanes.get(id)?.lane ?? 0,
                          } as CSSProperties;
                          return preview ? (
                            <div
                              className="kona-week-calendar__event"
                              key={`preview:${id}`}
                              style={style}
                              data-kona-month-span=""
                              data-kona-month-resize-preview=""
                              aria-hidden="true"
                            >
                              <span>{event.title}</span>
                            </div>
                          ) : (
                            <EventBlock
                              key={`event:${id}`}
                              event={event}
                              day={day}
                              surface="month"
                              locale={locale}
                              style={style}
                              monthSegmentEnd={days[end - 1]}
                              monthResizeSource={source}
                              onMonthResizePreview={previewResize}
                              onEventChange={onEventChange}
                              onEventSelect={onEventSelect}
                              tabbable={day >= visibleStart && day <= visibleEnd}
                            />
                          );
                        })}
                        {eventsOnDay(timedEvents, day).map((event) => (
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

function monthSpan(
  days: (ISODate | undefined)[], event: AllDayEvent, dates: AllDayEventDates, source: boolean, preview = false,
) {
  const start = days.findIndex((day) => day && day >= dates.startDate && day < dates.endDate);
  if (start === -1) return [];
  const stop = days.findIndex((day, column) => column > start && (!day || day >= dates.endDate));
  return [{ id: event.id, track: 'all-day', start, end: stop === -1 ? days.length : stop, event, source, preview }];
}
