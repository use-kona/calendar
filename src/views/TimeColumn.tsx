import { stackSpans, type VirtualItem } from '@ui-sdk/core';
import { todayDate } from '@ui-sdk/core/date';
import type { CSSProperties } from 'react';
import type {
  KonaCalendarArea,
  KonaCalendarDaysViewProps,
  KonaCalendarEvent,
  KonaCalendarVisibleHours,
} from '../KonaCalendar.js';
import { AreaBlock } from './AreaBlock.js';
import { EventBlock } from './EventBlock.js';
import {
  dateAtMinute,
  minutesPerDay,
  timedEventSpan,
  timedRangeOverlaps,
  type TimedEventDates,
} from './eventDates.js';
import { timedResizeEdges } from './eventResize.js';
import { clipTimeSpan, timeSpanPosition } from './timeGrid.js';
import type { EventCards } from './useEventCards.js';

export interface DayColumn {
  weekend: boolean;
  day: string;
  item: VirtualItem;
  left: number;
  events: KonaCalendarEvent[];
  tabbable: boolean;
  nextDay: (direction: -1 | 1) => string;
}

interface TimeColumnProps extends Pick<
  KonaCalendarDaysViewProps,
  'areas' | 'onAreaSelect' | 'onAreaChange' | 'renderArea' | 'renderAreaContextMenu' | 'creationMode'
> {
  column: DayColumn;
  cardProps: EventCards['cardProps'];
  timeHours: KonaCalendarVisibleHours;
  allDayIndex: (day: string) => number;
  markerTop?: string;
  timedDraft?: TimedEventDates;
  areaFormat: Intl.DateTimeFormat;
  areaPreview?: KonaCalendarArea;
  onAreaPreview: (area?: KonaCalendarArea) => void;
}

const emptyAreas: readonly KonaCalendarArea[] = [];

export function TimeColumn({
  column,
  cardProps,
  timeHours,
  allDayIndex,
  markerTop,
  timedDraft,
  areaFormat,
  areas = emptyAreas,
  areaPreview,
  onAreaPreview,
  onAreaChange: changeArea,
  onAreaSelect: selectArea,
  renderArea,
  renderAreaContextMenu,
  creationMode,
}: TimeColumnProps) {
  const { day, events, item, tabbable, nextDay, left } = column;
  const { move, formatEventTime } = cardProps;
  const movePreview = move.preview;
  const today = todayDate();
  const dayStart = dateAtMinute(day);
  const dayEnd = dateAtMinute(day, minutesPerDay);
  const visibleStart = timeHours.startMinute ? dateAtMinute(day, timeHours.startMinute) : dayStart;
  const visibleEnd = timeHours.endMinute < minutesPerDay ? dateAtMinute(day, timeHours.endMinute) : dayEnd;

  function visibleSpan(dates: TimedEventDates) {
    if (!timedRangeOverlaps(dates, visibleStart, visibleEnd)) return;
    const span = clipTimeSpan(timedEventSpan(dates, dayStart, dayEnd), timeHours);
    if (span.start < span.end) return span;
  }

  const draftSpan = timedDraft && visibleSpan(timedDraft);

  const spans = events.flatMap((event) => {
    const span = 'startDateTime' in event && visibleSpan(event);
    return span ? [{ id: event.id, track: day, ...span, event }] : [];
  });
  const lanes = stackSpans(
    movePreview
      ? spans.filter(({ event }) => !movePreview.has(event.id) || movePreview.get(event.id) === event)
      : spans,
  );

  const onAreaChange = creationMode === 'area' ? changeArea : undefined;
  const onAreaSelect = creationMode === 'area' ? selectArea : undefined;
  const areaSpans = areas.flatMap((area) => {
    const span = visibleSpan(area);
    return span ? [{ id: 'area:' + area.id, track: day, ...span, area }] : [];
  });
  if (areaPreview) {
    const span = visibleSpan(areaPreview);
    if (span) areaSpans.push({ id: 'preview', track: day, ...span, area: areaPreview });
  }
  const draftAreaSpan =
    creationMode === 'area' && draftSpan
      ? { id: 'draft', track: day, ...draftSpan, area: undefined }
      : undefined;
  const visibleAreas = draftAreaSpan ? [...areaSpans, draftAreaSpan] : areaSpans;
  // Keep the pointer capture target mounted without reserving a second lane.
  const sourceId = areaPreview && 'area:' + areaPreview.id;
  const areaLanes = stackSpans(sourceId ? visibleAreas.filter(({ id }) => id !== sourceId) : visibleAreas);
  const areaLaneCount = visibleAreas.reduce(
    (count, { id }) => Math.max(count, areaLanes.get(id)?.lanes ?? 0),
    0,
  );

  return (
    <div
      className="kona-scheduler__time-column"
      style={
        {
          left,
          width: item.size,
          '--kona-area-lanes': areaLaneCount,
        } as CSSProperties
      }
      data-kona-area-editable={onAreaChange || onAreaSelect ? '' : undefined}
      data-kona-period={item.key}
      data-kona-drop-day={day}
      data-weekend={column.weekend ? '' : undefined}
      data-kona-drop-surface="time"
      data-kona-start-minute={timeHours.startMinute}
      data-kona-end-minute={timeHours.endMinute}
    >
      {day === today && markerTop && (
        <div className="kona-scheduler__now-line" style={{ top: markerTop }} aria-hidden="true" />
      )}
      {visibleAreas.map(({ id, start, end, area }) => {
        const { top, height } = timeSpanPosition({ start, end }, timeHours);
        const style = {
          '--kona-area-top': top,
          '--kona-area-height': height,
          '--kona-area-lane': areaLanes.get(id)?.lane ?? 0,
          '--kona-area-color': area?.color,
        } as CSSProperties;

        if (!area) {
          return (
            <div
              key={id}
              className="kona-scheduler__area"
              data-kona-create-preview="area"
              aria-hidden="true"
              style={style}
            />
          );
        }

        return (
          <AreaBlock
            key={id}
            area={area}
            day={day}
            nextDay={nextDay}
            timeHours={timeHours}
            edges={timedResizeEdges(area, dayStart, dayEnd, timeHours)}
            formatEventTime={formatEventTime}
            preview={id === 'preview'}
            hidden={id === sourceId}
            onAreaPreview={onAreaPreview}
            onAreaSelect={onAreaSelect}
            onAreaChange={onAreaChange}
            renderArea={renderArea}
            renderAreaContextMenu={renderAreaContextMenu}
            description={`${area.title}, ${areaFormat.formatRange(area.startDateTime, area.endDateTime)}`}
            style={style}
            tabbable={tabbable}
          />
        );
      })}
      <div className="kona-scheduler__timed-events">
        {creationMode === 'event' && timedDraft && draftSpan && (
          <div
            className="kona-scheduler__timed-create-preview"
            data-kona-create-preview=""
            aria-hidden="true"
            style={timeSpanPosition(draftSpan, timeHours)}
          >
            {formatEventTime(timedDraft)}
          </div>
        )}
        {spans.map(({ event }) => {
          const { lane, lanes: count } = lanes.get(event.id) ?? { lane: 0, lanes: 1 };
          const style = {
            '--kona-event-start': `${(lane * 100) / count}%`,
            '--kona-event-width': `${100 / count}%`,
          } as CSSProperties;
          return (
            <EventBlock
              {...cardProps}
              key={move.keyFor(event)}
              event={event}
              day={day}
              surface="time"
              allDayIndex={allDayIndex}
              timeHours={timeHours}
              style={style}
              nextDay={nextDay}
              tabbable={tabbable}
            />
          );
        })}
      </div>
    </div>
  );
}
