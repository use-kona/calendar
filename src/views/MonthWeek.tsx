import type { VirtualItem } from '@ui-sdk/core';
import { addDays, formatDate, weekday, type ISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { createDatePeriods } from './datePeriods.js';
import { EventBlock } from './EventBlock.js';
import type { AllDayEventDates } from './eventDates.js';
import { EventResizePreview } from './EventResizePreview.js';
import { monthWeekEvents, withMoveSources, type splitEvents } from './monthWeekEvents.js';
import type { EventCards } from './useEventCards.js';
import { useCalendarText } from '../translations.js';

interface MonthWeekProps {
  item: VirtualItem;
  periods: ReturnType<typeof createDatePeriods>;
  today: ISODate;
  dateNumber: Intl.NumberFormat;
  schedule: {
    original: ReturnType<typeof splitEvents>;
    projected?: ReturnType<typeof splitEvents>;
    cards: EventCards;
    externalPreviewId?: string;
    draft?: AllDayEventDates;
  };
  navigation: {
    date: ISODate;
    visibleStart: ISODate;
    visibleEnd: ISODate;
    focusableDate: ISODate;
    onFocusDate: (day: ISODate) => void;
    navigateDate: (event: KeyboardEvent<HTMLElement>, day: ISODate, column: number) => void;
    selectDate: (day: ISODate) => void;
    reveal: (index: number) => void;
  };
}

export function MonthWeek({ item, periods, schedule, navigation, today, dateNumber }: MonthWeekProps) {
  const text = useCalendarText();
  const { original, projected, cards, externalPreviewId, draft } = schedule;
  const { date, visibleStart, visibleEnd, focusableDate, onFocusDate, navigateDate, selectDate, reveal } =
    navigation;
  const { cardProps, resizePreview, previewResize } = cards;
  const { now, locale, move, renderEvent } = cardProps;

  const index = Number(item.key);
  const days = Array.from({ length: 7 }, (_, column) =>
    periods.hasDay(index, column) ? periods.dayAt(index, column) : undefined,
  );
  const cells = monthWeekEvents(days, original.allDay, original.timed, resizePreview, externalPreviewId);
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

        const {
          allDayBlocks,
          timedBlocks,
          events: overflowEvents,
          hiddenCount,
        } = withMoveSources(originalCell, previewCells?.[column], move.preview);
        const eventProps = { ...cardProps, day, surface: 'month' as const };
        return (
          <div
            className="kona-scheduler__month-day"
            key={column}
            role="gridcell"
            aria-label={dayLabel}
            aria-selected={day === date}
            data-weekend={weekday(day) % 6 === 0 ? '' : undefined}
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
                onFocus={() => onFocusDate(day)}
                onKeyDown={(event) => navigateDate(event, day, column)}
                onClick={() => selectDate(day)}
              >
                {monthStart
                  ? formatDate(day, locale, { month: 'short', day: 'numeric' })
                  : dateNumber.format(Number(day.slice(-2)))}
              </Button>
            </div>
            <div className="kona-scheduler__date-events">
              {allDayBlocks.map(({ span: { event, id }, end, row, source, preview }) => {
                const style = {
                  '--kona-month-event-days': end - column,
                  '--kona-month-event-row': row,
                } as CSSProperties;
                return preview ? (
                  <EventResizePreview
                    key={`preview:${id}`}
                    event={event}
                    dates={resizePreview?.dates ?? event}
                    now={now}
                    style={style}
                    month
                    renderEvent={renderEvent}
                  />
                ) : (
                  <EventBlock
                    key={move.keyFor(event)}
                    {...eventProps}
                    event={event}
                    style={style}
                    allDayResizeStart={event.startDate === day ? day : undefined}
                    allDayResizeEnd={days[end - 1] === addDays(event.endDate, -1) ? days[end - 1] : undefined}
                    allDayResizeSource={source}
                    onAllDayResizePreview={previewResize}
                    tabbable={tabbable}
                  />
                );
              })}
              {timedBlocks.map(({ event, row }) => (
                <EventBlock
                  key={move.keyFor(event)}
                  {...eventProps}
                  event={event}
                  style={{ '--kona-month-event-row': row } as CSSProperties}
                  tabbable={tabbable}
                />
              ))}
            </div>
            {(hiddenCount > 0 || (move.preview && originalCell.hiddenCount > 0)) && (
              <Popover
                modal="trap-focus"
                onOpenChange={(open, details) => {
                  if (open) reveal(index);
                  // Keep the list under the scope picker until the user finishes choosing.
                  const target = details.event?.target;
                  if (
                    !open &&
                    target instanceof Element &&
                    target.closest('.kona-scheduler__recurrence-picker')
                  )
                    details.cancel();
                }}
              >
                <PopoverTrigger
                  hidden={!hiddenCount}
                  className="kona-scheduler__month-more"
                  tabIndex={tabbable ? undefined : -1}
                >
                  {text.showMore(hiddenCount, dateNumber.format(hiddenCount))}
                </PopoverTrigger>
                <PopoverContent inline className="kona-scheduler__month-overflow">
                  <PopoverTitle
                    className="kona-scheduler__month-overflow-date"
                    aria-label={text.eventsFor(dayLabel)}
                  >
                    {formatDate(day, locale, { month: 'short', day: 'numeric' })}
                  </PopoverTitle>
                  {overflowEvents.map((event) => (
                    <EventBlock key={move.keyFor(event)} {...eventProps} event={event} />
                  ))}
                </PopoverContent>
              </Popover>
            )}
          </div>
        );
      })}
    </div>
  );
}
