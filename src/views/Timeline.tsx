import {
  addDays,
  daysBetween,
  firstDayOfWeek,
  formatDate,
  formatDateRange,
  todayDate,
  weekday,
} from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { useMemo, useState, type CSSProperties } from 'react';
import type { KonaCalendarTimelineZoom } from '../CalendarViews.js';
import type { KonaCalendarViewProps, KonaCalendarVisibleRange } from '../KonaCalendar.js';
import { DateSnapTrack } from './DateSnapTrack.js';
import { timelineEvents, timelinePeriods, shortDateRange } from './timelinePeriods.js';
import { TimelineRow, projectTimelineRow } from './TimelineRow.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventCards } from './useEventCards.js';
import { useRangeCreation } from './useRangeCreation.js';
import { useTimelineLabels } from './useTimelineLabels.js';
import { useCalendarText } from '../translations.js';

type TimelineProps = KonaCalendarViewProps & { zoom: KonaCalendarTimelineZoom };

function columnLabel(zoom: KonaCalendarTimelineZoom, start: string, end: string, locale?: string) {
  switch (zoom) {
    case 'days':
      return (
        formatDate(start, locale, { weekday: 'short' }) + ' ' + formatDate(start, locale, { day: 'numeric' })
      );
    case 'weeks':
      return shortDateRange(start, end, locale);
    case 'months':
      return formatDate(start, locale, { month: 'long' });
    case 'quarters':
      return formatDate(start, locale, { month: 'short', day: 'numeric' });
  }
}

const gutter = 168;
const maxVisibleColumns = 24;
const weeksPerQuarter = 13;
const fullGroupLabelWidth = 140;

export function Timeline(props: TimelineProps) {
  const { date, zoom, onVisibleRangeChange } = props;
  const [navigation, setNavigation] = useState({ date, zoom, anchor: date });
  const [range, setRange] = useState<KonaCalendarVisibleRange>();

  // Rebuild the column window at the scrolled date when the selection is off screen.
  if (date !== navigation.date || zoom !== navigation.zoom) {
    const offscreen = range && (date < range.start || date > range.end);
    const anchor = date === navigation.date && offscreen ? range.start : date;
    setNavigation({ date, zoom, anchor });
  }

  return (
    <TimelineGrid
      key={zoom}
      {...props}
      anchorDate={navigation.anchor}
      onVisibleRangeChange={(next) => {
        setRange(next);
        onVisibleRangeChange?.(next);
      }}
    />
  );
}

function TimelineGrid(props: TimelineProps & { anchorDate: string }) {
  const { date, zoom, weekStartsOn, locale, events, eventDraft, onDateChange, onVisibleRangeChange } = props;
  const text = useCalendarText();
  const firstWeekday = weekStartsOn ?? firstDayOfWeek(locale);
  const periods = useMemo(() => timelinePeriods(zoom, firstWeekday), [zoom, firstWeekday]);
  const anchor = periods.indexOf(props.anchorDate);
  const viewport = useDateVirtualizer({
    anchor,
    date,
    firstIndex: periods.firstIndex,
    lastIndex: periods.lastIndex,
    minSize: periods.width,
    visibleCount: zoom === 'quarters' ? weeksPerQuarter : maxVisibleColumns,
    horizontal: true,
    inset: gutter,
  });
  const { items, visible, size, scroller, preservePosition } = viewport;
  const visibleStart = periods.range(visible?.first ?? anchor).start;
  const visibleEnd = periods.range(visible?.last ?? anchor).end;
  useVisibleRange(visibleStart, visibleEnd, !!visible, onVisibleRangeChange);

  const cards = useEventCards(props);
  const {
    resizePreview,
    cardProps: { move },
  } = cards;
  const allDay = useMemo(() => timelineEvents(events), [events]);
  const rows = useMemo(
    () => allDay.map((event) => projectTimelineRow(event, move.preview, resizePreview)),
    [allDay, move.preview, resizePreview],
  );
  const labels = useTimelineLabels(rows, periods, viewport, gutter);
  const { selection, onPointerDown } = useRangeCreation(props);
  const draft = selection?.dates ?? eventDraft;
  const today = todayDate();
  const columns = items.map((item) => {
    const index = Number(item.key);
    const { start, end } = periods.range(index);
    return {
      index,
      start,
      end,
      style: { left: gutter + item.start, width: item.size },
      current: start <= today && today <= end,
      inView: !!visible && visible.first <= index && index <= visible.last,
    };
  });

  const groups = new Map<string, { left: number; width: number; visibleWidth: number }>();
  for (const { start, style, inView } of columns) {
    const key = periods.groupStart(start);
    const group = groups.get(key) ?? { left: style.left, width: 0, visibleWidth: 0 };
    group.width = style.left + style.width - group.left;
    if (inView) group.visibleWidth += style.width;
    groups.set(key, group);
  }

  return (
    <div
      className="kona-scheduler__days kona-scheduler__timeline"
      data-zoom={zoom}
      style={{ '--kona-time-gutter': `${gutter}px` } as CSSProperties}
      ref={scroller}
      onPointerDown={onPointerDown}
      data-kona-create-enabled={onPointerDown ? '' : undefined}
      role="region"
      aria-label={text.timeline}
      tabIndex={0}
    >
      <div className="kona-scheduler__timeline-grid" style={{ width: size + gutter }}>
        <DateSnapTrack />
        <div className="kona-scheduler__timeline-header">
          <div className="kona-scheduler__timeline-corner">{text.allDay}</div>
          {Array.from(groups, ([start, { visibleWidth, ...style }]) => (
            <div key={start} className="kona-scheduler__timeline-group" style={style}>
              <span>{periods.groupLabel(start, locale, visibleWidth < fullGroupLabelWidth, text)}</span>
            </div>
          ))}
          {columns.map(({ index, start, end, style, current, inView }) => (
            <Button
              key={index}
              className="kona-scheduler__timeline-heading"
              style={style}
              data-kona-period={index}
              aria-label={formatDateRange(start, end, locale)}
              aria-current={current ? 'date' : undefined}
              tabIndex={inView ? 0 : -1}
              onClick={() => {
                preservePosition(start);
                onDateChange(start);
              }}
            >
              {columnLabel(zoom, start, end, locale)}
            </Button>
          ))}
        </div>
        {columns.map(({ index, start, end, style }) => (
          <div key={index} className="kona-scheduler__timeline-column" style={style} aria-hidden="true">
            {Array.from({ length: daysBetween(start, end) + 1 }, (_, offset) => {
              const day = addDays(start, offset);
              const selected = draft && 'startDate' in draft && day >= draft.startDate && day < draft.endDate;
              return (
                <div
                  key={day}
                  data-kona-drop-day={day}
                  data-kona-drop-surface="all-day"
                  data-kona-create-preview={selected ? '' : undefined}
                  data-weekend={
                    (zoom === 'days' || zoom === 'weeks') && weekday(day) % 6 === 0 ? '' : undefined
                  }
                  data-today={day === today ? '' : undefined}
                />
              );
            })}
          </div>
        ))}
        {rows.map((row, index) => (
          <TimelineRow
            key={row.event.id}
            row={row}
            cards={cards}
            periods={periods}
            viewport={viewport}
            label={labels[index]}
          />
        ))}
      </div>
    </div>
  );
}
