import { addDays, addMonths, firstDayOfWeek, formatDate, startOfMonth, todayDate, weekdayNames } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { KonaCalendarEvent, KonaCalendarViewProps } from '../KonaCalendar.js';
import { EventTitle } from './EventTitle.js';
import { ResponseIcon } from './ResponseIcon.js';
import { createDatePeriods } from './datePeriods.js';
import { useCurrentMinute } from './useCurrentMinute.js';
import { EventBlock, eventAppearance } from './EventBlock.js';
import type { AllDayEventDates, AllDayResizePreview } from './eventDates.js';
import { monthEventRows, monthWeekEvents } from './monthWeekEvents.js';
import { createClockFormat, createDurationFormat, createEventTimeFormat } from './timeDisplay.js';
import { useDateVirtualizer, useVisibleRange } from './useDateVirtualizer.js';
import { useEventMovePreview } from './useEventMovePreview.js';
import { useRangeCreation } from './useRangeCreation.js';

const headerHeight = 32;
const weekHeight = 96;
const weekdays = [0, 1, 2, 3, 4, 5, 6];

export function MonthView({
  date,
  locale,
  weekStartsOn,
  events,
  creationMode = 'event',
  eventDraft,
  timeFormat,
  onDateChange,
  onVisibleRangeChange,
  onEventCreate,
  onEventChange,
  onEventsChange,
  onEventSelect,
  renderEventContextMenu,
  selectedEventIds,
  onSelectedEventIdsChange,
}: KonaCalendarViewProps) {
  const formatEventTime = useMemo(() => createEventTimeFormat(createClockFormat(locale, timeFormat), createDurationFormat(locale)), [locale, timeFormat]);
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
  const { selection, onPointerDown } = useRangeCreation({ creationMode, onEventCreate });
  const selectedDates = selection?.dates ?? eventDraft;
  const draft = creationMode === 'event' && selectedDates && 'startDate' in selectedDates ? selectedDates : undefined;
  const [focusedDate, setFocusedDate] = useState<ISODate>();
  const move = useEventMovePreview();
  const { preview: movePreview } = move;
  const selectedEvents = useMemo(() => events.filter((event) => selectedEventIds?.has(event.id)), [events, selectedEventIds]);
  const [resizePreview, setResizePreview] = useState<AllDayResizePreview>();
  const original = useMemo(() => splitEvents(events), [events]);
  const projected = useMemo(() => movePreview
    ? splitEvents(events.map((event) => movePreview.get(event.id) ?? event)) : undefined,
  [events, movePreview]);
  const pendingFocus = useRef<ISODate | undefined>(undefined);
  const now = useCurrentMinute();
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

  function previewResize(event: KonaCalendarEvent, dates?: AllDayEventDates) {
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
    <div
      className="kona-scheduler__month"
      ref={scroller}
      onPointerDown={onPointerDown}
      data-kona-create-enabled={onPointerDown ? '' : undefined}
      role="region"
      aria-label="Calendar weeks"
      tabIndex={0}
    >
      <div
        className="kona-scheduler__month-grid"
        style={{ '--kona-month-event-rows': monthEventRows, '--kona-month-week-height': `${weekHeight}px` } as CSSProperties}
        role="grid"
        aria-label="Calendar months"
        aria-rowcount={periods.lastIndex - periods.firstIndex + 2}
        aria-colcount={7}
      >
        <div className="kona-scheduler__month-weekdays" role="row" aria-rowindex={1} style={{ height: headerHeight }}>
          {weekdays.map((column) => {
            const weekday = (column + firstWeekday) % 7;
            return <div key={column} role="columnheader" aria-label={fullNames[weekday]}>{names[weekday]}</div>;
          })}
        </div>
        <div className="kona-scheduler__month-weeks" role="rowgroup" style={{ height: size }}>
          {items.map((item) => {
            const index = Number(item.key);
            const days = weekdays.map((column) => periods.hasDay(index, column) ? periods.dayAt(index, column) : undefined);
            const cells = monthWeekEvents(days, original.allDay, original.timed, resizePreview);
            const previewCells = projected && monthWeekEvents(days, projected.allDay, projected.timed);
            return (
              <div
                className="kona-scheduler__month-week"
                key={item.key}
                role="row"
                aria-rowindex={index - periods.firstIndex + 2}
                style={{ top: item.start, height: item.size }}
                data-kona-period={item.key}
              >
                {days.map((day, column) => {
                  if (!day) {
                    return <div className="kona-scheduler__month-day" key={column} role="gridcell" aria-disabled />;
                  }
                  const monthStart = day.endsWith('-01');
                  const dayLabel = formatDate(day, locale);
                  const tabbable = day >= visibleStart && day <= visibleEnd;
                  const originalCell = cells[column];
                  const cell = previewCells?.[column] ?? originalCell;
                  // Preserve the pressed button in its original cell or open overflow list.
                  const allDayBlocks = movePreview ? cell.allDayBlocks.concat(
                    originalCell.allDayBlocks.filter(({ span }) => movePreview.has(span.id)),
                  ) : cell.allDayBlocks;
                  const timedBlocks = movePreview ? cell.timedBlocks.concat(
                    originalCell.timedBlocks.filter(({ event }) => movePreview.has(event.id)),
                  ) : cell.timedBlocks;
                  const overflowEvents = movePreview ? cell.events.concat(
                    originalCell.events.filter((event) => movePreview.has(event.id)),
                  ) : cell.events;
                  const hiddenCount = cell.hiddenCount;
                  return (
                    <div
                      className="kona-scheduler__month-day"
                      key={column}
                      role="gridcell"
                      aria-label={dayLabel}
                      aria-selected={day === date}
                      data-today={day === today ? '' : undefined}
                      data-selected={day === date ? '' : undefined}
                      data-kona-drop-day={day}
                      data-kona-drop-surface="month"
                      data-kona-create-preview={draft && day >= draft.startDate && day < draft.endDate ? '' : undefined}
                    >
                      <div className="kona-scheduler__month-day-header">
                        <Button
                          className="kona-scheduler__month-date"
                          aria-label={dayLabel}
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
                      <div className="kona-scheduler__date-events">
                        {allDayBlocks.map(({ span: { event, id }, end, row, source, preview }) => {
                          const style = {
                            '--kona-month-event-days': end - column,
                            '--kona-month-event-row': row,
                          } as CSSProperties;
                          return preview ? (
                            <div
                              className="kona-scheduler__event"
                              key={`preview:${id}`}
                              style={{ ...style, ...eventAppearance(event, resizePreview?.dates ?? event, now) } as CSSProperties}
                              data-kona-month-span=""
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
                              day={day}
                              surface="month"
                              locale={locale}
                              formatEventTime={formatEventTime}
                              style={style}
                              allDayResizeStart={event.startDate === day ? day : undefined}
                              allDayResizeEnd={days[end - 1] === addDays(event.endDate, -1) ? days[end - 1] : undefined}
                              allDayResizeSource={source}
                              onAllDayResizePreview={previewResize}
                              onEventChange={onEventChange}
                              onEventsChange={onEventsChange}
                              selectedEvents={selectedEvents}
                              renderEventContextMenu={renderEventContextMenu}
                              onEventSelect={onEventSelect}
                              selectedEventIds={selectedEventIds}
                              onSelectedEventIdsChange={onSelectedEventIdsChange}
                              move={move}
                              tabbable={tabbable}
                            />
                          );
                        })}
                        {timedBlocks.map(({ event, row }) => (
                          <EventBlock
                            now={now}
                            key={move.keyFor(event)}
                            event={event}
                            day={day}
                            surface="month"
                            locale={locale}
                            formatEventTime={formatEventTime}
                            style={{ '--kona-month-event-row': row } as CSSProperties}
                            onEventChange={onEventChange}
                            onEventsChange={onEventsChange}
                            selectedEvents={selectedEvents}
                            renderEventContextMenu={renderEventContextMenu}
                            onEventSelect={onEventSelect}
                            selectedEventIds={selectedEventIds}
                            onSelectedEventIdsChange={onSelectedEventIdsChange}
                            move={move}
                            tabbable={tabbable}
                          />
                        ))}
                      </div>
                      {(hiddenCount > 0 || (movePreview && originalCell.hiddenCount > 0)) && (
                        <Popover modal="trap-focus" onOpenChange={(open, details) => {
                          if (open) reveal(index);
                          // Keep the list under the scope picker until the user finishes choosing.
                          const target = details.event?.target;
                          if (!open && target instanceof Element && target.closest('.kona-scheduler__recurrence-picker')) details.cancel();
                        }}>
                          <PopoverTrigger hidden={!hiddenCount} className="kona-scheduler__month-more" tabIndex={tabbable ? undefined : -1}>
                            Show {dateNumber.format(hiddenCount)} more
                          </PopoverTrigger>
                          <PopoverContent inline className="kona-scheduler__month-overflow">
                            <PopoverTitle className="kona-scheduler__month-overflow-date" aria-label={`Events for ${dayLabel}`}>
                              {formatDate(day, locale, { month: 'short', day: 'numeric' })}
                            </PopoverTitle>
                            {overflowEvents.map((event) => (
                              <EventBlock
                                now={now}
                                key={move.keyFor(event)}
                                event={event}
                                day={day}
                                surface="month"
                                locale={locale}
                                formatEventTime={formatEventTime}
                                onEventChange={onEventChange}
                                onEventsChange={onEventsChange}
                                selectedEvents={selectedEvents}
                                move={move}
                                renderEventContextMenu={renderEventContextMenu}
                                onEventSelect={onEventSelect}
                                selectedEventIds={selectedEventIds}
                                onSelectedEventIdsChange={onSelectedEventIdsChange}
                              />
                            ))}
                          </PopoverContent>
                        </Popover>
                      )}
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

function splitEvents(events: readonly KonaCalendarEvent[]) {
  return {
    allDay: events.filter((event) => 'startDate' in event),
    timed: events.filter((event) => 'startDateTime' in event),
  };
}
