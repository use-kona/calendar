import { firstDayOfWeek, formatDate, startOfWeek, todayDate, weekday as dayOfWeek } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { dailyViewDaysCount, KonaCalendarDaysCount } from '../CalendarViews.js';
import type { KonaCalendarDaysViewProps } from '../KonaCalendar.js';
import { AllDayTrack } from './AllDayTrack.js';
import { createDatePeriods } from './datePeriods.js';
import { DateSnapTrack } from './DateSnapTrack.js';
import { DayTimeGrid, useDisplayedHours } from './DayTimeGrid.js';
import { eventsOnDay, plannedMinutesOnDay } from './eventDates.js';
import { createTimeZoneClocks } from './timeDisplay.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventCards } from './useEventCards.js';
import { useRangeCreation } from './useRangeCreation.js';
import { useCalendarText } from '../translations.js';

const minDayWidth = 108;

export function DaysView(props: KonaCalendarDaysViewProps) {
  const {
    date,
    daysCount,
    locale,
    weekStartsOn,
    events,
    creationMode = 'event',
    eventDraft,
    areaDraft,
    onAreaCreate,
    timeFormat,
    timeZones,
    onDateChange,
    onVisibleRangeChange,
    onEventCreate,
  } = props;
  const text = useCalendarText();
  const cards = useEventCards(props);
  const {
    cardProps: { move },
    clock,
    formatDuration,
  } = cards;
  const today = todayDate();
  const englishWeekdays = clock.resolvedOptions().locale.split('-')[0] === 'en';

  const zoneClocks = useMemo(
    () => createTimeZoneClocks(locale, timeFormat, timeZones),
    [locale, timeFormat, timeZones],
  );
  const clockCount = zoneClocks.length + 1;
  const clockWidth = timeFormat === '12-hour' ? 66 : 60;
  const gutterWidth = Math.max(72, clockCount * clockWidth);
  const [viewportWidth, setViewportWidth] = useState(Infinity);
  const timeGutter = Math.min(gutterWidth, Math.max(clockWidth, viewportWidth - minDayWidth));

  const workWeek = daysCount === KonaCalendarDaysCount.WorkWeek;
  const visibleDays = dailyViewDaysCount(daysCount);
  const firstWeekday = workWeek ? 1 : (weekStartsOn ?? firstDayOfWeek(locale));
  const periods = useMemo(
    () => createDatePeriods(workWeek ? 'workday' : 'day', firstWeekday),
    [workWeek, firstWeekday],
  );
  const startsAtWeekBoundary = workWeek || daysCount === KonaCalendarDaysCount.Week;

  const firstDay = startsAtWeekBoundary ? startOfWeek(date, firstWeekday) : date;
  const anchor = Math.max(periods.firstIndex, periods.indexOf(firstDay));
  const viewport = useDateVirtualizer({
    anchor,
    date,
    firstIndex: periods.firstIndex,
    lastIndex: periods.lastIndex,
    minSize: minDayWidth,
    visibleCount: visibleDays,
    horizontal: true,
    inset: timeGutter,
  });

  const { scroller, items, size, visible, preservePosition } = viewport;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const update = () => setViewportWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller]);

  useVisibleRange(
    periods.dayAt(visible?.first ?? anchor),
    periods.dayAt(visible?.last ?? anchor),
    !!visible,
    onVisibleRangeChange,
  );

  function selectDate(day: string) {
    preservePosition(day);
    onDateChange(day);
  }

  const displayedHours = useDisplayedHours(scroller, props.visibleHours);
  const { selection, onPointerDown } = useRangeCreation({ creationMode, onEventCreate, onAreaCreate });
  const draft = selection?.dates ?? (creationMode === 'area' ? areaDraft : eventDraft);
  const allDayDraft = draft && 'startDate' in draft ? draft : undefined;

  const { preview: movePreview } = move;
  // Lay out the proposed schedule while keeping the original drag sources mounted.
  const layoutEvents = useMemo(
    () =>
      movePreview
        ? events.flatMap((event) => {
            const projected = movePreview.get(event.id);
            return projected ? [projected, event] : [event];
          })
        : events,
    [events, movePreview],
  );

  const dayEvents = items.map((item) => {
    const index = Number(item.key);
    const day = periods.dayAt(index);
    const dayItems = eventsOnDay(layoutEvents, day);
    const scheduled = movePreview ? dayItems.filter((event) => !move.isPreview(event)) : dayItems;
    const weekday = formatDate(day, locale, { weekday: 'short' });
    return {
      day,
      left: timeGutter + item.start,
      item,
      weekend: dayOfWeek(day) % 6 === 0,
      weekday: englishWeekdays ? weekday.slice(0, 2) : weekday,
      planned: formatDuration(plannedMinutesOnDay(scheduled, day)),
      events: dayItems,
      tabbable: !!visible && index >= visible.first && index <= visible.last,
      nextDay: (direction: -1 | 1) => periods.dayAt(index + direction),
    };
  });

  return (
    <div
      className="kona-scheduler__days"
      style={{ '--kona-time-gutter': `${timeGutter}px` } as CSSProperties}
      ref={scroller}
      onPointerDown={onPointerDown}
      data-kona-create-enabled={onPointerDown ? '' : undefined}
      role="region"
      aria-label={text.calendarDays}
      tabIndex={0}
    >
      <div
        className="kona-scheduler__days-grid"
        style={
          {
            '--kona-grid-width': `${size + timeGutter}px`,
            '--kona-clock-count': clockCount,
          } as CSSProperties
        }
        data-kona-time-zones={zoneClocks.length ? '' : undefined}
      >
        <DateSnapTrack />
        <div className="kona-scheduler__day-header">
          <div className="kona-scheduler__all-day-label">
            {zoneClocks.length > 0 && (
              <div
                className="kona-scheduler__clock-row kona-scheduler__clock-headings"
                aria-label={text.timeZones}
              >
                <span>{text.local}</span>
                {zoneClocks.map(({ name, label }) => (
                  <span key={name} title={name} dir="auto">
                    {label}
                  </span>
                ))}
              </div>
            )}
            <span>{text.allDay}</span>
          </div>
          {dayEvents.map(({ day, item, left, weekday, weekend, planned, tabbable }) => (
            <div
              className="kona-scheduler__all-day"
              key={item.key}
              style={{ left, width: item.size }}
              data-kona-period={item.key}
              data-kona-drop-day={day}
              data-weekend={weekend ? '' : undefined}
              data-kona-drop-surface="all-day"
              data-kona-create-preview={
                allDayDraft && day >= allDayDraft.startDate && day < allDayDraft.endDate ? '' : undefined
              }
            >
              <Button
                className="kona-scheduler__date"
                aria-label={formatDate(day, locale)}
                aria-description={text.plannedTime(planned)}
                aria-current={day === today ? 'date' : undefined}
                tabIndex={tabbable ? undefined : -1}
                onClick={() => selectDate(day)}
              >
                <span className="kona-scheduler__weekday">{weekday}</span>
                <span className="kona-scheduler__day-number">
                  {formatDate(day, locale, { day: 'numeric' })}
                </span>
                <span className="kona-scheduler__planned" title={text.plannedTime(planned)}>
                  {planned}
                  <span className="kona-scheduler__info" aria-hidden="true">
                    i
                  </span>
                </span>
              </Button>
            </div>
          ))}

          <AllDayTrack cards={cards} periods={periods} viewport={viewport} events={layoutEvents} />
        </div>
        <DayTimeGrid
          displayedHours={displayedHours}
          timeLabelDay={periods.dayAt(visible?.first ?? anchor)}
          zoneClocks={zoneClocks}
          days={dayEvents}
          allDayIndex={periods.indexAtOrAfter}
          draft={draft}
          cards={cards}
          timeFormat={timeFormat}
          creationMode={creationMode}
          areas={props.areas}
          onAreaSelect={props.onAreaSelect}
          onAreaChange={props.onAreaChange}
          renderArea={props.renderArea}
          renderAreaContextMenu={props.renderAreaContextMenu}
        />
      </div>
    </div>
  );
}
