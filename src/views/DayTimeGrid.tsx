import { Button } from '@ui-sdk/react/button';
import { useId, useLayoutEffect, useMemo, useState, type CSSProperties, type RefObject } from 'react';
import type { KonaCalendarArea, KonaCalendarDaysViewProps, KonaCalendarEventDates } from '../KonaCalendar.js';
import { bindDayScroll, hourViewport } from './dayScroll.js';
import { dateAtMinute, minuteOfDay, minutesPerDay } from './eventDates.js';
import { TimeColumn, type DayColumn } from './TimeColumn.js';
import { createClockFormat, type createTimeZoneClocks, timeFormatOptions } from './timeDisplay.js';
import { fullDayHours, timePosition, validVisibleHours } from './timeGrid.js';
import type { EventCards } from './useEventCards.js';
import { useCalendarText } from '../translations.js';

const hourMinutes = Array.from({ length: 24 }, (_, hour) => hour * 60);

interface DayTimeGridProps extends Pick<
  KonaCalendarDaysViewProps,
  | 'timeFormat'
  | 'renderHiddenHoursAction'
  | 'creationMode'
  | 'areas'
  | 'onAreaSelect'
  | 'onAreaChange'
  | 'renderArea'
  | 'renderAreaContextMenu'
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
    if (days.current) return bindDayScroll(days.current);
  }, [days, startMinute, endMinute]);

  useLayoutEffect(() => {
    if (!days.current) return;
    const element = hourViewport(days.current)?.scroller;
    if (!element) return;
    if (startMinute !== 0 || endMinute !== minutesPerDay) {
      element.scrollTop = 0;
      return;
    }

    const firstHour = element.querySelector<HTMLElement>('[data-kona-hour="0"]');
    const morningHour = element.querySelector<HTMLElement>('[data-kona-hour="8"]');
    if (firstHour && morningHour) element.scrollTop = morningHour.offsetTop - firstHour.offsetTop;
  }, [days, startMinute, endMinute]);

  useLayoutEffect(() => {
    if (!later || !days.current) return;
    const hours = hourViewport(days.current);
    if (hours) hours.scroller.scrollTop += hours.height / 3;
  }, [days, later]);

  function toggle(side: 'earlier' | 'later') {
    setExpansion((current) => ({ ...current, [side]: !current[side] }));
  }

  return { timeHours, startMinute, endMinute, earlier, later, toggle };
}

export function DayTimeGrid({
  cards,
  days,
  displayedHours,
  renderHiddenHoursAction,
  timeLabelDay,
  timeFormat,
  zoneClocks,
  draft,
  allDayIndex,
  ...areaOptions
}: DayTimeGridProps) {
  const text = useCalendarText();
  const { clock, cardProps } = cards;
  const { now, locale } = cardProps;
  const { timeHours, startMinute, endMinute, earlier, later, toggle } = displayedHours;
  const timeTrackId = useId();
  const [areaPreview, setAreaPreview] = useState<KonaCalendarArea>();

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

  function hoursPanel(side: 'earlier' | 'later', minute: number, expanded: boolean) {
    const time = clockFormat.format(Date.UTC(2000, 0, 1, 0, minute));
    const show = side === 'earlier' ? text.showHoursBefore : text.showHoursAfter;
    const hide = side === 'earlier' ? text.hideHoursBefore : text.hideHoursAfter;
    return (
      <div className="kona-scheduler__hours-panel" data-side={side}>
        <Button
          className="kona-scheduler__hours-toggle"
          aria-controls={timeTrackId}
          aria-expanded={expanded}
          onClick={() => toggle(side)}
        >
          <span aria-hidden="true" className="kona-scheduler__hours-chevron" />
          {expanded ? hide(time) : show(time)}
        </Button>
        {renderHiddenHoursAction?.({ side, expanded })}
      </div>
    );
  }

  return (
    <div className="kona-scheduler__time-grid">
      {startMinute > 0 && hoursPanel('earlier', startMinute, earlier)}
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
        <div className="kona-scheduler__hours" aria-hidden="true">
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
        </div>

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
            areaPreview={areaPreview}
            onAreaPreview={setAreaPreview}
            {...areaOptions}
          />
        ))}
      </div>
      {endMinute < minutesPerDay && hoursPanel('later', endMinute, later)}
    </div>
  );
}
