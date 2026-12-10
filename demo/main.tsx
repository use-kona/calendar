import { addDays, addMonths, formatDate, formatDateRange, startOfWeek, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { Menu, MenuContent, MenuContextTrigger, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuSeparator } from '@ui-sdk/react/menu';
import { createPopoverController, Popover, PopoverContent } from '@ui-sdk/react/popover';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDragProvider, DailyView, MonthlyView, KonaCalendar, KonaCalendarDaysCount, KonaCalendarView, googleCalendarEventPermissions, useCalendarDraggable } from '../src/bundle.js';
import type { KonaCalendarArea, KonaCalendarAreaDates, KonaCalendarCreationMode, KonaCalendarEvent, KonaCalendarEventChange, KonaCalendarEventDates, KonaCalendarEventMenuActions, KonaCalendarResponseStatus, KonaCalendarTimeFormat, KonaCalendarVisibleHours, KonaCalendarVisibleRange } from '../src/bundle.js';
import { dailyViewDaysCount } from '../src/CalendarViews.js';
import { dateAtMinute, minutesPerDay, withEventDates } from '../src/views/eventDates.js';
import { createClockFormat, createTimeZoneClocks, timeFormatOptions, timeZoneLabel } from '../src/views/timeDisplay.js';
import { scopedChanges, scopeIncludes } from '../src/views/recurringChanges.js';
import { validVisibleHours } from '../src/views/timeGrid.js';
import './demo.css';
import { EventDetails } from './EventDetails.js';

const weekStartsOn = 1;
const compactEventInfo = window.matchMedia('(max-width: 480px)');
const subscribeToCompactEventInfo = (onChange: () => void) => {
  compactEventInfo.addEventListener('change', onChange);
  return () => compactEventInfo.removeEventListener('change', onChange);
};
const isCompactEventInfo = () => compactEventInfo.matches;

const viewLabels = {
  Day: 'Days',
  Month: 'Month',
} satisfies Record<KonaCalendarView, string>;

const daysCountLabels = {
  [KonaCalendarDaysCount.Day]: '1 day',
  [KonaCalendarDaysCount.TwoDays]: '2 days',
  [KonaCalendarDaysCount.ThreeDays]: '3 days',
  [KonaCalendarDaysCount.WorkWeek]: 'Work week',
  [KonaCalendarDaysCount.Week]: '7 days',
} satisfies Record<KonaCalendarDaysCount, string>;

const calendarSettingsKey = 'kona-calendar-demo-hours';
const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const timeZoneColumnLabels: Readonly<Record<string, string>> = { 'Europe/Moscow': 'MSK' };
const timeZoneOptions = ['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [
  'America/Los_Angeles', 'America/New_York', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney', 'Europe/London', 'Europe/Madrid', 'Europe/Moscow',
])].filter((zone) => zone !== localTimeZone).map((zone) => ({
  zone,
  label: zone === 'UTC' ? zone : `${timeZoneLabel(zone)} (${zone.split('/')[0]})`,
})).sort((a, b) => a.label.localeCompare(b.label));

type CalendarSettings = {
  enabled: boolean;
  hours: KonaCalendarVisibleHours;
  timeFormat: KonaCalendarTimeFormat;
  timeZones: string[];
};

const defaultCalendarSettings: CalendarSettings = {
  enabled: true,
  hours: { startMinute: 8 * 60, endMinute: 20 * 60 },
  timeFormat: '24-hour',
  timeZones: [],
};

function readCalendarSettings(): CalendarSettings {
  try {
    const saved: Partial<CalendarSettings> | null = JSON.parse(localStorage.getItem(calendarSettingsKey) ?? 'null');
    if (saved) return {
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : defaultCalendarSettings.enabled,
      hours: saved.hours && validVisibleHours(saved.hours) ? saved.hours : defaultCalendarSettings.hours,
      timeFormat: saved.timeFormat === '12-hour' ? '12-hour' : defaultCalendarSettings.timeFormat,
      timeZones: Array.isArray(saved.timeZones)
        ? createTimeZoneClocks(undefined, undefined, saved.timeZones.filter((zone) => typeof zone === 'string')).map(({ name }) => name)
        : defaultCalendarSettings.timeZones,
    };
  } catch {
    // The demo can run with storage disabled.
  }
  return defaultCalendarSettings;
}

