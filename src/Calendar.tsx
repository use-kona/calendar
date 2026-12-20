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

import { calendarStyle, type KonaCalendarColorScheme } from './colorScheme.js';
import { calendarTranslations, type KonaCalendarTranslations } from './translations.js';

export interface CalendarProps {
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  locale?: string;
  colorScheme?: KonaCalendarColorScheme;
  translations?: Partial<KonaCalendarTranslations>;
  weekStartsOn?: number;
}

export function Calendar({
  value,
  defaultValue,
  onChange,
  locale,
  weekStartsOn,
  colorScheme,
  translations,
}: CalendarProps) {
  const text = calendarTranslations(locale, translations);
  return (
    <CalendarRoot
      className="kona-calendar"
      style={calendarStyle(colorScheme)}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onChange?.(typeof next === 'string' ? next : null)}
      locale={locale}
      weekStartsOn={weekStartsOn}
      fixedWeeks
    >
      <div className="kona-calendar__navigation">
        <CalendarPrevious aria-label={text.previousMonth}>‹</CalendarPrevious>
        <CalendarHeading />
        <CalendarNext aria-label={text.nextMonth}>›</CalendarNext>
      </div>
      <CalendarGrid>
        <CalendarWeekdays>{(index) => <CalendarWeekday index={index} />}</CalendarWeekdays>
        <CalendarWeeks>{(cell) => <CalendarDay value={cell.date} />}</CalendarWeeks>
      </CalendarGrid>
    </CalendarRoot>
  );
}
