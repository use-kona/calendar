import { addDays, formatDate, formatDateRange, todayDate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { Menu, MenuContextTrigger } from '@ui-sdk/react/menu';
import { createPopoverController, Popover, PopoverContent } from '@ui-sdk/react/popover';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';

import {
  CalendarDragProvider,
  DailyView,
  KonaCalendar,
  KonaCalendarDaysCount,
  KonaCalendarTimelineZoom,
  KonaCalendarView,
  MonthlyView,
  TimelineView,
} from '../src/bundle.js';
import type {
  KonaCalendarArea,
  KonaCalendarCreationMode,
  KonaCalendarEvent,
  KonaCalendarEventChange,
  KonaCalendarEventDates,
  KonaCalendarEventDeletion,
  TimelineGroupHeaderProps,
} from '../src/bundle.js';
import { eventDurationMs, withEventDates } from '../src/views/eventDates.js';
import { scopedChanges, scopeIncludes } from '../src/views/recurringChanges.js';
import { createClockFormat, timeFormatOptions } from '../src/views/timeDisplay.js';
import './demo.css';
import { AreaEditor } from './AreaEditor.js';
import { CalendarMenu, type DemoMenuTarget } from './CalendarMenu.js';
import { CreationDialog, type CreationDraft } from './CreationDialog.js';
import {
  createDemoAreas,
  createDemoEvents,
  createOccurrences,
  eventColors,
  projectGroup,
  weekStartsOn,
} from './demoEvents.js';
import { EventDetails } from './EventDetails.js';
import { readCalendarSettings, SettingsDialog, timeZoneColumnLabels } from './SettingsDialog.js';
import { useCalendarNavigation } from './useCalendarNavigation.js';

const compactEventInfo = window.matchMedia('(max-width: 480px)');
const subscribeToCompactEventInfo = (onChange: () => void) => {
  compactEventInfo.addEventListener('change', onChange);
  return () => compactEventInfo.removeEventListener('change', onChange);
};
const isCompactEventInfo = () => compactEventInfo.matches;

// Plain HTTP on the local network lacks randomUUID. Demo data only lives in this page.
let nextDemoId = 0;
const createDemoId = () => crypto.randomUUID?.() ?? `demo-${++nextDemoId}`;

const viewLabels = {
  Day: 'Days',
  Month: 'Month',
  Timeline: 'Timeline',
} satisfies Record<KonaCalendarView, string>;

const daysCountLabels = {
  [KonaCalendarDaysCount.Day]: '1 day',
  [KonaCalendarDaysCount.TwoDays]: '2 days',
  [KonaCalendarDaysCount.ThreeDays]: '3 days',
  [KonaCalendarDaysCount.WorkWeek]: 'Work week',
  [KonaCalendarDaysCount.Week]: '7 days',
} satisfies Record<KonaCalendarDaysCount, string>;

function ProjectHeader({ group, count, expanded, onToggle }: TimelineGroupHeaderProps) {
  return (
    <Button className="demo-project-header" aria-expanded={expanded} onClick={onToggle}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill={group.id === 'design' ? eventColors.violet : eventColors.blue}
          d="M1 4a2 2 0 0 1 2-2h3l2 2h5a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2Z"
        />
      </svg>
      <span>{group.label}</span>
      <small>{count}</small>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="m4 2 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </Button>
  );
}

function App() {
  const locale = document.documentElement.lang;
  const {
    date,
    setDate,
    view,
    setView,
    daysCount,
    setDaysCount,
    zoom,
    setZoom,
    calendarKey,
    heading,
    updateVisibleRange,
    jumpToDate,
    navigate,
  } = useCalendarNavigation(locale);

  const [settings, setSettings] = useState(readCalendarSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [groupByProject, setGroupByProject] = useState(false);
  const { timeFormat, timeZones } = settings;
  const clock = useMemo(() => createClockFormat(locale, timeFormat), [locale, timeFormat]);
  const calendarTimeZones = useMemo(
    () => timeZones.map((name) => ({ name, label: timeZoneColumnLabels[name] })),
    [timeZones],
  );

  function formatRange(dates: KonaCalendarEventDates) {
    return 'startDate' in dates
      ? formatDateRange(dates.startDate, addDays(dates.endDate, -1), locale)
      : new Intl.DateTimeFormat(locale, {
          ...timeFormatOptions(timeFormat),
          dateStyle: 'medium',
          timeStyle: 'short',
        }).formatRange(dates.startDateTime, dates.endDateTime);
  }

  const [events, setEvents] = useState(() => createDemoEvents(date));
  const [eventInfo] = useState(() => createPopoverController<KonaCalendarEvent>());
  const compactInfo = useSyncExternalStore(subscribeToCompactEventInfo, isCompactEventInfo);
  const [creationMode, setCreationMode] = useState<KonaCalendarCreationMode>('event');
  const [draft, setDraft] = useState<CreationDraft>();
  const [editingArea, setEditingArea] = useState<KonaCalendarArea>();
  const [areas, setAreas] = useState(() => createDemoAreas(date));
  const [status, setStatus] = useState<string | { title: string; start: Date; end?: Date }>('');

  function changeEvents(edits: readonly KonaCalendarEventChange[]) {
    const changes = edits.flatMap((edit) => scopedChanges(edit, edit.scope, events));
    const updated = new Map(changes.map(({ event, dates }) => [event.id, dates]));
    setEvents((current) =>
      current.map((item) => {
        const dates = updated.get(item.id);
        return dates ? withEventDates(item, dates) : item;
      }),
    );

    if (changes.length > 1) {
      setStatus(`${changes.length} events updated`);
      return;
    }

    const [{ dates, event }] = changes;
    if (
      'startDateTime' in dates &&
      'startDateTime' in event &&
      eventDurationMs(dates) !== eventDurationMs(event)
    ) {
      setStatus({ title: event.title, start: dates.startDateTime, end: dates.endDateTime });
      return;
    }
    if (
      'startDate' in dates &&
      'startDate' in event &&
      (dates.startDate === event.startDate || dates.endDate === event.endDate)
    ) {
      setStatus(
        `${event.title} resized to ${formatDateRange(dates.startDate, addDays(dates.endDate, -1), locale)}`,
      );
      return;
    }
    setStatus(
      'startDate' in dates
        ? `${event.title} moved to ${formatDate(dates.startDate, locale)}`
        : { title: event.title, start: dates.startDateTime },
    );
  }

  function deleteEvents(deletions: readonly KonaCalendarEventDeletion[]) {
    const matches = (item: KonaCalendarEvent) =>
      deletions.some(({ event, scope }) => scopeIncludes(event, item, scope));
    const count = events.filter(matches).length;
    setEvents((current) => current.filter((item) => !matches(item)));

    // A real provider removes/declines the attendee copy for action='remove'
    // and cancels the organizer's event for action='delete'. Both remove local rows.
    const removed = deletions.every((deletion) => deletion.action === 'remove');
    setStatus(
      count === 1
        ? `${removed ? 'Removed from this calendar:' : 'Deleted'} ${deletions[0].event.title}`
        : `${count} events ${removed ? 'removed from this calendar' : 'deleted or removed'}`,
    );
  }

  function updateArea(updated: KonaCalendarArea) {
    setAreas((current) => current.map((area) => (area.id === updated.id ? updated : area)));
    setStatus(`Updated ${updated.title}: ${formatRange(updated)}`);
  }

  function saveDraft(title: string, repeat: string, count: number) {
    if (!draft) return;
    const id = createDemoId();
    if (draft.kind === 'area') {
      setAreas((current) => [...current, { id, title, ...draft.dates }]);
    } else {
      const palette = Object.values(eventColors);
      const color = palette[events.length % palette.length];
      const additions =
        repeat === 'once'
          ? [{ id, title, color, ...draft.dates }]
          : createOccurrences({
              recurringEventId: id,
              title,
              color,
              dates: draft.dates,
              intervalDays: repeat === 'weekly' ? 7 : 1,
              count,
            });
      setEvents((current) => [...current, ...additions]);
    }

    setStatus(`Added ${title}`);
  }

  function statusMessage() {
    if (typeof status === 'string') return status;
    if (status.end) return `${status.title} resized to ${clock.formatRange(status.start, status.end)}`;

    const destination = new Intl.DateTimeFormat(locale, {
      ...timeFormatOptions(timeFormat),
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(status.start);
    return `${status.title} moved to ${destination}`;
  }

  return (
    <main>
      <h1>Calendar</h1>
      <div className="demo-toolbar">
        <div className="demo-navigation">
          <Button aria-label="Previous period" onClick={() => navigate(-1)}>
            ‹
          </Button>
          <Button onClick={() => jumpToDate(todayDate())}>Today</Button>
          <Button aria-label="Next period" onClick={() => navigate(1)}>
            ›
          </Button>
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
          <SegmentedControlItem value="area" disabled={view !== KonaCalendarView.Day}>
            Area
          </SegmentedControlItem>
        </SegmentedControl>
        <Button onClick={() => setSettingsOpen(true)}>Settings</Button>
        {view === KonaCalendarView.Day && (
          <label>
            Visible days{' '}
            <select
              value={daysCount}
              onChange={(event) => {
                const next = Object.values(KonaCalendarDaysCount).find(
                  (value) => value === event.target.value,
                );
                if (!next) return;
                setDaysCount(next);
                setDraft(undefined);
              }}
            >
              {Object.values(KonaCalendarDaysCount).map((count) => (
                <option key={count} value={count}>
                  {daysCountLabels[count]}
                </option>
              ))}
            </select>
          </label>
        )}
        {view === KonaCalendarView.Timeline && (
          <label>
            Group by{' '}
            <select
              value={groupByProject ? 'project' : 'none'}
              onChange={(event) => setGroupByProject(event.target.value === 'project')}
            >
              <option value="none">None</option>
              <option value="project">Project</option>
            </select>
          </label>
        )}
        {view === KonaCalendarView.Timeline && (
          <label>
            Zoom{' '}
            <select
              value={zoom}
              onChange={(event) => {
                const next = Object.values(KonaCalendarTimelineZoom).find(
                  (value) => value === event.target.value,
                );
                if (next) setZoom(next);
              }}
            >
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
              <option value="months">Months</option>
              <option value="quarters">Quarters</option>
            </select>
          </label>
        )}
        <SegmentedControl<KonaCalendarView>
          className="demo-view-switcher"
          aria-label="Calendar view"
          value={view}
          onValueChange={(next) => {
            if (!next) return;
            if (next !== KonaCalendarView.Day) setCreationMode('event');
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
              const id = createDemoId();
              setEvents((current) => [...current, { id, title: item.title, color: item.color, ...dates }]);
              setStatus(`Scheduled ${item.title}: ${formatRange(dates)}`);
            }}
            onEventsChange={changeEvents}
            onEventsDuplicate={(copies) => {
              const additions = copies.map(({ event, dates }) => ({
                id: createDemoId(),
                title: event.title,
                color: event.color,
                ...dates,
              }));
              setEvents((current) => [...current, ...additions]);
              setStatus(
                copies.length === 1 ? `Copied ${copies[0].event.title}` : `Copied ${copies.length} events`,
              );
            }}
            onEventsDelete={deleteEvents}
            renderEventContextMenu={(event, trigger, actions) => (
              <MenuContextTrigger
                payload={{ kind: 'event', event, actions } satisfies DemoMenuTarget}
                render={trigger}
              />
            )}
            onEventSelect={(event, anchor) => {
              void eventInfo.open({ payload: event, anchor });
            }}
          >
            <DailyView
              daysCount={daysCount}
              creationMode={creationMode}
              areas={areas}
              areaDraft={draft?.kind === 'area' ? draft.dates : undefined}
              onAreaSelect={setEditingArea}
              onAreaChange={({ area, dates }) => updateArea({ ...area, ...dates })}
              onAreaCreate={(dates) => setDraft({ kind: 'area', dates })}
              visibleHours={settings.enabled ? settings.hours : undefined}
              timeZones={calendarTimeZones}
              renderAreaContextMenu={(area, trigger) => (
                <MenuContextTrigger
                  payload={{ kind: 'area', area } satisfies DemoMenuTarget}
                  render={trigger}
                />
              )}
            />
            <MonthlyView />
            <TimelineView
              zoom={zoom}
              onZoomChange={setZoom}
              getRowGroup={groupByProject ? projectGroup : undefined}
              renderGroupHeader={(header, defaultHeader) =>
                header.group.id === 'other' ? defaultHeader : <ProjectHeader {...header} />
              }
            />
          </KonaCalendar>

          <CalendarMenu
            onEditArea={creationMode === 'area' ? setEditingArea : undefined}
            onDeleteArea={(area) => {
              setAreas((current) => current.filter((item) => item.id !== area.id));
              setStatus(`Deleted ${area.title}`);
            }}
            onRespond={(event, responseStatus) => {
              setEvents((current) =>
                current.map((item) => (item.id === event.id ? { ...item, responseStatus } : item)),
              );
            }}
          />
        </Menu>
      </div>
      <Popover controller={eventInfo}>
        <PopoverContent<KonaCalendarEvent>
          className="demo-event-info"
          side={compactInfo ? 'bottom' : 'left'}
          align="center"
          sideOffset={12}
          collisionPadding={12}
        >
          {({ payload: event }) =>
            event && <EventDetails key={event.id} event={event} locale={locale} timeFormat={timeFormat} />
          }
        </PopoverContent>
      </Popover>
      <output>{statusMessage()}</output>

      {settingsOpen && (
        <SettingsDialog settings={settings} onSave={setSettings} onClose={() => setSettingsOpen(false)} />
      )}
      {editingArea && (
        <AreaEditor area={editingArea} onSave={updateArea} onClose={() => setEditingArea(undefined)} />
      )}
      {draft && (
        <CreationDialog
          draft={draft}
          rangeLabel={formatRange(draft.dates)}
          onSave={saveDraft}
          onClose={() => setDraft(undefined)}
        />
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <CalendarDragProvider>
    <App />
  </CalendarDragProvider>,
);
