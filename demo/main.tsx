import { addDays, addMonths, formatDate, formatDateRange, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { WeekCalendar, WeekCalendarView } from '../src/bundle.js';
import type { WeekCalendarArea, WeekCalendarEvent, WeekCalendarEventDates, WeekCalendarVisibleRange } from '../src/bundle.js';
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

function createDemoAreas(date: string): WeekCalendarArea[] {
  const monday = startOfWeek(date, weekStartsOn);
  const tuesday = addDays(monday, 1);

  return [
    { id: 'work-projects', title: 'Work projects', startDateTime: dateAtMinute(monday, 510), endDateTime: dateAtMinute(monday, 720) },
    { id: 'design', title: 'Design', startDateTime: dateAtMinute(monday, 570), endDateTime: dateAtMinute(monday, 630), color: '#a66ad3' },
    { id: 'review-time', title: 'Review time', startDateTime: dateAtMinute(tuesday, 600), endDateTime: dateAtMinute(tuesday, 720), color: '#2e9a82' },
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

function positionEventDialog(dialog: HTMLDialogElement) {
  const previews = dialog.parentElement?.querySelectorAll('[data-kona-create-preview]') ?? [];
  const ranges = Array.from(previews, (preview) => preview.getBoundingClientRect());
  const { left, top, width, height } = dialog.getBoundingClientRect();
  const { clientWidth, clientHeight } = dialog.ownerDocument.documentElement;
  const inset = 16;
  const columns = [
    { x: left, left: 'auto', right: 'auto' },
    { x: inset, left: `${inset}px`, right: 'auto' },
    { x: clientWidth - width - inset, left: 'auto', right: `${inset}px` },
  ];
  const rows = [
    { y: top, top: 'auto', bottom: 'auto' },
    { y: inset, top: `${inset}px`, bottom: 'auto' },
    { y: clientHeight - height - inset, top: 'auto', bottom: `${inset}px` },
  ];
  let leastOverlap = Infinity;
  for (const row of rows) {
    for (const column of columns) {
      const overlap = ranges.reduce((area, range) => {
        const overlapWidth = Math.min(column.x + width, range.right) - Math.max(column.x, range.left);
        const overlapHeight = Math.min(row.y + height, range.bottom) - Math.max(row.y, range.top);
        return area + Math.max(0, overlapWidth) * Math.max(0, overlapHeight);
      }, 0);
      if (overlap >= leastOverlap) continue;
      leastOverlap = overlap;
      dialog.style.margin = `${row.top} ${column.right} ${row.bottom} ${column.left}`;
      if (overlap === 0) return;
    }
  }
}

function App() {
  const [date, setDate] = useState(() => todayDate());
  const [view, setView] = useState<WeekCalendarView>(WeekCalendarView.Week);
  const [events, setEvents] = useState(() => createDemoEvents(date));
  const [eventDraft, setEventDraft] = useState<WeekCalendarEventDates>();
  const eventDialog = useRef<HTMLDialogElement>(null);
  const [areas, setAreas] = useState(() => createDemoAreas(date));
  const [addingArea, setAddingArea] = useState(false);
  const [areaError, setAreaError] = useState('');
  const addAreaButton = useRef<HTMLButtonElement>(null);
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
  const draftRange = eventDraft && ('startDate' in eventDraft
    ? formatDateRange(eventDraft.startDate, addDays(eventDraft.endDate, -1), locale)
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
      .formatRange(eventDraft.startDateTime, eventDraft.endDateTime));

  useLayoutEffect(() => {
    const dialog = eventDialog.current;
    if (!eventDraft || !dialog) return;
    dialog.style.margin = '';
    dialog.showModal();
    positionEventDialog(dialog);
  }, [eventDraft]);

  function jumpToDate(next: string) {
    if (next === date) setCalendarKey((key) => key + 1);
    else setDate(next);
  }

  function navigate(direction: -1 | 1) {
    jumpToDate(view === WeekCalendarView.Month
      ? addMonths(visibleDate, direction)
      : addDays(visibleDate, direction * daysToNavigate[view]));
  }

  function closeAreaForm() {
    setAddingArea(false);
    setAreaError('');
    addAreaButton.current?.focus();
  }

  function addArea(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    const fields = new FormData(submission.currentTarget);
    const title = String(fields.get('title')).trim();
    const startDateTime = new Date(String(fields.get('start')));
    const endDateTime = new Date(String(fields.get('end')));
    if (!title || !(startDateTime < endDateTime)) {
      setAreaError(title ? 'Choose an end after the start.' : 'Enter an area name.');
      return;
    }

    const area = { id: crypto.randomUUID(), title, startDateTime, endDateTime };
    setAreas((current) => [...current, area]);
    setStatus(`Added ${title}`);
    closeAreaForm();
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

  function addEvent(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    const input = submission.currentTarget.elements.namedItem('title') as HTMLInputElement;
    const title = input.value.trim();
    if (!title || !eventDraft) return;

    const event = { id: crypto.randomUUID(), title, ...eventDraft };
    setEvents((current) => [...current, event]);
    setStatus(`Added ${title}`);
    closeEventDialog();
  }

  function closeEventDialog() {
    eventDialog.current?.close();
    setEventDraft(undefined);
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
        {view !== WeekCalendarView.Month && (
          <Button
            ref={addAreaButton}
            aria-expanded={addingArea}
            onClick={() => addingArea ? closeAreaForm() : setAddingArea(true)}
          >
            Add area
          </Button>
        )}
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
      {addingArea && view !== WeekCalendarView.Month && (
        <form className="demo-area-form" onSubmit={addArea} onInput={() => setAreaError('')}>
          <label>
            Area name
            <input name="title" autoFocus required />
          </label>
          <label>
            Start
            <input name="start" type="datetime-local" defaultValue={`${visibleDate}T09:00`} required />
          </label>
          <label>
            End
            <input name="end" type="datetime-local" defaultValue={`${visibleDate}T10:00`} required />
          </label>
          <Button type="submit">Save area</Button>
          <Button type="button" onClick={closeAreaForm}>Cancel</Button>
          {areaError && <span role="alert">{areaError}</span>}
        </form>
      )}
      <WeekCalendar
        key={calendarKey}
        view={view}
        date={date}
        locale={locale}
        weekStartsOn={weekStartsOn}
        events={events}
        eventDraft={eventDraft}
        areas={areas}
        onDateChange={setDate}
        onVisibleRangeChange={updateVisibleRange}
        onEventCreate={setEventDraft}
        onEventChange={changeEvent}
        onEventSelect={(event) => setStatus(event.title)}
      />
      <output>{status}</output>
      <dialog
        className="demo-event-dialog"
        ref={eventDialog}
        aria-labelledby="demo-event-title"
        aria-describedby="demo-event-range"
        onCancel={(event) => {
          event.preventDefault();
          closeEventDialog();
        }}
      >
        {eventDraft && (
          <form onSubmit={addEvent}>
            <h2 id="demo-event-title">New event</h2>
            <p id="demo-event-range">{draftRange}</p>
            <label>
              Event title
              <input name="title" required pattern=".*\S.*" />
            </label>
            <div className="demo-event-actions">
              <Button type="button" onClick={closeEventDialog}>Cancel</Button>
              <Button type="submit">Save event</Button>
            </div>
          </form>
        )}
      </dialog>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
