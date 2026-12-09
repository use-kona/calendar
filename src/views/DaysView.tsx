import { stackSpans } from '@ui-sdk/core';
import { firstDayOfWeek, formatDate, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useId, useLayoutEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { KonaCalendarArea, KonaCalendarDaysViewProps, KonaCalendarEvent } from '../KonaCalendar.js';
import { EventTitle } from './EventTitle.js';
import { ResponseIcon } from './ResponseIcon.js';
import { AreaBlock } from './AreaBlock.js';
import { TimeGutter } from './TimeGutter.js';
import { createDatePeriods } from './datePeriods.js';
import { useCurrentMinute } from './useCurrentMinute.js';
import { EventBlock, eventAppearance } from './EventBlock.js';
import { dateAtMinute, eventsOnDay, minuteOfDay, minutesPerDay, plannedMinutesOnDay, timedEventSpan, timedRangeOverlaps } from './eventDates.js';
import type { AllDayEventDates, AllDayResizePreview } from './eventDates.js';
import { createClockFormat, createDurationFormat, createEventTimeFormat, createTimeZoneClocks, timeFormatOptions } from './timeDisplay.js';
import { clipTimeSpan, fullDayHours, timePosition, validVisibleHours } from './timeGrid.js';
import { periodCount, useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventMovePreview } from './useEventMovePreview.js';
import { useRangeCreation } from './useRangeCreation.js';

const hourMinutes = Array.from({ length: 24 }, (_, hour) => hour * 60);
const snapSlots = Array.from({ length: periodCount }, (_, slot) => slot);
const emptyAreas: readonly KonaCalendarArea[] = [];
const minDayWidth = 108;

export function DaysView({
  date,
  daysCount,
  view,
  locale,
  weekStartsOn,
  events,
  creationMode = 'event',
  eventDraft,
  areas = emptyAreas,
  areaDraft,
  renderAreaContextMenu,
  onAreaCreate,
  visibleHours,
  timeFormat,
  timeZones,
  onDateChange,
  onVisibleRangeChange,
  onEventCreate,
  onEventChange,
  onEventsChange,
  onEventSelect,
  renderEventContextMenu,
  selectedEventIds,
  onSelectedEventIdsChange,
}: KonaCalendarDaysViewProps) {
  const zoneClocks = useMemo(() => createTimeZoneClocks(locale, timeFormat, timeZones), [locale, timeFormat, timeZones]);
  const clockCount = zoneClocks.length + 1;
  const clockWidth = timeFormat === '12-hour' ? 66 : 60;
  const [viewportWidth, setViewportWidth] = useState(Infinity);
  const timeGutter = Math.min(clockCount * clockWidth, Math.max(clockWidth, viewportWidth - minDayWidth));
  const firstWeekday = weekStartsOn ?? firstDayOfWeek(locale);
  const periods = useMemo(() => createDatePeriods(view === 'WorkWeek' ? 'workday' : 'day', firstWeekday), [view, firstWeekday]);
  const startsAtWeekBoundary = view === 'WorkWeek' || view === 'Week';
  const anchorFor = (day: string) => Math.max(
    periods.firstIndex,
    periods.indexOf(startsAtWeekBoundary ? startOfWeek(day, firstWeekday) : day),
  );
  const anchor = anchorFor(date);
  const { scroller, items, size, visible, reveal, preservePosition } = useDateVirtualizer({
    anchor,
    date,
    firstIndex: periods.firstIndex,
    lastIndex: periods.lastIndex,
    minSize: minDayWidth,
    visibleCount: daysCount,
    horizontal: true,
    inset: timeGutter,
  });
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
  const configuredHours = visibleHours && validVisibleHours(visibleHours) ? visibleHours : fullDayHours;
  const { startMinute, endMinute } = configuredHours;
  const rangeKey = `${startMinute}-${endMinute}`;
  const [expansion, setExpansion] = useState({ rangeKey, earlier: false, later: false });
  const { earlier, later } = expansion.rangeKey === rangeKey ? expansion : { earlier: false, later: false };
  if (expansion.rangeKey !== rangeKey) setExpansion({ rangeKey, earlier, later });
  const timeHours = {
    startMinute: earlier ? 0 : startMinute,
    endMinute: later ? minutesPerDay : endMinute,
  };
  const timeTrackId = useId();
  const timeLabelDay = periods.dayAt(visible?.first ?? anchor);
  const visibleTicks = hourMinutes.filter((minute) => minute >= timeHours.startMinute && minute < timeHours.endMinute);
  const firstTick = visibleTicks[0];
  if (firstTick === undefined || firstTick - timeHours.startMinute >= 20) visibleTicks.unshift(timeHours.startMinute);
  const move = useEventMovePreview();
  const { preview: movePreview } = move;
  // Lay out the proposed schedule while keeping the original drag sources mounted.
  const layoutEvents = useMemo(() => movePreview
    ? events.flatMap((event) => {
      const projected = movePreview.get(event.id);
      return projected ? [projected, event] : [event];
    }) : events, [events, movePreview]);
  const selectedEvents = useMemo(() => events.filter((event) => selectedEventIds?.has(event.id)), [events, selectedEventIds]);
  const [resizePreview, setResizePreview] = useState<AllDayResizePreview>();

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (startMinute !== 0 || endMinute !== minutesPerDay) {
      element.scrollTop = 0;
      return;
    }
    const firstHour = element.querySelector<HTMLElement>('[data-kona-hour="0"]');
    const morningHour = element.querySelector<HTMLElement>('[data-kona-hour="8"]');
    if (firstHour && morningHour) element.scrollTop = morningHour.offsetTop - firstHour.offsetTop;
  }, [scroller, startMinute, endMinute]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (later && element) element.scrollTop += element.clientHeight / 3;
  }, [scroller, later]);

  const now = useCurrentMinute();
  const today = todayDate();
  const nowMinute = now ? minuteOfDay(now) : -1;
  const markerTop = nowMinute >= timeHours.startMinute && nowMinute < timeHours.endMinute
    ? `${timePosition(nowMinute, timeHours) * 100}%` : undefined;
  const clock = useMemo(() => createClockFormat(locale, timeFormat), [locale, timeFormat]);
  const formatDuration = useMemo(() => createDurationFormat(locale), [locale]);
  const formatEventTime = createEventTimeFormat(clock, formatDuration);
  const englishWeekdays = clock.resolvedOptions().locale.split('-')[0] === 'en';
  const hourFormat = useMemo(() => createClockFormat(locale, timeFormat, 'UTC', !!timeFormat), [locale, timeFormat]);
  const clockFormat = useMemo(() => createClockFormat(locale, timeFormat, 'UTC'), [locale, timeFormat]);
  const areaFormat = useMemo(() => new Intl.DateTimeFormat(locale, {
    ...timeFormatOptions(timeFormat), dateStyle: 'medium', timeStyle: 'short',
  }), [locale, timeFormat]);
  const { selection, onPointerDown } = useRangeCreation({ creationMode, onEventCreate, onAreaCreate });
  const draft = selection?.dates ?? (creationMode === 'area' ? areaDraft : eventDraft);
  const allDayDraft = draft && 'startDate' in draft ? draft : undefined;
  const timedDraft = draft && 'startDateTime' in draft ? draft : undefined;
  const draftLabel = timedDraft && formatEventTime(timedDraft);
  const dayEvents = items.map((item) => {
    const index = Number(item.key);
    const day = periods.dayAt(index);
    const dayItems = eventsOnDay(layoutEvents, day);
    const scheduled = movePreview ? dayItems.filter((event) => !move.isPreview(event)) : dayItems;
    const weekday = formatDate(day, locale, { weekday: 'short' });
    return {
      day,
      item,
      weekday: englishWeekdays ? weekday.slice(0, 2) : weekday,
      planned: formatDuration(plannedMinutesOnDay(scheduled, day)),
      events: dayItems,
      tabbable: !!visible && index >= visible.first && index <= visible.last,
      nextDay: (direction: -1 | 1) => periods.dayAt(index + direction),
    };
  });

  const allDaySpans = useMemo(() => {
    const spans = layoutEvents.flatMap((event) => {
      if (!('startDate' in event)) return [];
      const start = periods.indexAtOrAfter(event.startDate);
      const end = periods.indexAtOrAfter(event.endDate);
      if (!(start < end)) return [];
      const projected = movePreview?.get(event.id);
      const source = (!!projected && projected !== event) || resizePreview?.id === event.id;
      const span = { id: event.id, track: 'all-day', start, end, event, source, preview: false };
      if (resizePreview?.id !== event.id) return [span];

      // Keep the original button mounted until its drag ends.
      const previewStart = periods.indexAtOrAfter(resizePreview.dates.startDate);
      const previewEnd = periods.indexAtOrAfter(resizePreview.dates.endDate);
      return previewStart < previewEnd
        ? [span, { ...span, start: previewStart, end: previewEnd, source: false, preview: true }]
        : [span];
    });
    const lanes = stackSpans(spans.filter(({ source }) => !source));
    return spans.map((span) => ({ ...span, lane: lanes.get(span.id)?.lane ?? 0 }));
  }, [layoutEvents, periods, resizePreview, movePreview]);

  const firstItem = items[0];
  const windowStart = firstItem ? Number(firstItem.key) - firstItem.index : anchor;
  const dayWidth = size / periodCount;
  const allDayBlocks = allDaySpans.flatMap(({ start, end, event, lane, source, preview }) => {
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
      source,
      preview,
      style,
      resizeStart: first === start ? periods.dayAt(start) : undefined,
      resizeEnd: last === end ? periods.dayAt(end - 1) : undefined,
      tabbable: !!visible && end > visible.first && start <= visible.last,
    }];
  });
  const allDayLaneCount = allDayBlocks.reduce((count, block) => block.source ? count : Math.max(count, block.lane + 1), 0);

  function previewResize(event: KonaCalendarEvent, dates?: AllDayEventDates) {
    setResizePreview((current) => dates ? { id: event.id, dates } : current?.id === event.id ? undefined : current);
  }

  function selectDate(day: string) {
    preservePosition(day);
    onDateChange(day);
  }

  function hoursHighlight(side: 'earlier' | 'later', minutes: number) {
    return (
      <div
        aria-hidden="true"
        className="kona-scheduler__hours-highlight"
        style={{
          [side === 'earlier' ? 'insetBlockStart' : 'insetBlockEnd']: 0,
          blockSize: `calc(${minutes / 60} * var(--kona-hour-height))`,
        }}
      />
    );
  }
  const highlights = (
    <>
      {earlier && hoursHighlight('earlier', startMinute)}
      {later && hoursHighlight('later', minutesPerDay - endMinute)}
    </>
  );

  function hoursToggle(side: 'earlier' | 'later', minute: number, expanded: boolean) {
    const time = clockFormat.format(Date.UTC(2000, 0, 1, 0, minute));
    return (
      <Button
        className="kona-scheduler__hours-toggle"
        data-side={side}
        aria-controls={timeTrackId}
        aria-expanded={expanded}
        onClick={() => setExpansion((current) => ({ ...current, [side]: !expanded }))}
      >
        <span aria-hidden="true" className="kona-scheduler__hours-chevron" />
        {`${expanded ? 'Hide' : 'Show'} hours ${side === 'earlier' ? 'before' : 'after'} ${time}`}
      </Button>
    );
  }

  return (
    <div
      className="kona-scheduler__days"
      style={{ '--kona-time-gutter': `${timeGutter}px` } as CSSProperties}
      ref={scroller}
      onPointerDown={onPointerDown}
      data-kona-create-enabled={onPointerDown ? '' : undefined}
      role="region"
      aria-label="Calendar days"
      tabIndex={0}
    >
      <div className="kona-scheduler__days-grid" style={{
        width: size + timeGutter,
        '--kona-clock-count': clockCount,
      } as CSSProperties} data-kona-time-zones={zoneClocks.length ? '' : undefined}>
        <div
          className="kona-scheduler__day-snap-track"
          style={{ gridTemplateColumns: `repeat(${periodCount}, minmax(0, 1fr))` }}
          aria-hidden="true"
        >
          {snapSlots.map((slot) => <span key={slot} />)}
        </div>
        <div className="kona-scheduler__day-header">
          <div className="kona-scheduler__all-day-label">
            {zoneClocks.length > 0 && (
              <div className="kona-scheduler__clock-row kona-scheduler__clock-headings" aria-label="Time zones">
                <span>Local</span>
                {zoneClocks.map(({ name, label }) => <span key={name} title={name} dir="auto">{label}</span>)}
              </div>
            )}
            <span>All day</span>
          </div>
          {dayEvents.map(({ day, item, weekday, planned, tabbable }) => (
            <div
              className="kona-scheduler__all-day"
              key={item.key}
              style={{ left: timeGutter + item.start, width: item.size }}
              data-kona-period={item.key}
              data-kona-drop-day={day}
              data-kona-drop-surface="all-day"
              data-kona-create-preview={allDayDraft && day >= allDayDraft.startDate && day < allDayDraft.endDate ? '' : undefined}
            >
              <Button
                className="kona-scheduler__date"
                aria-label={formatDate(day, locale)}
                aria-description={`Planned time: ${planned}`}
                aria-current={day === today ? 'date' : undefined}
                tabIndex={tabbable ? undefined : -1}
                onClick={() => selectDate(day)}
              >
                <span className="kona-scheduler__weekday">{weekday}</span>
                <span className="kona-scheduler__day-number">{formatDate(day, locale, { day: 'numeric' })}</span>
                <span className="kona-scheduler__planned" title={`Planned time: ${planned}`}>
                  {planned}<span className="kona-scheduler__info" aria-hidden="true">i</span>
                </span>
              </Button>
            </div>
          ))}
          <div className="kona-scheduler__all-day-events">
            <div
              className="kona-scheduler__all-day-track"
              style={{ '--kona-all-day-lanes': allDayLaneCount } as CSSProperties}
            >
              {allDayBlocks.map(({ event, labelIndex, source, preview, style, resizeStart, resizeEnd, tabbable }) => preview ? (
                <div
                  key={`preview:${event.id}`}
                  className="kona-scheduler__event"
                  style={{ ...style, ...eventAppearance(event, resizePreview?.dates ?? event, now) } as CSSProperties}
                  data-kona-response={event.responseStatus}
                  data-kona-all-day-resize-preview=""
                  aria-hidden="true"
                >
                  <EventTitle event={event} />
                  <ResponseIcon status={event.responseStatus} />
                </div>
              ) : (
                <EventBlock
                  now={now}
                  key={move.keyFor(event)}
                  event={event}
                  day={periods.dayAt(labelIndex)}
                  period={labelIndex}
                  allDayIndex={periods.indexAtOrAfter}
                  surface="all-day"
                  locale={locale}
                  formatEventTime={formatEventTime}
                  onEventChange={onEventChange}
                  onEventsChange={onEventsChange}
                  selectedEvents={selectedEvents}
                  renderEventContextMenu={renderEventContextMenu}
                  onEventSelect={onEventSelect}
                  selectedEventIds={selectedEventIds}
                  onSelectedEventIdsChange={onSelectedEventIdsChange}
                  move={move}
                  allDayResizeStart={resizeStart}
                  allDayResizeEnd={resizeEnd}
                  allDayResizeSource={source}
                  onAllDayResizePreview={previewResize}
                  revealResizeDay={(day) => reveal(periods.indexOf(day))}
                  nextDay={(direction, from) => {
                    const index = (from ? periods.indexOf(from) : labelIndex) + direction;
                    return periods.dayAt(Math.min(periods.lastIndex, Math.max(periods.firstIndex, index)));
                  }}
                  tabbable={tabbable}
                  style={style}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="kona-scheduler__time-grid">
          {startMinute > 0 && hoursToggle('earlier', startMinute, earlier)}
          <div
            id={timeTrackId}
            className="kona-scheduler__time-track"
            style={{
              '--kona-visible-duration': (timeHours.endMinute - timeHours.startMinute) / 60,
              '--kona-hour-offset': -(timeHours.startMinute % 60) / 60,
            } as CSSProperties}
          >
            {highlights}
            {markerTop && <div className="kona-scheduler__now-guide" style={{ top: markerTop }} aria-hidden="true" />}
            <TimeGutter day={timeLabelDay} hours={timeHours} localClock={clock} zoneClocks={zoneClocks}>
              {highlights}
              {visibleTicks.map((minute) => {
                const instant = dateAtMinute(timeLabelDay, minute);
                return (
                  <div
                    key={minute}
                    className="kona-scheduler__clock-row kona-scheduler__hour-tick"
                    data-kona-hour={minute / 60}
                    style={{ top: `${timePosition(minute, timeHours) * 100}%` }}
                  >
                    <span>{(minute % 60 === 0 ? hourFormat : clockFormat).format(Date.UTC(2000, 0, 1, 0, minute))}</span>
                    {zoneClocks.map(({ name, clock: zoneClock }) => (
                      <span key={name} data-kona-zone={name}>{zoneClock.format(instant)}</span>
                    ))}
                  </div>
                );
              })}
              {markerTop && now && (
                <div className="kona-scheduler__clock-row kona-scheduler__now-label" style={{ top: markerTop }}>
                  <span>{clock.format(now)}</span>
                  {zoneClocks.map(({ name, clock: zoneClock }) => <span key={name} data-kona-zone={name}>{zoneClock.format(now)}</span>)}
                </div>
              )}
            </TimeGutter>
            {dayEvents.map(({ day, item, events, tabbable, nextDay }) => {
              const dayStart = dateAtMinute(day);
              const dayEnd = dateAtMinute(day, minutesPerDay);
              const visibleStart = timeHours.startMinute ? dateAtMinute(day, timeHours.startMinute) : dayStart;
              const visibleEnd = timeHours.endMinute < minutesPerDay ? dateAtMinute(day, timeHours.endMinute) : dayEnd;
              const draftSpan = timedDraft && timedRangeOverlaps(timedDraft, visibleStart, visibleEnd)
                ? clipTimeSpan(timedEventSpan(timedDraft, dayStart, dayEnd), timeHours) : undefined;
              const spans = events.flatMap((event) => {
                if (!('startDateTime' in event) || !timedRangeOverlaps(event, visibleStart, visibleEnd)) return [];
                const { start, end } = clipTimeSpan(timedEventSpan(event, dayStart, dayEnd), timeHours);
                return start < end ? [{ id: event.id, track: day, start, end, event }] : [];
              });
              const lanes = stackSpans(movePreview ? spans.filter(({ event }) =>
                !movePreview.has(event.id) || movePreview.get(event.id) === event) : spans);
              const areaSpans = areas.flatMap((area) => {
                if (!timedRangeOverlaps(area, visibleStart, visibleEnd)) return [];
                const { start, end } = clipTimeSpan(timedEventSpan(area, dayStart, dayEnd), timeHours);
                return start < end ? [{ id: `area:${area.id}`, track: day, start, end, area }] : [];
              });
              const draftAreaSpan = creationMode === 'area' && draftSpan && draftSpan.start < draftSpan.end
                ? { id: 'draft', track: day, ...draftSpan, area: undefined } : undefined;
              const visibleAreas = draftAreaSpan ? [...areaSpans, draftAreaSpan] : areaSpans;
              const areaLanes = stackSpans(visibleAreas);
              const areaLaneCount = visibleAreas.reduce((count, { id }) => Math.max(count, areaLanes.get(id)?.lanes ?? 0), 0);

              return (
                <div
                  className="kona-scheduler__time-column"
                  key={item.key}
                  style={{
                    left: timeGutter + item.start,
                    width: item.size,
                    '--kona-area-lanes': areaLaneCount,
                  } as CSSProperties}
                  data-kona-period={item.key}
                  data-kona-drop-day={day}
                  data-kona-drop-surface="time"
                  data-kona-start-minute={timeHours.startMinute}
                  data-kona-end-minute={timeHours.endMinute}
                >
                  {day === today && markerTop && <div className="kona-scheduler__now-line" style={{ top: markerTop }} aria-hidden="true" />}
                  {visibleAreas.map(({ id, start, end, area }) => {
                    const style = {
                      '--kona-area-top': `${timePosition(start, timeHours) * 100}%`,
                      '--kona-area-height': `${(timePosition(end, timeHours) - timePosition(start, timeHours)) * 100}%`,
                      '--kona-area-lane': areaLanes.get(id)?.lane ?? 0,
                      '--kona-area-color': area?.color,
                    } as CSSProperties;
                    if (!area) return (
                      <div key={id} className="kona-scheduler__area" data-kona-create-preview="area" aria-hidden="true" style={style} />
                    );
                    return (
                      <AreaBlock
                        key={id}
                        area={area}
                        renderAreaContextMenu={renderAreaContextMenu}
                        description={`${area.title}, ${areaFormat.formatRange(area.startDateTime, area.endDateTime)}`}
                        style={style}
                        tabbable={tabbable}
                      />
                    );
                  })}
                  <div className="kona-scheduler__timed-events">
                    {creationMode === 'event' && draftSpan && draftSpan.start < draftSpan.end && (
                      <div
                        className="kona-scheduler__timed-create-preview"
                        data-kona-create-preview=""
                        aria-hidden="true"
                        style={{
                          top: `${timePosition(draftSpan.start, timeHours) * 100}%`,
                          height: `${(timePosition(draftSpan.end, timeHours) - timePosition(draftSpan.start, timeHours)) * 100}%`,
                        }}
                      >
                        {draftLabel}
                      </div>
                    )}
                    {spans.map(({ event }) => {
                      const { lane, lanes: count } = lanes.get(event.id) ?? { lane: 0, lanes: 1 };
                      const style = {
                        '--kona-event-start': `${lane * 100 / count}%`,
                        '--kona-event-width': `${100 / count}%`,
                      } as CSSProperties;
                      return (
                        <EventBlock
                          now={now}
                          key={move.keyFor(event)}
                          event={event}
                          day={day}
                          surface="time"
                          allDayIndex={periods.indexAtOrAfter}
                          timeHours={timeHours}
                          style={style}
                          locale={locale}
                          formatEventTime={formatEventTime}
                          onEventChange={onEventChange}
                          onEventsChange={onEventsChange}
                          selectedEvents={selectedEvents}
                          renderEventContextMenu={renderEventContextMenu}
                          onEventSelect={onEventSelect}
                          selectedEventIds={selectedEventIds}
                          onSelectedEventIdsChange={onSelectedEventIdsChange}
                          move={move}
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
          {endMinute < minutesPerDay && hoursToggle('later', endMinute, later)}
        </div>
      </div>
    </div>
  );
}
