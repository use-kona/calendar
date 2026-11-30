import {
  Calendar as CalendarRoot,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from '@ui-sdk/react/calendar';

export interface CalendarProps {
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  locale?: string;
  weekStartsOn?: number;
}

export function Calendar({ value, defaultValue, onChange, locale, weekStartsOn }: CalendarProps) {
  return (
    <CalendarRoot
      className="kona-calendar"
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onChange?.(typeof next === 'string' ? next : null)}
      locale={locale}
      weekStartsOn={weekStartsOn}
      fixedWeeks
    >
      <div className="kona-calendar__navigation">
        <CalendarPrevious>‹</CalendarPrevious>
        <CalendarHeading />
        <CalendarNext>›</CalendarNext>
      </div>
      <CalendarGrid>
        <CalendarWeekdays>
          {(index) => <CalendarWeekday index={index} />}
        </CalendarWeekdays>
        <CalendarWeeks>
          {(cell) => <CalendarDay value={cell.date} />}
        </CalendarWeeks>
      </CalendarGrid>
    </CalendarRoot>
  );
}
