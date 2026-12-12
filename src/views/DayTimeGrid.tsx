import { Button } from '@ui-sdk/react/button';
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { KonaCalendarDaysViewProps, KonaCalendarEventDates } from '../KonaCalendar.js';
import { bindHourLabels } from './dayScroll.js';
import { dateAtMinute, minuteOfDay, minutesPerDay } from './eventDates.js';
import { TimeColumn, type DayColumn } from './TimeColumn.js';
import { createClockFormat, type createTimeZoneClocks, timeFormatOptions } from './timeDisplay.js';
import { fullDayHours, timePosition, validVisibleHours } from './timeGrid.js';
import { TimeGutter } from './TimeGutter.js';
import type { EventCards } from './useEventCards.js';

const hourMinutes = Array.from({ length: 24 }, (_, hour) => hour * 60);

interface DayTimeGridProps extends Pick<
  KonaCalendarDaysViewProps,
  'timeFormat' | 'creationMode' | 'areas' | 'renderArea' | 'renderAreaContextMenu'
> {
  cards: EventCards;
  days: DayColumn[];
  timeLabelDay: string;
  zoneClocks: ReturnType<typeof createTimeZoneClocks>;
  allDayIndex: (day: string) => number;
  displayedHours: ReturnType<typeof useDisplayedHours>;
  draft?: KonaCalendarEventDates;
}

export function useDisplayedHours(
  days: RefObject<HTMLDivElement | null>,
  visibleHours: KonaCalendarDaysViewProps['visibleHours'],
) {
  const scroller = useRef<HTMLDivElement>(null);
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

  useLayoutEffect(() => {
    if (days.current) return bindHourLabels(days.current);
  }, [days, startMinute, endMinute]);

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
  }, [startMinute, endMinute]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (later && element) element.scrollTop += element.clientHeight / 3;
  }, [later]);

  function toggle(side: 'earlier' | 'later') {
    setExpansion((current) => ({ ...current, [side]: !current[side] }));
  }

  return { scroller, timeHours, startMinute, endMinute, earlier, later, toggle };
}

export function DayTimeGrid({
  cards,
  days,
  displayedHours,
  timeLabelDay,
  timeFormat,
  zoneClocks,
  draft,
  allDayIndex,
  ...areaOptions
}: DayTimeGridProps) {
  const { clock, cardProps } = cards;
  const { now, locale } = cardProps;
  const { timeHours, startMinute, endMinute, earlier, later, toggle } = displayedHours;
  const timeTrackId = useId();

  const visibleTicks = hourMinutes.filter(
    (minute) => minute >= timeHours.startMinute && minute < timeHours.endMinute,
  );
  const firstTick = visibleTicks[0];
  // Skip the partial-hour label when it would crowd the next full hour.
  if (firstTick === undefined || firstTick - timeHours.startMinute >= 20) {
    visibleTicks.unshift(timeHours.startMinute);
  }

  const nowMinute = now ? minuteOfDay(now) : -1;
  const markerTop =
    nowMinute >= timeHours.startMinute && nowMinute < timeHours.endMinute
      ? `${timePosition(nowMinute, timeHours) * 100}%`
      : undefined;

  const hourFormat = useMemo(
    () => createClockFormat(locale, timeFormat, 'UTC', !!timeFormat),
    [locale, timeFormat],
  );
  const clockFormat = useMemo(() => createClockFormat(locale, timeFormat, 'UTC'), [locale, timeFormat]);
  const areaFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        ...timeFormatOptions(timeFormat),
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale, timeFormat],
  );
  const timedDraft = draft && 'startDateTime' in draft ? draft : undefined;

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
        onClick={() => toggle(side)}
      >
        <span aria-hidden="true" className="kona-scheduler__hours-chevron" />
        {`${expanded ? 'Hide' : 'Show'} hours ${side === 'earlier' ? 'before' : 'after'} ${time}`}
      </Button>
    );
  }

  return (
    <div className="kona-scheduler__time-grid" ref={displayedHours.scroller}>
      {startMinute > 0 && hoursToggle('earlier', startMinute, earlier)}
      <div
        id={timeTrackId}
        className="kona-scheduler__time-track"
        style={
          {
            '--kona-visible-duration': (timeHours.endMinute - timeHours.startMinute) / 60,
            '--kona-hour-offset': -(timeHours.startMinute % 60) / 60,
          } as CSSProperties
        }
      >
        {highlights}
        {markerTop && (
          <div className="kona-scheduler__now-guide" style={{ top: markerTop }} aria-hidden="true" />
        )}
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
                <span>
                  {(minute % 60 === 0 ? hourFormat : clockFormat).format(Date.UTC(2000, 0, 1, 0, minute))}
                </span>
                {zoneClocks.map(({ name, clock: zoneClock }) => (
                  <span key={name} data-kona-zone={name}>
                    {zoneClock.format(instant)}
                  </span>
                ))}
              </div>
            );
          })}
          {markerTop && now && (
            <div className="kona-scheduler__clock-row kona-scheduler__now-label" style={{ top: markerTop }}>
              <span>{clock.format(now)}</span>
              {zoneClocks.map(({ name, clock: zoneClock }) => (
                <span key={name} data-kona-zone={name}>
                  {zoneClock.format(now)}
                </span>
              ))}
            </div>
          )}
        </TimeGutter>

        {days.map((column) => (
          <TimeColumn
            key={column.item.key}
            column={column}
            cardProps={cardProps}
            timeHours={timeHours}
            allDayIndex={allDayIndex}
            markerTop={markerTop}
            timedDraft={timedDraft}
            areaFormat={areaFormat}
            {...areaOptions}
          />
        ))}
      </div>
      {endMinute < minutesPerDay && hoursToggle('later', endMinute, later)}
    </div>
  );
}