function timeInputValue(minute: number) {
  const hour = String(Math.floor(minute / 60) % 24).padStart(2, '0');
  return `${hour}:${String(minute % 60).padStart(2, '0')}`;
}

function inputMinute(value: FormDataEntryValue | null) {
  const [hour, minute] = String(value).split(':').map(Number);
  return hour * 60 + minute;
}

const eventColors = {
  blue: '#548af4',
  teal: '#159487',
  violet: '#9164cb',
  amber: '#ca8523',
  rose: '#cb5982',
  green: '#569341',
} as const;

// The demo supplies occurrences in the same shape as a calendar provider.
function createOccurrences(recurringEventId: string, title: string, dates: KonaCalendarEventDates, intervalDays: number, count: number, color: string): KonaCalendarEvent[] {
  return Array.from({ length: count }, (_, index) => {
    const event = { id: `${recurringEventId}-${index + 1}`, recurringEventId, title, color };
    const offset = index * intervalDays;
    if ('startDate' in dates) {
      return { ...event, startDate: addDays(dates.startDate, offset), endDate: addDays(dates.endDate, offset) };
    }
    const startDateTime = new Date(dates.startDateTime);
    if (offset) startDateTime.setDate(startDateTime.getDate() + offset);
    const duration = dates.endDateTime.getTime() - dates.startDateTime.getTime();
    return { ...event, startDateTime, endDateTime: new Date(startDateTime.getTime() + duration) };
  });
}

function createDemoEvents(date: string): KonaCalendarEvent[] {
  const monday = startOfWeek(date, weekStartsOn);
  const tuesday = addDays(monday, 1);
  const wednesday = addDays(monday, 2);
  const thursday = addDays(monday, 3);
  const friday = addDays(monday, 4);
  const saturday = addDays(monday, 5);
  const sunday = addDays(monday, 6);
  const { blue, teal, violet, amber, rose, green } = eventColors;

  function timed(id: string, title: string, day: string, start: number, end: number, color: string, responseStatus?: KonaCalendarEvent['responseStatus']): KonaCalendarEvent {
    return { id, title, startDateTime: dateAtMinute(day, start), endDateTime: dateAtMinute(day, end), color, responseStatus };
  }

  return ([
    ...createOccurrences('check-in', 'Team check-in', {
      startDateTime: dateAtMinute(monday, 570), endDateTime: dateAtMinute(monday, 615),
    }, 1, 5, teal),
    timed('early-walk', 'Morning walk', monday, 420, 465, green),
    timed('kickoff', 'Project kickoff', monday, 540, 600, blue, 'accepted'),
    timed('lunch', 'Lunch with Sam', monday, 735, 795, amber),
    timed('wireframes', 'Sketch onboarding screens', monday, 840, 930, violet),
    timed('review', 'Design review', tuesday, 630, 690, violet, 'needsAction'),
    timed('interview', 'Customer interview', tuesday, 810, 855, rose),
    timed('dinner', 'Dinner', tuesday, 1170, 1230, amber),
    timed('copy', 'Write release notes', wednesday, 630, 705, blue),
    timed('planning', 'Sprint planning', wednesday, 720, 810, teal, 'tentative'),
    timed('swim', 'Lap swim', wednesday, 945, 990, green),
    timed('reading', 'Reading', wednesday, 1260, 1305, violet),
    timed('prototype', 'Prototype review', thursday, 645, 705, violet),
    timed('feedback', 'Customer feedback', thursday, 780, 840, rose),
    timed('handoff', 'Engineering handoff', thursday, 885, 930, blue),
    timed('retro', 'Team retrospective', friday, 675, 720, teal),
    timed('coffee', 'Coffee with Jo', friday, 840, 885, amber),
    timed('market', 'Farmers market', saturday, 600, 675, green),
    timed('matinee', 'Cinema matinee', saturday, 840, 945, rose),
    timed('trail', 'Trail walk', sunday, 555, 645, green),
    timed('brunch', 'Sunday brunch', sunday, 705, 795, amber),
    { id: 'launch', title: 'Launch window', startDate: tuesday, endDate: addDays(wednesday, 1), color: blue },
    { id: 'offsite', title: 'Team offsite', startDate: friday, endDate: saturday, color: teal, responseStatus: 'declined' },
    { id: 'arts-weekend', title: 'Open studios', startDate: saturday, endDate: addDays(sunday, 1), color: violet },
  ] satisfies KonaCalendarEvent[]).map(event => {
    // Sample Google calendar copies: invitations, a shared writable calendar,
    // a locked copy, and a read-only subscription alongside personal events.
    const guest = event.id.startsWith('check-in-') || ['kickoff', 'review', 'offsite'].includes(event.id);
    const readOnly = event.id === 'arts-weekend';
    return {
      ...event,
      permissions: googleCalendarEventPermissions({
        accessRole: readOnly ? 'reader' : event.id === 'planning' ? 'writer' : 'owner',
        event: {
          organizer: { self: !guest },
          attendees: guest ? [{ self: true }] : undefined,
          guestsCanModify: event.id === 'review',
          locked: event.id === 'launch',
        },
      }),
    };
  });
}

