import { stackSpans } from '@ui-sdk/core';
import { firstDayOfWeek, formatDate, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { WeekCalendarArea, WeekCalendarDaysViewProps } from '../WeekCalendar.js';
import { AreaBlock } from './AreaBlock.js';
import { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import { dateAtMinute, eventsOnDay, minutesPerDay, timedEventSpan, timedRangeOverlaps } from './eventDates.js';
import { periodCount, useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventCreation } from './useEventCreation.js';

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const snapSlots = Array.from({ length: periodCount }, (_, slot) => slot);
const timeGutter = 60;
const emptyAreas: readonly WeekCalendarArea[] = [];

export function DaysView({
  date,
  daysCount,
  view,
  locale,
  weekStartsOn,
  events,
  eventDraft,
  areas = emptyAreas,
  onDateChange,
  onVisibleRangeChange,
  onEventCreate,
  onEventChange,
  onEventSelect,
}: WeekCalendarDaysViewProps) {
  const firstWeekday = weekStartsOn ?? firstDayOfWeek(locale);
  const periods = useMemo(() => createDatePeriods(view === 'WorkWeek' ? 'workday' : 'day', firstWeekday), [view, firstWeekday]);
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
  const [movingEventId, setMovingEventId] = useState<string>();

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
  const areaFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }), [locale]);
  const { selection, onPointerDown } = useEventCreation(onEventCreate);
  const draft = selection?.dates ?? eventDraft;
  const allDayDraft = draft && 'startDate' in draft ? draft : undefined;
  const timedDraft = draft && 'startDateTime' in draft ? draft : undefined;
  const draftLabel = timedDraft && timeFormat.formatRange(timedDraft.startDateTime, timedDraft.endDateTime);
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

  const allDaySpans = useMemo(() => {
    const spans = events.flatMap((event) => {
      if (!('startDate' in event)) return [];
      const start = periods.indexAtOrAfter(event.startDate);
      const end = periods.indexAtOrAfter(event.endDate);
      return start < end ? [{ id: event.id, track: 'all-day', start, end, event }] : [];
    });
    const lanes = stackSpans(spans);
    return spans.map((span) => ({ ...span, lane: lanes.get(span.id)?.lane ?? 0 }));
  }, [events, periods]);

  const firstItem = items[0];
  const windowStart = firstItem ? Number(firstItem.key) - firstItem.index : anchor;
  const dayWidth = size / periodCount;
  const allDayBlocks = allDaySpans.flatMap(({ start, end, event, lane }) => {
    if (!items.some((item) => Number(item.key) >= start && Number(item.key) < end)) return [];
    const first = Math.max(start, windowStart);
    const last = Math.min(end, windowStart + periodCount);
    const labelIndex = Math.min(last - 1, Math.max(first, visible?.first ?? first));
    const style = {
      '--kona-all-day-lane': lane,
      '--kona-all-day-label-offset': `${(labelIndex - first) * dayWidth}px`,
      left: `calc(${(first - windowStart) * dayWidth}px + 0.25rem)`,
      width: `calc(${(last - first) * dayWidth}px - 0.5rem)`,
    } as CSSProperties;

    return [{
      event,
      lane,
      labelIndex,
      style,
      tabbable: !!visible && end > visible.first && start <= visible.last,
    }];
  });
  const allDayLaneCount = allDayBlocks.reduce((count, block) => Math.max(count, block.lane + 1), 0);

  function selectDate(day: string) {
    preservePosition(day);
    onDateChange(day);
  }

  return (
    <div
      className="kona-week-calendar__days"
      style={{ '--kona-time-gutter': `${timeGutter}px` } as CSSProperties}
      ref={scroller}
      onPointerDown={onPointerDown}
      data-kona-create-enabled={onPointerDown ? '' : undefined}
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
          {dayEvents.map(({ day, item, tabbable }) => (
            <div
              className="kona-week-calendar__all-day"
              key={item.key}
              style={{ left: timeGutter + item.start, width: item.size }}
              data-kona-period={item.key}
              data-kona-drop-day={day}
              data-kona-drop-surface="all-day"
              data-kona-create-preview={allDayDraft && day >= allDayDraft.startDate && day < allDayDraft.endDate ? '' : undefined}
            >
              <Button
                className="kona-week-calendar__date"
                aria-current={day === today ? 'date' : undefined}
                tabIndex={tabbable ? undefined : -1}
                onClick={() => selectDate(day)}
              >
                {formatDate(day, locale, { weekday: 'short', month: 'short', day: 'numeric' })}
              </Button>
            </div>
          ))}
          <div className="kona-week-calendar__all-day-events">
            <div
              className="kona-week-calendar__all-day-track"
              style={{ '--kona-all-day-lanes': allDayLaneCount } as CSSProperties}
            >
              {allDayBlocks.map(({ event, labelIndex, style, tabbable }) => (
                <EventBlock
                  key={event.id}
                  event={event}
                  day={periods.dayAt(labelIndex)}
                  period={labelIndex}
                  allDayIndex={periods.indexAtOrAfter}
                  surface="all-day"
                  locale={locale}
                  onEventChange={onEventChange}
                  onEventSelect={onEventSelect}
                  moving={event.id === movingEventId}
                  onMovingEventChange={setMovingEventId}
                  nextDay={(direction) => periods.dayAt(labelIndex + direction)}
                  tabbable={tabbable}
                  style={style}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="kona-week-calendar__time-grid">
          <div className="kona-week-calendar__hours" aria-hidden="true">
            {hours.map((hour) => (
              <div key={hour} data-kona-hour={hour}>{hourFormat.format(Date.UTC(2000, 0, 1, hour))}</div>
            ))}
          </div>
          {dayEvents.map(({ day, item, events, tabbable, nextDay }) => {
            const dayStart = dateAtMinute(day);
            const dayEnd = dateAtMinute(day, minutesPerDay);
            const draftSpan = timedDraft && timedRangeOverlaps(timedDraft, dayStart, dayEnd)
              ? timedEventSpan(timedDraft, dayStart, dayEnd) : undefined;
            const spans = events.filter((event) => 'startDateTime' in event).map((event) => ({
              id: event.id,
              track: day,
              ...timedEventSpan(event, dayStart, dayEnd),
              event,
            }));
            const lanes = stackSpans(spans);
            const areaSpans = areas.filter((area) => timedRangeOverlaps(area, dayStart, dayEnd)).map((area) => {
              const { start, end } = timedEventSpan(area, dayStart, dayEnd);
              return { id: area.id, track: day, start, end: Math.min(end, minutesPerDay), area };
            });
            const areaLanes = stackSpans(areaSpans);
            const areaLaneCount = areaSpans.reduce((count, { id }) => Math.max(count, areaLanes.get(id)?.lanes ?? 0), 0);

            return (
              <div
                className="kona-week-calendar__time-column"
                key={item.key}
                style={{
                  left: timeGutter + item.start,
                  width: item.size,
                  '--kona-area-lanes': areaLaneCount,
                } as CSSProperties}
                data-kona-period={item.key}
                data-kona-drop-day={day}
                data-kona-drop-surface="time"
              >
                {areaSpans.map(({ start, end, area }) => {
                  const label = `${area.title}, ${areaFormat.formatRange(area.startDateTime, area.endDateTime)}`;
                  const style = {
                    '--kona-area-top': `${start * 100 / minutesPerDay}%`,
                    '--kona-area-height': `${(end - start) * 100 / minutesPerDay}%`,
                    '--kona-area-lane': areaLanes.get(area.id)?.lane ?? 0,
                    '--kona-area-color': area.color,
                  } as CSSProperties;
                  return (
                    <AreaBlock
                      key={area.id}
                      title={area.title}
                      description={label}
                      style={style}
                      tabbable={tabbable}
                    />
                  );
                })}
                <div className="kona-week-calendar__timed-events">
                  {draftSpan && (
                    <div
                      className="kona-week-calendar__timed-create-preview"
                      data-kona-create-preview=""
                      aria-hidden="true"
                      style={{
                        top: `${draftSpan.start * 100 / minutesPerDay}%`,
                        height: `${(draftSpan.end - draftSpan.start) * 100 / minutesPerDay}%`,
                      }}
                    >
                      {draftLabel}
                    </div>
                  )}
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
                        moving={event.id === movingEventId}
                        onMovingEventChange={setMovingEventId}
                        nextDay={nextDay}
                        tabbable={tabbable}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
