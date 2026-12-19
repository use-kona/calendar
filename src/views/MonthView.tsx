import { addDays, addMonths, firstDayOfWeek, startOfMonth, todayDate, weekdayNames } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { ExternalDropPreviewContext } from '../CalendarDrag.js';
import type { KonaCalendarViewProps } from '../KonaCalendar.js';
import { createDatePeriods } from './datePeriods.js';
import { MonthWeek } from './MonthWeek.js';
import { monthEventRows, splitEvents } from './monthWeekEvents.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventCards } from './useEventCards.js';
import { useRangeCreation } from './useRangeCreation.js';
import { useCalendarText } from '../translations.js';

const headerHeight = 32;
const weekHeight = 96;
const weekdays = [0, 1, 2, 3, 4, 5, 6];

export function MonthView(props: KonaCalendarViewProps) {
  const { date, locale, weekStartsOn, events, eventDraft, onDateChange, onVisibleRangeChange } = props;

  const text = useCalendarText();
  const externalPreviewId = useContext(ExternalDropPreviewContext);
  const firstWeekday = weekStartsOn ?? firstDayOfWeek(locale);
  const periods = createDatePeriods('week', firstWeekday);
  const anchor = periods.indexOf(startOfMonth(date));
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

  const cards = useEventCards(props);
  const { preview: movePreview, copying } = cards.cardProps.move;
  const original = useMemo(() => splitEvents(events), [events]);
  const projected = useMemo(
    () => {
      if (!movePreview) return;
      if (copying) return splitEvents([...events, ...movePreview.values()]);
      return splitEvents(events.map((event) => movePreview.get(event.id) ?? event));
    },
    [events, movePreview, copying],
  );

  const { selection, onPointerDown } = useRangeCreation(props);
  const selectedDates = selection?.dates ?? eventDraft;
  const draft = selectedDates && 'startDate' in selectedDates ? selectedDates : undefined;

  const [focusedDate, setFocusedDate] = useState<ISODate>();
  const pendingFocus = useRef<ISODate | undefined>(undefined);
  const isVisible = (day: ISODate) => day >= visibleStart && day <= visibleEnd;
  const focusableDate = [focusedDate, date].find((day) => day && isVisible(day)) ?? visibleStart;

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
      case 'ArrowLeft':
        destination = addDays(day, rtl ? 1 : -1);
        break;
      case 'ArrowRight':
        destination = addDays(day, rtl ? -1 : 1);
        break;
      case 'ArrowUp':
        destination = addDays(day, -7);
        break;
      case 'ArrowDown':
        destination = addDays(day, 7);
        break;
      case 'Home':
        destination = addDays(day, -column);
        break;
      case 'End':
        destination = addDays(day, 6 - column);
        break;
      case 'PageUp':
        destination = addMonths(day, event.shiftKey ? -12 : -1);
        break;
      case 'PageDown':
        destination = addMonths(day, event.shiftKey ? 12 : 1);
        break;
      default:
        return;
    }
    event.preventDefault();
    pendingFocus.current = destination;
    setFocusedDate(destination);
    reveal(periods.indexOf(destination));
  }

  const today = todayDate();
  const names = weekdayNames(locale, 'short');
  const fullNames = weekdayNames(locale, 'long');
  const dateNumber = new Intl.NumberFormat(locale, { useGrouping: false });

  const navigation = {
    date,
    visibleStart,
    visibleEnd,
    focusableDate,
    onFocusDate: setFocusedDate,
    navigateDate,
    selectDate,
    reveal,
  };
  const schedule = { original, projected, externalPreviewId, draft, cards };

  return (
    <div
      className="kona-scheduler__month"
      ref={scroller}
      onPointerDown={onPointerDown}
      data-kona-create-enabled={onPointerDown ? '' : undefined}
      role="region"
      aria-label={text.calendarWeeks}
      tabIndex={0}
    >
      <div
        className="kona-scheduler__month-grid"
        style={
          {
            '--kona-month-event-rows': monthEventRows,
            '--kona-month-week-height': `${weekHeight}px`,
          } as CSSProperties
        }
        role="grid"
        aria-label={text.calendarMonths}
        aria-rowcount={periods.lastIndex - periods.firstIndex + 2}
        aria-colcount={7}
      >
        <div
          className="kona-scheduler__month-weekdays"
          role="row"
          aria-rowindex={1}
          style={{ height: headerHeight }}
        >
          {weekdays.map((column) => {
            const weekday = (column + firstWeekday) % 7;
            return (
              <div
                key={column}
                role="columnheader"
                data-weekend={weekday % 6 === 0 ? '' : undefined}
                aria-label={fullNames[weekday]}
              >
                {names[weekday]}
              </div>
            );
          })}
        </div>
        <div className="kona-scheduler__month-weeks" role="rowgroup" style={{ height: size }}>
          {items.map((item) => (
            <MonthWeek
              key={item.key}
              item={item}
              periods={periods}
              schedule={schedule}
              navigation={navigation}
              today={today}
              dateNumber={dateNumber}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