function createDemoAreas(date: string): KonaCalendarArea[] {
  const monday = startOfWeek(date, weekStartsOn);
  const tuesday = addDays(monday, 1);

  return [
    { id: 'work-projects', title: 'Work projects', startDateTime: dateAtMinute(monday, 510), endDateTime: dateAtMinute(monday, 720) },
    { id: 'design', title: 'Design', startDateTime: dateAtMinute(monday, 570), endDateTime: dateAtMinute(monday, 630), color: '#a66ad3' },
    { id: 'review-time', title: 'Review time', startDateTime: dateAtMinute(tuesday, 600), endDateTime: dateAtMinute(tuesday, 720), color: '#2e9a82' },
  ];
}

function headingFor(view: KonaCalendarView, date: string, locale: string, daysCount: KonaCalendarDaysCount) {
  if (view === KonaCalendarView.Month) return formatDate(date, locale, { month: 'long', year: 'numeric' });
  if (daysCount === KonaCalendarDaysCount.Day) return formatDate(date, locale);
  const workWeek = daysCount === KonaCalendarDaysCount.WorkWeek;
  const count = dailyViewDaysCount(daysCount);
  const start = workWeek || daysCount === KonaCalendarDaysCount.Week ? startOfWeek(date, weekStartsOn) : date;
  return formatDateRange(start, addDays(start, count - 1), locale);
}

