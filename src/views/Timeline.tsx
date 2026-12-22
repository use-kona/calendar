import {
  addDays,
  dateParts,
  daysBetween,
  firstDayOfWeek,
  formatDate,
  formatDateRange,
  todayDate,
  weekday,
} from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { type CSSProperties, type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { KonaCalendarTimelineViewOptions, KonaCalendarTimelineZoom } from '../CalendarViews.js';
import type { KonaCalendarViewProps, KonaCalendarVisibleRange } from '../KonaCalendar.js';
import { useCalendarText } from '../translations.js';
import { DateSnapTrack } from './DateSnapTrack.js';
import { TimelineGroupHeader, useTimelineGroups } from './TimelineGroups.js';
import { shortDateRange, timelinePeriods } from './timelinePeriods.js';
import { projectTimelineRow, TimelineRow } from './TimelineRow.js';
import { TimelineZoom } from './TimelineZoom.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventCards } from './useEventCards.js';
import { useRangeCreation } from './useRangeCreation.js';
import { useTimelineLabels } from './useTimelineLabels.js';

type TimelineProps = KonaCalendarViewProps &
  Pick<
    KonaCalendarTimelineViewOptions,
    'zoom' | 'onZoomChange' | 'getRowMarker' | 'getRowLabel' | 'getRowGroup' | 'renderGroupHeader'
  >;

function columnLabel(
  zoom: KonaCalendarTimelineZoom,
  { start, end }: KonaCalendarVisibleRange,
  text: ReturnType<typeof useCalendarText>,
  locale?: string,
) {
  switch (zoom) {
    case 'days': {
      const weekdayLabel = formatDate(start, locale, { weekday: 'short' });
      return `${weekdayLabel} ${formatDate(start, locale, { day: 'numeric' })}`;
    }
    case 'weeks':
      return shortDateRange(start, end, locale);
    case 'months':
      return formatDate(start, locale, { month: 'long' });
    case 'quarters':
      return text.quarterColumn(Math.ceil(dateParts(start)!.month / 3));
  }
}

const gutter = 168;
const maxVisibleColumns = 24;
const fullGroupLabelWidth = 140;

export function Timeline(props: TimelineProps) {
  const { date, onZoomChange, onVisibleRangeChange } = props;
  const [localZoom, setLocalZoom] = useState<KonaCalendarTimelineZoom>('days');
  const [previewZoom, setPreviewZoom] = useState<KonaCalendarTimelineZoom>();
  const zoom = previewZoom ?? props.zoom ?? localZoom;
  const scrollTop = useRef(0);
  const [navigation, setNavigation] = useState({ date, zoom, anchor: date });
  const [range, setRange] = useState<KonaCalendarVisibleRange>();
  const rowGroups = useTimelineGroups(props.events, props.getRowGroup);

  function changeZoom(next: KonaCalendarTimelineZoom) {
    setPreviewZoom(undefined);
    if (next === (props.zoom ?? localZoom)) return;
    if (props.zoom === undefined) setLocalZoom(next);
    onZoomChange?.(next);
  }

  if (date !== navigation.date) {
    setNavigation({ date, zoom, anchor: date });
  } else if (zoom !== navigation.zoom) {
    // Keep the exact day across zoom steps, even when its column starts earlier.
    const { anchor } = navigation;
    const offscreen = range && (anchor < range.start || anchor > range.end);
    setNavigation({ date, zoom, anchor: offscreen ? range.start : anchor });
  }

  return (
    <>
      <TimelineGrid
        key={zoom}
        {...props}
        zoom={zoom}
        scrollTop={scrollTop}
        rowGroups={rowGroups}
        anchorDate={navigation.anchor}
        onVisibleRangeChange={(next) => {
          setRange(next);
          onVisibleRangeChange?.(next);
        }}
      />
      {(props.zoom === undefined || onZoomChange) && (
        <TimelineZoom zoom={zoom} onPreview={setPreviewZoom} onChange={changeZoom} />
      )}
    </>
  );
}

interface TimelineGridProps extends TimelineProps {
  zoom: KonaCalendarTimelineZoom;
  scrollTop: RefObject<number>;
  anchorDate: string;
  rowGroups: ReturnType<typeof useTimelineGroups>;
}

function TimelineGrid(props: TimelineGridProps) {
  const { date, zoom, weekStartsOn, locale, eventDraft, onDateChange, onVisibleRangeChange } = props;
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
    visibleCount: maxVisibleColumns,
    horizontal: true,
    inset: gutter,
  });
  const { items, visible, size, scroller, preservePosition } = viewport;
  const { scrollTop } = props;
  // Changing the time scale replaces the date grid, but the same rows should stay in view.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTop = scrollTop.current;
    return () => {
      scrollTop.current = element.scrollTop;
    };
  }, [scroller, scrollTop]);

  const visibleStart = periods.range(visible?.first ?? anchor).start;
  const visibleEnd = periods.range(visible?.last ?? anchor).end;
  useVisibleRange(visibleStart, visibleEnd, !!visible, onVisibleRangeChange);

  const { visibleEvents, items: rowItems, toggleGroup } = props.rowGroups;
  const cards = useEventCards(props.getRowGroup ? { ...props, events: visibleEvents } : props);
  const {
    resizePreview,
    cardProps: { move },
  } = cards;
  const rows = useMemo(
    () => visibleEvents.map((event) => projectTimelineRow(event, move.preview, resizePreview)),
    [visibleEvents, move.preview, resizePreview],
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
              {columnLabel(zoom, { start, end }, text, locale)}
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
        {rowItems.map((item) => {
          if ('group' in item) {
            return (
              <TimelineGroupHeader
                key={`group:${item.group.id}`}
                {...item}
                renderGroupHeader={props.renderGroupHeader}
                onToggle={() => toggleGroup(item.group.id)}
              />
            );
          }

          const row = rows[item.rowIndex];
          return (
            <TimelineRow
              key={`event:${row.event.id}`}
              row={row}
              marker={props.getRowMarker?.(row.event)}
              rowLabel={props.getRowLabel?.(row.event)}
              cards={cards}
              periods={periods}
              viewport={viewport}
              label={labels[item.rowIndex]}
            />
          );
        })}
      </div>
    </div>
  );
}
