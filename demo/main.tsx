import { addDays, addMonths, formatDate, formatDateRange, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WeekCalendar, WeekCalendarView } from '../src/bundle.js';
import type { WeekCalendarEvent, WeekCalendarEventDates, WeekCalendarVisibleRange } from '../src/bundle.js';
import { dateAtMinute } from '../src/views/eventDates.js';
import './demo.css';

const weekStartsOn = 1;
const viewLabels = {
  Day: 'Day',
  Days3: '3 days',
  WorkWeek: 'Work week',
  Week: 'Week',
  Month: 'Month',
} satisfies Record<WeekCalendarView, string>;

const daysToNavigate = { Day: 1, Days3: 3, WorkWeek: 7, Week: 7 };

function createDemoEvents(date: string): WeekCalendarEvent[] {
  const monday = startOfWeek(date, weekStartsOn);
  const tuesday = addDays(monday, 1);
  const wednesday = addDays(monday, 2);
  const friday = addDays(monday, 4);

  return [
    { id: 'kickoff', title: 'Project kickoff', startDateTime: dateAtMinute(monday, 540), endDateTime: dateAtMinute(monday, 600) },
    { id: 'check-in', title: 'Team check-in', startDateTime: dateAtMinute(monday, 570), endDateTime: dateAtMinute(monday, 615) },
    { id: 'review', title: 'Design review', startDateTime: dateAtMinute(tuesday, 630), endDateTime: dateAtMinute(tuesday, 690) },
    { id: 'planning', title: 'Sprint planning', startDateTime: dateAtMinute(wednesday, 720), endDateTime: dateAtMinute(wednesday, 810) },
    { id: 'launch', title: 'Launch window', startDate: tuesday, endDate: addDays(wednesday, 1) },
    { id: 'offsite', title: 'Team offsite', startDate: friday, endDate: addDays(friday, 1) },
  ];
}

function headingFor(view: WeekCalendarView, date: string, locale: string) {
  switch (view) {
    case WeekCalendarView.Month:
      return formatDate(date, locale, { month: 'long', year: 'numeric' });
    case WeekCalendarView.Day:
      return formatDate(date, locale);
    case WeekCalendarView.Days3:
      return formatDateRange(date, addDays(date, 2), locale);
    default: {
      const start = startOfWeek(date, weekStartsOn);
      return formatDateRange(start, addDays(start, view === WeekCalendarView.WorkWeek ? 4 : 6), locale);
    }
  }
}

function App() {
  const [date, setDate] = useState(() => todayDate());
  const [view, setView] = useState<WeekCalendarView>(WeekCalendarView.Week);
  const [events, setEvents] = useState(() => createDemoEvents(date));
  const [status, setStatus] = useState('');
  const [calendarKey, setCalendarKey] = useState(0);
  const [visible, setVisible] = useState<{ view: WeekCalendarView; range: WeekCalendarVisibleRange }>();
  const locale = document.documentElement.lang;
  const currentRange = visible?.view === view ? visible.range : undefined;
  const visibleDate = view === WeekCalendarView.Month && currentRange
    ? addDays(currentRange.start, 6)
    : currentRange?.start ?? date;
  const heading = currentRange && view !== WeekCalendarView.Month
    ? formatDateRange(currentRange.start, currentRange.end, locale)
    : headingFor(view, visibleDate, locale);
  const updateVisibleRange = useCallback((range: WeekCalendarVisibleRange) => {
    setVisible({ view, range });
  }, [view]);

  function jumpToDate(next: string) {
    if (next === date) setCalendarKey((key) => key + 1);
    else setDate(next);
  }

  function navigate(direction: -1 | 1) {
    jumpToDate(view === WeekCalendarView.Month
      ? addMonths(visibleDate, direction)
      : addDays(visibleDate, direction * daysToNavigate[view]));
  }

  function changeEvent(dates: WeekCalendarEventDates, event: WeekCalendarEvent) {
    setEvents((current) => current.map((item) => item.id === event.id
      ? { id: item.id, title: item.title, ...dates }
      : item));

    if ('startDateTime' in dates && 'startDateTime' in event
      && +dates.endDateTime - +dates.startDateTime !== +event.endDateTime - +event.startDateTime) {
      const range = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' })
        .formatRange(dates.startDateTime, dates.endDateTime);
      setStatus(`${event.title} resized to ${range}`);
      return;
    }
    if ('startDate' in dates && 'startDate' in event
      && (dates.startDate === event.startDate || dates.endDate === event.endDate)) {
      setStatus(`${event.title} resized to ${formatDateRange(dates.startDate, addDays(dates.endDate, -1), locale)}`);
      return;
    }
    const destination = 'startDate' in dates
      ? formatDate(dates.startDate, locale)
      : new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short' }).format(dates.startDateTime);
    setStatus(`${event.title} moved to ${destination}`);
  }

  return (
    <main>
      <h1>Calendar</h1>
      <div className="demo-toolbar">
        <div className="demo-navigation">
          <Button aria-label="Previous period" onClick={() => navigate(-1)}>‹</Button>
          <Button onClick={() => jumpToDate(todayDate())}>Today</Button>
          <Button aria-label="Next period" onClick={() => navigate(1)}>›</Button>
          <h2>{heading}</h2>
        </div>
        <SegmentedControl<WeekCalendarView>
          className="demo-view-switcher"
          aria-label="Calendar view"
          value={view}
          onValueChange={(next) => {
            if (next) setView(next);
          }}
        >
          {Object.values(WeekCalendarView).map((option) => (
            <SegmentedControlItem key={option} value={option}>
              {viewLabels[option]}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      <WeekCalendar
        key={calendarKey}
        view={view}
        date={date}
        locale={locale}
        weekStartsOn={weekStartsOn}
        events={events}
        onDateChange={setDate}
        onVisibleRangeChange={updateVisibleRange}
        onEventChange={changeEvent}
        onEventSelect={(event) => setStatus(event.title)}
      />
      <output>{status}</output>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