function positionCreationDialog(dialog: HTMLDialogElement) {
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

const attendanceOptions = [
  ['accepted', 'Yes'],
  ['tentative', 'Maybe'],
  ['declined', 'No'],
] as const;

type DemoMenuTarget =
  | { kind: 'event'; event: KonaCalendarEvent; actions: KonaCalendarEventMenuActions }
  | { kind: 'area'; area: KonaCalendarArea };

type CreationDraft =
  | { kind: 'event'; dates: KonaCalendarEventDates }
  | { kind: 'area'; dates: KonaCalendarAreaDates };

const demoTasks = [
  { id: 'task-design', title: 'Review the new designs', durationMinutes: 30, color: eventColors.violet },
  { id: 'task-write', title: 'Write the release notes', durationMinutes: 45, color: eventColors.blue },
  { id: 'task-plan', title: 'Plan next week', durationMinutes: 60, color: eventColors.teal },
];

function DraggableTask({ task }: { task: typeof demoTasks[number] }) {
  const { dragProps, isDragging } = useCalendarDraggable(task);
  return (
    <Button {...dragProps} className="demo-task" data-dragging={isDragging ? '' : undefined}>
      <span className="demo-task-dot" style={{ background: task.color }} aria-hidden="true" />
      <span>{task.title}<small>{task.durationMinutes} min</small></span>
      <span aria-hidden="true">⠿</span>
    </Button>
  );
}

function App() {
  const [date, setDate] = useState(() => todayDate());
  const [view, setView] = useState<KonaCalendarView>(KonaCalendarView.Day);
  const [daysCount, setDaysCount] = useState<KonaCalendarDaysCount>(KonaCalendarDaysCount.Week);
  const [events, setEvents] = useState(() => createDemoEvents(date));
  const [eventInfo] = useState(() => createPopoverController<KonaCalendarEvent>());
  const compactInfo = useSyncExternalStore(subscribeToCompactEventInfo, isCompactEventInfo);
  const [creationMode, setCreationMode] = useState<KonaCalendarCreationMode>('event');
  const [draft, setDraft] = useState<CreationDraft>();
  const [repeat, setRepeat] = useState('once');
  const draftDates = draft?.dates;
  const creationDialog = useRef<HTMLDialogElement>(null);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const [settings, setSettings] = useState(readCalendarSettings);
  const [draftTimeZones, setDraftTimeZones] = useState<string[]>([]);
  const [pendingTimeZone, setPendingTimeZone] = useState('');
  const [hoursError, setHoursError] = useState('');
  const [areas, setAreas] = useState(() => createDemoAreas(date));
  const [status, setStatus] = useState<string | { title: string; start: Date; end?: Date }>('');
  const [calendarKey, setCalendarKey] = useState(0);
  const [visible, setVisible] = useState<{ view: KonaCalendarView; daysCount: typeof daysCount; range: KonaCalendarVisibleRange }>();
  const locale = document.documentElement.lang;
  const { timeFormat, timeZones } = settings;
  const clock = useMemo(() => createClockFormat(locale, timeFormat), [locale, timeFormat]);
  const calendarTimeZones = useMemo(() => timeZones.map((name) => ({ name, label: timeZoneColumnLabels[name] })), [timeZones]);
  const currentRange = visible?.view === view && visible.daysCount === daysCount ? visible.range : undefined;
  const visibleDate = view === KonaCalendarView.Month && currentRange
    ? addDays(currentRange.start, 6)
    : currentRange?.start ?? date;
  const heading = currentRange && view !== KonaCalendarView.Month
    ? formatDateRange(currentRange.start, currentRange.end, locale)
    : headingFor(view, visibleDate, locale, daysCount);
  const updateVisibleRange = useCallback((range: KonaCalendarVisibleRange) => {
    setVisible({ view, daysCount, range });
  }, [view, daysCount]);
  function formatRange(dates: KonaCalendarEventDates) {
    return 'startDate' in dates
      ? formatDateRange(dates.startDate, addDays(dates.endDate, -1), locale)
      : new Intl.DateTimeFormat(locale, { ...timeFormatOptions(timeFormat), dateStyle: 'medium', timeStyle: 'short' })
        .formatRange(dates.startDateTime, dates.endDateTime);
  }

  useLayoutEffect(() => {
    const dialog = creationDialog.current;
    if (!draftDates || !dialog) return;
    dialog.style.margin = '';
    dialog.showModal();
    positionCreationDialog(dialog);
  }, [draftDates]);

  function jumpToDate(next: string) {
    if (next === date) setCalendarKey((key) => key + 1);
    else setDate(next);
  }

  function navigate(direction: -1 | 1) {
    jumpToDate(view === KonaCalendarView.Month
      ? addMonths(visibleDate, direction)
      : addDays(visibleDate, direction * (daysCount === KonaCalendarDaysCount.WorkWeek ? 7 : dailyViewDaysCount(daysCount))));
  }

  function changeEvents(edits: readonly KonaCalendarEventChange[]) {
    const changes = edits.flatMap(edit => scopedChanges(edit, edit.scope, events));
    const updated = new Map(changes.map(({ event, dates }) => [event.id, dates]));
    setEvents((current) => current.map((item) => {
      const dates = updated.get(item.id);
      return dates ? withEventDates(item, dates) : item;
    }));
    if (changes.length > 1) {
      setStatus(`${changes.length} events updated`);
      return;
    }
    const [{ dates, event }] = changes;
    if ('startDateTime' in dates && 'startDateTime' in event
      && +dates.endDateTime - +dates.startDateTime !== +event.endDateTime - +event.startDateTime) {
      setStatus({ title: event.title, start: dates.startDateTime, end: dates.endDateTime });
      return;
    }
    if ('startDate' in dates && 'startDate' in event
      && (dates.startDate === event.startDate || dates.endDate === event.endDate)) {
      setStatus(`${event.title} resized to ${formatDateRange(dates.startDate, addDays(dates.endDate, -1), locale)}`);
      return;
    }
    setStatus('startDate' in dates
      ? `${event.title} moved to ${formatDate(dates.startDate, locale)}`
      : { title: event.title, start: dates.startDateTime });
  }

  function saveDraft(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    const fields = new FormData(submission.currentTarget);
    const title = String(fields.get('title') ?? '').trim();
    if (!title || !draft) return;

    const id = crypto.randomUUID();
    if (draft.kind === 'area') {
      setAreas((current) => [...current, { id, title, ...draft.dates }]);
    } else {
      const palette = Object.values(eventColors);
      const color = palette[events.length % palette.length];
      const additions = repeat === 'once'
        ? [{ id, title, color, ...draft.dates }]
        : createOccurrences(id, title, draft.dates, repeat === 'weekly' ? 7 : 1, Number(fields.get('count')), color);
      setEvents((current) => [...current, ...additions]);
    }
    setStatus(`Added ${title}`);
    closeCreationDialog();
  }

  function closeCreationDialog() {
    creationDialog.current?.close();
    setDraft(undefined);
    setRepeat('once');
  }

  function openSettings() {
    const dialog = settingsDialog.current;
    dialog?.querySelector('form')?.reset();
    setDraftTimeZones(timeZones);
    setPendingTimeZone('');
    setHoursError('');
    dialog?.showModal();
  }

  function saveSettings(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    const fields = new FormData(submission.currentTarget);
    const enabled = fields.has('collapseOutsideHours');
    const end = inputMinute(fields.get('visibleEnd'));
    const hours = {
      startMinute: inputMinute(fields.get('visibleStart')),
      endMinute: end === 0 ? minutesPerDay : end,
    };
    const valid = validVisibleHours(hours);
    if (enabled && !valid) {
      setHoursError('Choose an end time after the start time.');
      return;
    }
    const nextSettings: CalendarSettings = {
      enabled,
      hours: valid ? hours : settings.hours,
      timeFormat: fields.get('timeFormat') === '24-hour' ? '24-hour' : '12-hour',
      timeZones: draftTimeZones,
    };
    setSettings(nextSettings);
    try {
      localStorage.setItem(calendarSettingsKey, JSON.stringify(nextSettings));
    } catch {
      // The settings still apply for the current session.
    }
    settingsDialog.current?.close();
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
        <SegmentedControl<KonaCalendarCreationMode>
          className="demo-view-switcher"
          aria-label="Creation mode"
          value={creationMode}
          onValueChange={(next) => {
            if (next) setCreationMode(next);
          }}
        >
          <SegmentedControlItem value="event">Event</SegmentedControlItem>
          <SegmentedControlItem value="area" disabled={view === KonaCalendarView.Month}>Area</SegmentedControlItem>
        </SegmentedControl>
        <Button onClick={openSettings}>Settings</Button>
        {view === KonaCalendarView.Day && (
          <label>
            Visible days{' '}
            <select
              value={daysCount}
              onChange={(event) => {
                const next = Object.values(KonaCalendarDaysCount).find(value => value === event.target.value);
                if (!next) return;
                setDaysCount(next);
                setDraft(undefined);
              }}
            >
              {Object.values(KonaCalendarDaysCount).map(count => (
                <option key={count} value={count}>{daysCountLabels[count]}</option>
              ))}
            </select>
          </label>
        )}
        <SegmentedControl<KonaCalendarView>
          className="demo-view-switcher"
          aria-label="Calendar view"
          value={view}
          onValueChange={(next) => {
            if (!next) return;
            if (next === KonaCalendarView.Month) setCreationMode('event');
            setView(next);
          }}
        >
          {Object.values(KonaCalendarView).map((option) => (
            <SegmentedControlItem key={option} value={option}>
              {viewLabels[option]}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      <div className="demo-workspace">
        <aside className="demo-tasks" aria-labelledby="demo-tasks-heading">
          <h2 id="demo-tasks-heading">Tasks</h2>
          <p>Drag a task onto the calendar to schedule it.</p>
          {demoTasks.map(task => <DraggableTask key={task.id} task={task} />)}
          <p className="demo-task-help">With the keyboard: focus a task and press Space. Use arrows to choose a slot, A for all day, Enter to schedule, or Escape to cancel.</p>
        </aside>
        <Menu>
          <KonaCalendar
            key={calendarKey}
            view={view}
            date={date}
            locale={locale}
            weekStartsOn={weekStartsOn}
            events={events}
            eventDraft={draft?.kind === 'event' ? draft.dates : undefined}
            timeFormat={timeFormat}
            onDateChange={setDate}
            onVisibleRangeChange={updateVisibleRange}
            onEventCreate={(dates) => setDraft({ kind: 'event', dates })}
            onExternalDrop={({ item, dates }) => {
              setEvents(current => [...current, { id: crypto.randomUUID(), title: item.title, color: item.color, ...dates }]);
              setStatus(`Scheduled ${item.title}: ${formatRange(dates)}`);
            }}
            onEventsChange={changeEvents}
            onEventsDelete={deletions => {
              const matches = (item: KonaCalendarEvent) => deletions.some(({ event, scope }) => scopeIncludes(event, item, scope));
              const count = events.filter(matches).length;
              setEvents(current => current.filter(item => !matches(item)));
              // A real provider removes/declines the attendee copy for action='remove'
              // and cancels the organizer's event for action='delete'. Both remove local rows.
              const removed = deletions.every(deletion => deletion.action === 'remove');
              setStatus(count === 1
                ? `${removed ? 'Removed from this calendar:' : 'Deleted'} ${deletions[0].event.title}`
                : `${count} events ${removed ? 'removed from this calendar' : 'deleted or removed'}`);
            }}
            renderEventContextMenu={(event, trigger, actions) => (
              <MenuContextTrigger payload={{ kind: 'event', event, actions } satisfies DemoMenuTarget} render={trigger} />
            )}
            onEventSelect={(event, anchor) => { void eventInfo.open({ payload: event, anchor }); }}
          >
            <DailyView
              daysCount={daysCount}
              creationMode={creationMode}
              areas={areas}
              areaDraft={draft?.kind === 'area' ? draft.dates : undefined}
              onAreaCreate={(dates) => setDraft({ kind: 'area', dates })}
              visibleHours={settings.enabled ? settings.hours : undefined}
              timeZones={calendarTimeZones}
              renderAreaContextMenu={(area, trigger) => (
                <MenuContextTrigger payload={{ kind: 'area', area } satisfies DemoMenuTarget} render={trigger} />
              )}
            />
            <MonthlyView />
          </KonaCalendar>
          <MenuContent<DemoMenuTarget> className="demo-context-menu" aria-label="Calendar actions">
            {({ payload }) => {
              if (!payload) return null;
              if (payload.kind === 'area') {
                const { area } = payload;
                return (
                  <MenuItem value="delete-area" destructive onSelect={() => {
                    setAreas(current => current.filter(item => item.id !== area.id));
                    setStatus(`Deleted ${area.title}`);
                  }}>Delete area</MenuItem>
                );
              }
              const { deleteEvent, deleteSelectedEvents, deletionAction } = payload.actions;
              const { event } = payload;
              return (
                <>
                  {event.responseStatus && (!event.permissions || event.permissions.canRespond) && (
                    <>
                      <MenuRadioGroup<KonaCalendarResponseStatus>
                        aria-label="Going?"
                        value={event.responseStatus}
                        onValueChange={responseStatus => {
                          setEvents(current => current.map(item => item.id === event.id ? { ...item, responseStatus } : item));
                        }}
                      >
                        <div className="demo-menu-label" aria-hidden="true">Going?</div>
                        {attendanceOptions.map(([value, label]) => (
                          <MenuRadioItem key={value} value={value} closeOnSelect>
                            {label}<MenuItemIndicator aria-hidden="true">✓</MenuItemIndicator>
                          </MenuRadioItem>
                        ))}
                      </MenuRadioGroup>
                      <MenuSeparator />
                    </>
                  )}
                  {deleteSelectedEvents && (
                    <MenuItem value="delete-selected" destructive onSelect={deleteSelectedEvents}>Delete or remove selected events</MenuItem>
                  )}
                  {deleteEvent && (
                    <MenuItem value="delete" destructive onSelect={deleteEvent}>
                      {deletionAction === 'remove' ? 'Remove from this calendar' : deleteSelectedEvents ? 'Delete this event' : 'Delete event'}
                    </MenuItem>
                  )}
                  {!deleteEvent && !event.permissions?.canModify && <MenuItem value="read-only" disabled>Read-only event</MenuItem>}
                </>
              );
            }}
          </MenuContent>
        </Menu>
      </div>
      <Popover controller={eventInfo}>
        <PopoverContent<KonaCalendarEvent> className="demo-event-info" side={compactInfo ? 'bottom' : 'left'} align="center" sideOffset={12} collisionPadding={12}>
          {({ payload: event }) => event && (
            <EventDetails key={event.id} event={event} locale={locale} timeFormat={timeFormat} />
          )}
        </PopoverContent>
      </Popover>
      <output>
        {typeof status === 'string' ? status : (
          status.end
            ? `${status.title} resized to ${clock.formatRange(status.start, status.end)}`
            : `${status.title} moved to ${new Intl.DateTimeFormat(locale, {
              ...timeFormatOptions(timeFormat), dateStyle: 'full', timeStyle: 'short',
            }).format(status.start)}`
        )}
      </output>
      <dialog className="demo-dialog" ref={settingsDialog} aria-labelledby="demo-settings-title">
        <form onSubmit={saveSettings} onInput={() => setHoursError('')}>
          <h2 id="demo-settings-title">Calendar settings</h2>
          <label className="demo-settings-toggle">
            <input name="collapseOutsideHours" type="checkbox" defaultChecked={settings.enabled} />
            Collapse hours outside the visible range
          </label>
          <div className="demo-visible-hours">
            <label>
              Visible from
              <input name="visibleStart" type="time" defaultValue={timeInputValue(settings.hours.startMinute)} required />
            </label>
            <label>
              Visible until
              <input name="visibleEnd" type="time" defaultValue={timeInputValue(settings.hours.endMinute)} required />
            </label>
          </div>
          {hoursError && <p role="alert">{hoursError}</p>}
          <label>
            Time format
            <select key={timeFormat} name="timeFormat" defaultValue={timeFormat}>
              <option value="12-hour">12-hour (1:00 PM)</option>
              <option value="24-hour">24-hour (13:00)</option>
            </select>
          </label>
          <fieldset className="demo-time-zones">
            <legend>Additional time zones</legend>
            {draftTimeZones.length > 0 && (
              <ul>
                {draftTimeZones.map((zone) => (
                  <li key={zone}>
                    <span>{timeZoneLabel(zone)}</span>
                    <Button type="button" aria-label={`Remove ${timeZoneLabel(zone)}`} onClick={() => {
                      setDraftTimeZones((current) => current.filter((entry) => entry !== zone));
                    }}>Remove</Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="demo-time-zone-picker">
              <select aria-label="Time zone to add" value={pendingTimeZone} onChange={(event) => setPendingTimeZone(event.target.value)}>
                <option value="">Choose a time zone</option>
                {timeZoneOptions.filter(({ zone }) => !draftTimeZones.includes(zone)).map(({ zone, label }) => (
                  <option key={zone} value={zone}>{label}</option>
                ))}
              </select>
              <Button type="button" disabled={!pendingTimeZone} onClick={() => {
                setDraftTimeZones((current) => [...current, pendingTimeZone]);
                setPendingTimeZone('');
              }}>Add</Button>
            </div>
          </fieldset>
          <div className="demo-event-actions">
            <Button type="button" onClick={() => settingsDialog.current?.close()}>Cancel</Button>
            <Button type="submit">Save settings</Button>
          </div>
        </form>
      </dialog>
      <dialog
        className="demo-dialog"
        ref={creationDialog}
        aria-labelledby="demo-event-title"
        aria-describedby="demo-event-range"
        onCancel={(event) => {
          event.preventDefault();
          closeCreationDialog();
        }}
      >
        {draft && (
          <form onSubmit={saveDraft}>
            <h2 id="demo-event-title">New {draft.kind}</h2>
            <p id="demo-event-range">{formatRange(draft.dates)}</p>
            <label>
              {draft.kind === 'area' ? 'Area title' : 'Event title'}
              <input name="title" required pattern=".*\S.*" />
            </label>
            {draft.kind === 'event' && (
              <label>
                Repeat
                <select value={repeat} onChange={(event) => setRepeat(event.target.value)}>
                  <option value="once">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>
            )}
            {draft.kind === 'event' && repeat !== 'once' && (
              <label>
                Number of occurrences
                <input type="number" name="count" min="2" max="365" defaultValue="4" required />
              </label>
            )}
            <div className="demo-event-actions">
              <Button type="button" onClick={closeCreationDialog}>Cancel</Button>
              <Button type="submit">Save {draft.kind}</Button>
            </div>
          </form>
        )}
      </dialog>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<CalendarDragProvider><App /></CalendarDragProvider>);
