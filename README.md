# @use-kona/calendar

A React calendar for scheduling events by day, week, month or timeline. Users can drag and resize events, edit recurring series and schedule tasks from outside the calendar. The package also includes a standalone date picker.

## Installation

Use with React 19 and React DOM 19. The package ships as an ES module with TypeScript declarations.

```sh
bun add @use-kona/calendar
```

## Quick start

Import the stylesheet once in your app. This example opens a week view with one meeting from 10 to 11 AM local time.

```tsx
import { DailyView, KonaCalendar, KonaCalendarDaysCount } from '@use-kona/calendar';
import { useState } from 'react';
import '@use-kona/calendar/style.css';

const events = [
  {
    id: 'kickoff',
    title: 'Project kickoff',
    startDateTime: new Date('2026-04-06T10:00:00'),
    endDateTime: new Date('2026-04-06T11:00:00'),
  },
];

export default function Schedule() {
  const [date, setDate] = useState('2026-04-06');

  return (
    <KonaCalendar date={date} onDateChange={setDate} events={events}>
      <DailyView daysCount={KonaCalendarDaysCount.Week} />
    </KonaCalendar>
  );
}
```

Your app owns the events. To enable editing, handle [event creation and changes](#create-move-and-resize-events) and pass the updated events back to the calendar.

## Calendar API

### Dates and events

`KonaCalendar` hosts a daily time grid, a month view, and an all-day timeline. Declare the available views as children. The parent controls the ISO `date` (`YYYY-MM-DD`), the `events` array, and optionally the active `view`. Events use local `Date` objects (`startDateTime`, `endDateTime`) for timed ranges or ISO dates (`startDate`, `endDate`) for all-day ranges. Both use exclusive ends. Set an event’s optional `color` to a CSS color to tint its accent and background.

### Recurring events

For recurring events, supply one `events` entry per occurrence, with a unique, stable `id`, the shared `recurringEventId`, and the actual dates for that occurrence. The calendar displays a repeat icon next to its title. Moving an unselected occurrence or resizing an occurrence previews its proposed dates and opens a scope picker. Choose this event only, this and following events, or the whole series. Moving a timed series sets the affected occurrences to the chosen local start time on their respective dates, including occurrences with earlier individual time edits. Escape or an outside click cancels the edit. Handle edits in `onEventsChange(changes)`. For each entry, check `event.recurringEventId` to decide whether to update a series or a single event. For a series, use the anchor occurrence and the chosen scope (`this`, `following`, or `all`) to persist the operation once, including occurrences outside the loaded range. Supply `originalStart` (a local Date for timed events or an ISO date for all-day events) for rescheduled instances so “following” uses series order. The demo includes a weekday Team check-in and lets you create a finite daily or weekly series in the event form.

### Color schemes

Both `KonaCalendar` and the standalone `Calendar` date picker accept `colorScheme="light"`, `"dark"`, or `"auto"`. Omit the prop to inherit the host's color scheme. Pass a `KonaCalendarColorScheme` object to set individual colors from an app theme. Values can be CSS colors or CSS variables.

```tsx
const colors = {
  mode: theme.mode,
  dayBackgroundColor: theme.surface,
  dayTextColor: theme.text,
  delimiter: theme.border,
  primaryColor: theme.accent,
  nowColor: theme.danger,
};

<KonaCalendar date={date} onDateChange={setDate} colorScheme={colors}>
  <DailyView />
  <MonthlyView />
</KonaCalendar>;
```

Colors apply only to that instance. `defaultEventBackgroundColor` sets the fill for uncolored events and drafts. An event's own `color` still defines its accent and blends with the calendar surface.

### UI language

Set `locale` on `KonaCalendar` to format dates and times and select UI text. English and Russian are built in, including regional variants such as `ru-RU`. Other locales retain their date and time formats and use English for missing messages. A view's own `locale` takes precedence.

Pass a partial `KonaCalendarTranslations` object to customize individual labels or supply a new language. Functions receive values such as the formatted clock time, so translations can place them anywhere in the sentence. The `showMore` function receives both a numeric count for plural rules and a localized count for display.

```tsx
import type { KonaCalendarTranslations } from '@use-kona/calendar';

const translations: Partial<KonaCalendarTranslations> = {
  allDay: 'Toute la journée',
  showHoursBefore: (time) => `Afficher les heures avant ${time}`,
};

<KonaCalendar date={date} onDateChange={setDate} locale="fr" translations={translations}>
  <DailyView visibleHours={{ startMinute: 480, endMinute: 1200 }} />
</KonaCalendar>;
```

The standalone `Calendar` date picker and `CalendarDragProvider` also accept `locale` and `translations`. Set them on the drag provider for keyboard instructions and announcements outside the calendar.

### Available views

Declare available views as children and configure their rendering independently:

```tsx
import {
  DailyView,
  KonaCalendar,
  KonaCalendarDaysCount,
  KonaCalendarView,
  MonthlyView,
  TimelineView,
} from '@use-kona/calendar';

<KonaCalendar
  date={date}
  onDateChange={setDate}
  events={events}
  view={view} // KonaCalendarView.Day, KonaCalendarView.Month or KonaCalendarView.Timeline
  renderEvent={renderDefaultEvent}
>
  <DailyView
    daysCount={KonaCalendarDaysCount.Week}
    areas={areas}
    renderEvent={renderDailyEvent}
    renderArea={renderDailyArea}
    visibleHours={{ startMinute: 480, endMinute: 1200 }}
  />
  <MonthlyView renderEvent={renderMonthlyEvent} />
  <TimelineView zoom="weeks" />
</KonaCalendar>;
```

The exported view components are `DailyView` (`KonaCalendarView.Day`), `MonthlyView` (`KonaCalendarView.Month`), and `TimelineView` (`KonaCalendarView.Timeline`). Only declared views are available. `view` selects the active one; if omitted or unavailable, the first declared view is displayed. The parent can switch views with its own controls by updating `view`.

`DailyView.daysCount` defaults to `KonaCalendarDaysCount.Day` and accepts only `KonaCalendarDaysCount` enum values:

| Preset      | Value         | Display                                                                    |
| ----------- | ------------- | -------------------------------------------------------------------------- |
| `Day`       | `'day'`       | One day, starting at `date`                                                |
| `TwoDays`   | `'twoDays'`   | Two consecutive days, starting at `date`                                   |
| `ThreeDays` | `'threeDays'` | Three consecutive days, starting at `date`                                 |
| `Week`      | `'week'`      | Seven days, initially aligned to `weekStartsOn` or the locale's week start |
| `WorkWeek`  | `'workWeek'`  | Monday through Friday, skipping weekends when scrolling                    |

For example, `<DailyView daysCount={KonaCalendarDaysCount.TwoDays} />` shows two consecutive calendar days. `<DailyView daysCount={KonaCalendarDaysCount.WorkWeek} />` shows five working days and always starts on Monday, including in Sunday-first locales. Raw numbers are rejected by TypeScript and runtime validation. Change `daysCount` to adjust the existing daily view. On narrow screens the grid preserves its minimum day width and scrolls to the remaining days.

`TimelineView` shows one row per all-day event, ordered by start date. Timed events and areas are omitted. Use a string or the corresponding `KonaCalendarTimelineZoom` constant to set `zoom`.

| Zoom               | Constant   | Upper heading         | Columns           |
| ------------------ | ---------- | --------------------- | ----------------- |
| `"days"` (default) | `Days`     | Week number and dates | Days              |
| `"weeks"`          | `Weeks`    | Month                 | Week ranges       |
| `"months"`         | `Months`   | Calendar quarter      | Months            |
| `"quarters"`       | `Quarters` | Year                  | Calendar quarters |

Weeks follow `weekStartsOn` or the locale default. Each week belongs to the month of its first day. Days within month and quarter columns are sized to the actual length of that period.

The bottom-right slider zooms from quarters to months, weeks and days. It also supports the minus and plus buttons and arrow keys. Omit `zoom` for local state, or pass `<TimelineView zoom={zoom} onZoomChange={setZoom} />` to synchronize it with your own controls. Dragging previews each level and reports the final choice on release. Supplying `zoom` alone keeps the scale fixed and hides the slider.

Scroll horizontally or focus the timeline and press Left or Right to move by one column. Click a row label to reveal the event’s start, or click a column heading to select its first date. A title that does not fit inside the visible part of its bar appears beside it. When a bar is entirely off screen, the title appears next to a chevron at the corresponding edge. Click either the title or the chevron to jump to the bar. Click an empty date to create a one-day event or drag across dates for a longer event. Moving and resizing bars works in whole days at every zoom level.

View children inherit the calendar's shared presentation options and override the props they supply. All three views accept `renderEvent`, `renderEventContextMenu`, `locale`, `weekStartsOn`, and `timeFormat`. Daily-only props belong on `DailyView`: `daysCount`, `visibleHours`, `renderHiddenHoursAction`, `timeZones`, `creationMode`, `areas`, `areaDraft`, `onAreaCreate`, `onAreaSelect`, `onAreaChange`, `renderArea`, and `renderAreaContextMenu`. `TimelineView` also accepts `zoom` and `getRowMarker(event)`. Return `{ icon, label }` to replace the color dot beside a row title with a non-interactive icon. The label appears on hover and in the row button’s accessible name. Return `{ control }` for a separately focusable action beside the title. Give the control its own accessible name. Return `undefined` to keep the dot. Use `getRowLabel(event)` to return a custom `title` such as a link and an optional `detail` beside the dates. The date range still reveals the event on the timeline. Event context menu callbacks on a child receive the same recurrence and deletion actions as callbacks on the calendar. Shared event data, selection, and event callbacks stay on `KonaCalendar`.

Declare view components directly or inside fragments and arrays. Conditional children are supported; removing the active view falls back to the first remaining view, and an empty list renders no view. Declare each view at most once. These children configure the calendar and are not standalone views.

Children are the only way to enable views; without a view child, the calendar displays no view. The child option types are exported as `KonaCalendarViewOptions`, `KonaCalendarDaysViewOptions`, and `KonaCalendarTimelineViewOptions`.

### Grouping timeline rows

Pass `getRowGroup(event)` to show collapsible sections with row counts. The callback returns a `TimelineRowGroup` with a stable string `id` and a non-interactive React `label`. For example, the host can look up a project by event ID.

```tsx
<TimelineView
  zoom="weeks"
  getRowGroup={({ id }) => {
    const project = projectByEventId.get(id);
    return project ? { id: project.id, label: project.title } : { id: 'unassigned', label: 'No project' };
  }}
/>
```

Groups appear in order of their earliest event, with rows ordered by start date inside each group. Return `undefined` for rows that should appear before the groups without a header. Groups start expanded and keep their state across zoom changes while the timeline stays mounted. Moving a bar edits its dates. The host determines group membership.

Use `renderGroupHeader` to replace the entire control in the pinned left column. Its first argument is `TimelineGroupHeaderProps`. The count includes collapsed rows. The calendar manages expansion, so connect `onToggle` and `aria-expanded` to a button in your header. Return the supplied `defaultHeader` to keep the built-in toggle for a particular group.

```tsx
<TimelineView
  getRowGroup={projectGroup}
  renderGroupHeader={({ group, count, expanded, onToggle }, defaultHeader) => {
    if (group.id === 'unassigned') return defaultHeader;
    return (
      <button type="button" aria-expanded={expanded} onClick={onToggle}>
        {group.label} ({count})
      </button>
    );
  }}
/>
```

### Event details on click

Use `onEventSelect` to open your app’s own event details popup. Clicking an event or activating its button with Enter or Space passes the occurrence and the activated element, including in the Month overflow list. The element anchors the popup to the exact segment the user clicked.

```tsx
<KonaCalendar {...calendarProps} onEventSelect={(event, anchor) => openEventDetails({ event, anchor })}>
  <DailyView />
  <MonthlyView />
</KonaCalendar>
```

Your app implements `openEventDetails` and controls what the popup shows. [The demo](https://github.com/use-kona/calendar/blob/master/demo/main.tsx) uses a shared popover for timed and all-day events.

### Custom events and areas

Supply `renderEvent(event, element)` on `KonaCalendar` or a view, and `renderArea(area, element)` on `DailyView`, to customize the built-in views. Both are optional: omitting them keeps the current event cards and striped areas with hover labels. Each callback receives the item and its default React element, so you can return it unchanged, clone it, or pass it to your own component.

```tsx
import { cloneElement } from 'react';

<KonaCalendar
  {...calendarProps}
  renderEvent={(event, element) =>
    cloneElement(element, {
      className: `${element.props.className} my-event`,
      children: (
        <>
          {element.props.children}
          <span className="my-event-badge">{event.id}</span>
        </>
      ),
    })
  }
>
  <DailyView
    renderArea={(area, element) =>
      cloneElement(element, {
        className: `${element.props.className} my-area`,
        title: area.title,
      })
    }
  />
  <MonthlyView />
</KonaCalendar>;
```

Preserve the supplied element's props and ref on the same DOM root, including its positioning style, data attributes, accessibility attributes, and event handlers. Retain its interaction children (event resize handles and selection border) when replacing the content. The default event element is a button; all-day resize previews use a noninteractive div. Avoid adding a wrapper that changes the positioned root or nesting interactive controls inside the event button. Custom area content should retain `element.props.children` to keep the hover label and resize handles.

`renderEvent` runs for timed and all-day segments in every built-in view, including Month overflow, move previews, and resize previews. Preview callbacks receive the proposed dates. `renderArea` runs for each saved area's day segment and receives proposed dates during a move or resize. Creation drafts keep their built-in appearance because they do not have a saved event or area yet. Render callbacks run during React rendering and should be pure; use a component inside the callback if your custom UI needs hooks.

Context menu renderers receive the customized element, so both APIs can be used together. The exported `KonaCalendarEventRenderer` and `KonaCalendarAreaRenderer` types describe these callbacks.

### Event and area context menus

Supply `renderEventContextMenu(event, trigger, actions)` on `KonaCalendar` or a view, and `renderAreaContextMenu(area, trigger)` on `DailyView`. Each renderer receives the calendar element for that occurrence or area segment. Compose your menu trigger onto that element to preserve its layout, ref, and existing interactions. The calendar forwards Shift+F10 and the Context Menu key as a `contextmenu` event on the focused trigger. Omitting a renderer leaves the browser’s native context menu available.

For example, with a menu component that accepts a trigger element and payload:

```tsx
<Menu>
  <KonaCalendar
    {...calendarProps}
    renderEventContextMenu={(event, trigger) => <MenuContextTrigger render={trigger} payload={event} />}
  >
    <DailyView />
    <MonthlyView />
  </KonaCalendar>
  <MenuContent<KonaCalendarEvent> aria-label="Event actions">
    {({ payload }) =>
      payload && (
        <MenuItem value="edit" onSelect={() => openEditor(payload)}>
          Edit event
        </MenuItem>
      )
    }
  </MenuContent>
</Menu>
```

The example uses menu components from `@ui-sdk/react/menu`. [The demo](https://github.com/use-kona/calendar/blob/master/demo/main.tsx) shows both renderers sharing one menu with different items for events and areas.

Pass `onEventsDelete(deletions)` to make `actions.deleteEvent` available to your event menu. It deletes a one-off or explicitly selected occurrence immediately and opens the scope picker for an unselected recurring occurrence. Escape or an outside click cancels the picker. The callback receives an array of `{ event, scope, action }` entries. Use `event.id` for one-off deletions and `event.recurringEventId` with the chosen scope to persist series deletions.

### Event permissions

Set each event's `permissions` to the current viewer's capabilities:

```tsx
const permissions = {
  canModify: false, // Move, resize, or change shared event details.
  canDelete: false, // Cancel the organizer's event for everyone.
  canRemove: true, // Remove only this calendar's copy.
  canRespond: true, // RSVP on behalf of this calendar's attendee (app-owned UI).
};
```

Omitting `permissions` retains the existing editable behavior, subject to the supplied callbacks. Permissions never enable a callback that was omitted. A protected event still opens details, supports selection and context menus, and retains its normal appearance; move instructions, drag behavior and resize handles are removed. A selection containing a protected event cannot move as a group. Individual editable events in that selection can still be resized. Bulk deletion/removal is offered only when every selected event permits it; the operation never silently skips protected events.

For Google Calendar, use the exported `googleCalendarEventPermissions` helper with the containing calendar's `accessRole` and its Event resource:

```tsx
import { googleCalendarEventPermissions } from '@use-kona/calendar';

const event = {
  id: googleEvent.id,
  title: googleEvent.summary ?? 'Untitled event',
  // Map Google start/end dates as usual.
  startDateTime: new Date(googleEvent.start.dateTime),
  endDateTime: new Date(googleEvent.end.dateTime),
  permissions: googleCalendarEventPermissions({
    accessRole: googleCalendar.accessRole,
    event: googleEvent,
  }),
};
```

The helper uses `organizer.self` and `attendees[].self`, which refer to the calendar containing this event copy, rather than comparing the signed-in user's email. Organizer copies on writable calendars allow modification and deletion. An attendee copy allows modification only with `guestsCanModify: true`; it can be removed from that calendar and its attendee can respond independently. `locked` prevents modification of the shared event details. Read-only calendar roles deny mutations, and `writerWithoutPrivateAccess` denies mutations of private events. The helper does not grant guest rights to unrelated viewers. Source details and guest-list visibility must still be filtered by the application/provider before being supplied to the calendar.

See Google's [event fields](https://developers.google.com/workspace/calendar/api/v3/reference/events), [calendar access roles](https://developers.google.com/workspace/calendar/api/concepts/sharing), and [deletion versus removal](https://support.google.com/calendar/answer/37113?hl=en).

`onEventsDelete` entries now include `{ event, scope, action }`. Handle `action: 'delete'` as organizer cancellation and `action: 'remove'` as removing/declining this calendar's attendee copy. Removal uses scope `this` and does not open the organizer's series-deletion picker. In a custom menu, use `actions.deletionAction` to label `actions.deleteEvent` as **Delete event** or **Remove from this calendar**. RSVP and event-editor UI should consult `canRespond` and `canModify` respectively; the calendar does not own those forms.

Move, resize and deletion callbacks recheck the latest supplied event permissions. Revoking permissions cancels active pointer edits and closes an invalid recurrence picker. Series scopes that would affect a protected loaded occurrence are unavailable. The application must enforce rights for the entire series, including unloaded occurrences, when persisting a series operation. These capabilities control UI behavior; provider authorization remains authoritative.

The demo includes an editable recurring series you organize (Team check-in), ordinary guest invitations (Project kickoff and Team offsite), an editable guest invitation (Design review), a shared writable calendar event (Sprint planning), a locked event (Launch window), and a read-only subscription event (Open studios).

For Google invitations, pass the current attendee’s `responseStatus` on the event. When reading the user’s own calendar, use `googleEvent.attendees?.find(attendee => attendee.self)?.responseStatus`. Unanswered invitations (`needsAction`) have a dashed border, tentative invitations have diagonal stripes, and declined invitations have a muted fill and a struck-through title. A small icon in the bottom-right corner shows the response: a clock for unanswered, a question mark for tentative, a cross for declined, or a checkmark for accepted. Events without RSVP data use the standard fill and omit the icon.

### Areas and visible hours

Pass `areas` to `DailyView` to show named time ranges, such as work projects. Each `KonaCalendarArea` has an `id`, `title`, `startDateTime`, `endDateTime`, and optional CSS `color`. The dates use the same local-time and exclusive-end rules as timed events. Areas appear as translucent, diagonal stripes in separate lanes to the left of the timed events. The parent stores areas in the `areas` array.

Pass `visibleHours={{ startMinute: 480, endMinute: 1200 }}` to `DailyView` to initially show 8:00 AM through 8:00 PM. Times are local minutes since midnight, with `0` for the start of the day and `1440` for the end. Users can independently expand or collapse earlier and later hours with the controls in the grid. Omit `visibleHours` for a full-day grid. The demo's **Settings** dialog saves the range in the browser, and uses `00:00` in the end field for the end of the day.

Use `renderHiddenHoursAction` to place any React content on the right of each hidden-hours panel. It receives `{ side, expanded }`, where `side` is `'earlier'` or `'later'`. The content sits beside the toggle, so clicking your control leaves the hours unchanged.

```tsx
<DailyView
  visibleHours={{ startMinute: 480, endMinute: 1200 }}
  renderHiddenHoursAction={() => (
    <button type="button" onClick={openSettings}>
      Calendar settings
    </button>
  )}
/>
```

Pass `timeFormat="12-hour"` or `timeFormat="24-hour"` to choose between `1:00 PM` and `13:00`. Omit it to use the locale’s default. Timed event cards show the start, end, and duration, for example `12:00 - 13:00 (1h)` in 24-hour mode. Pass `timeZones={[{ name: 'Europe/Moscow', label: 'MSK' }, 'Asia/Tokyo']}` to `DailyView` to add columns next to Local in the hour gutter. The shared hour labels use the first visible date for time-zone offsets. The current-time marker shows the current time in each column. The demo saves both preferences in **Settings**.

Day-based views scroll horizontally and snap to day boundaries. With the day grid focused, Left and Right move by one date. Timeline snaps horizontally to the selected unit. Month scrolls vertically through weeks. All views use UI SDK virtualization and keep the viewport anchored when the date window extends. `onVisibleRangeChange` reports the first and last visible dates, inclusive, for headings or event queries. Scrolling leaves the selected `date` intact.

### Create and edit areas

On `DailyView`, set `creationMode="area"` and pass `onAreaCreate={(dates) => …}` to create areas by clicking or dragging in the time grid. The callback receives a timed range snapped to 15-minute increments. Pass it back as `areaDraft` on `DailyView` to keep the striped selection visible while naming the area. Clear the draft on cancel or save, and append the named area to `areas` on save. The all-day row and Month view support event creation only.

In Area mode (`creationMode="area"`), enable either or both of these callbacks on `DailyView`. In Event mode, neither callback runs.

- `onAreaSelect(area, anchor)` opens your editor when the user clicks, taps, or presses Enter or Space on a stripe. The demo edits the title, color, start and end.
- `onAreaChange({ area, dates })` enables dragging a stripe within the time grid and resizing its visible start and end. The calendar previews changes in 15-minute steps. Escape cancels the gesture. Apply the new dates to the matching ID in your `areas` array to keep a change.

```tsx
<DailyView
  creationMode="area"
  areas={areas}
  onAreaSelect={openAreaEditor}
  onAreaChange={({ area, dates }) =>
    setAreas((current) => current.map((item) => (item.id === area.id ? { ...item, ...dates } : item)))
  }
/>
```

With a stripe focused, Alt + arrow keys move the area. Shift + Up or Down adjusts its end. Alt + Shift + Up or Down adjusts its start.

### Create, move and resize events

Daily views default to `creationMode="event"`. Month always creates events. Pass `onEventCreate={(dates) => …}` to enable event selection. Click an empty time slot to create a 15-minute event or area. Click empty space in the all-day row or Month to create a one-day event. Drag to select a longer range. If events are selected, the first empty click clears the selection.

On touchscreens, hold an empty slot for 450 ms to preview a 15-minute event or a single all-day event. Drag after the preview appears to extend the range. A quick tap leaves the grid unchanged, and swiping before the preview appears scrolls normally.

Release to receive the dates, or press Escape to cancel. Pass those dates as `eventDraft` to keep the dashed preview visible while the event form is open. Clear the draft on cancel or save. On save, supply the event's ID and title and add it to `events`.

Pass `onEventsChange` to enable event moves and resizing and persist the proposed dates. On the time grid, drag a timed event by its top or bottom edge to resize it in 15-minute increments with a 15-minute minimum duration. With the event focused, Shift + Up or Down adjusts the end and Alt + Shift + Up or Down adjusts the start. Timed events also snap to 15 minutes when moved on the time grid and retain their time of day when moved in Month. All-day events move by whole days. See [the demo](https://github.com/use-kona/calendar/blob/master/demo/main.tsx) for controlled state and navigation.

In day-based views, drop a timed event in the all-day row to keep its span in calendar days, with the grabbed day aligned to the drop date. Drop an all-day event in the time grid to schedule it for one hour at the nearest 15-minute slot. In both cases, the change entry contains the destination section’s date fields and the original event.

All-day events span their occupied dates and wrap onto the next week in Month view. Drag either end of an all-day event to resize it in whole days, with a one-day minimum. With the event focused, Shift + Left or Right adjusts the end and Alt + Shift + Left or Right adjusts the start. In Month view, use the week that contains the edge you want to resize.

### Select multiple events

Option-click on macOS or Alt-click on Windows to add an event to the selection or remove it. With an event focused, Alt+Enter does the same. Press Escape or click an empty calendar cell to clear the selection. A plain event click clears the selection and calls `onEventSelect`. Selection is shared across calendar views. To control it from the parent, pass `selectedEventIds` and `onSelectedEventIdsChange` using a set of event IDs.

When the menu target belongs to a multi-event selection and deletion is enabled, the renderer also receives `actions.deleteSelectedEvents`. The demo’s **Delete selected events** item uses it to call `onEventsDelete` once with one `{ event, scope: 'this' }` entry per selected event. This removes only the selected occurrences from recurring series. Choose **Delete this event** to act on the event whose menu you opened with scope `this`.

Moving an explicit selection sends one change per moved event, each with scope `this`, even when only one occurrence is selected. Drag any selected event to move the group. Each selected event appears in its proposed position as you drag. Timed events keep their spacing and duration, and all-day events move by whole dates. Dropping across sections converts selected events of the same kind as the grabbed event using the single-event conversion rules. Escape cancels the entire move.

A move or resize calls `onEventsChange(changes)` once. A single edit produces a one-item array, and a group move delivers its edits together. Each entry has the original `event`, proposed `dates`, and chosen `scope`. A series edit produces one entry for the chosen scope.

### Duplicate events by dragging

Pass `onEventsDuplicate(copies)` to enable Alt-drag (Option-drag on macOS). Hold the key at drop time to copy. Press or release it during a move to switch the preview. Alt-click still toggles selection. Dragging a selected event copies the whole editable selection with the same spacing and conversions as a move. Dragging an unselected event copies only that event.

The callback runs once per drop with a readonly array of `{ event, dates }` pairs. Each pair contains the original occurrence and its proposed dates. Assign new IDs, persist the copies, and append them to `events`. Copies bypass the recurrence picker and `onEventsChange`. The demo creates standalone events even for recurring sources. Escape or dropping outside the calendar cancels the gesture.

### Drag tasks onto the calendar

Wrap sources and calendars in `CalendarDragProvider`. Apply `useCalendarDraggable(item).dragProps` to a focusable task button (or a dedicated drag handle). It uses UI SDK pointer dragging, previews, autoscroll, and announcements; React DnD is not required.

```tsx
import { CalendarDragProvider, DailyView, KonaCalendar, useCalendarDraggable } from '@use-kona/calendar';
import '@use-kona/calendar/style.css';

function Task({ task }) {
  const { dragProps, isDragging } = useCalendarDraggable({
    id: task.id,
    title: task.title,
    color: task.color,
    durationMinutes: task.durationMinutes,
    payload: task,
  });
  return (
    <button {...dragProps} data-dragging={isDragging || undefined}>
      {task.title}
    </button>
  );
}

<CalendarDragProvider>
  <Task task={task} />
  <KonaCalendar
    date={date}
    onDateChange={setDate}
    events={events}
    onExternalDrop={({ item, dates }) => {
      scheduleTask(item.id, dates);
    }}
  >
    <DailyView />
  </KonaCalendar>
</CalendarDragProvider>;
```

`KonaCalendarExternalItem` requires `id` and `title`, and accepts optional `color`, `durationMinutes`, and an application-owned `payload` of type `unknown`. The callback receives the original item and `KonaCalendarEventDates`. The parent persists the result and supplies it through `events`; dragging does not remove the source task. A calendar accepts external drops only when it has `onExternalDrop`.

The time grid snaps the start to 15-minute slots and preserves a positive finite duration (30 minutes by default). All-day, Timeline, and Month drops create a one-day range with an exclusive end. The preview uses `renderEvent` when supplied and remains visible in crowded Month cells. Leaving valid calendar cells hides it. Escape, losing window focus, unmounting the source or target, and dropping outside the grid cancel without creating an event. Multiple calendars can share a provider; separate providers isolate their drag sessions.

For keyboard scheduling, focus a source and press Space or Enter. The first enabled calendar starts at its first visible day, at 09:00 clamped to visible hours (Month and Timeline start on their first visible date). Left/Right moves between days, Up/Down changes the time by 15 minutes or moves a week in Month, and A switches between timed and all-day in daily views. Enter or Space schedules; Escape or Tab cancels. Focus stays on the task. Pass `{ disabled: true }` as the hook's second argument to disable dragging. The hook supplies descriptions and interaction handlers; the consumer supplies a focusable control and its accessible name.

This API handles sources within the same page. Operating-system file drops and dragging between browser windows use separate browser APIs.

## Standalone date picker

Use `Calendar` on its own to let users pick a date.

```tsx
import { Calendar } from '@use-kona/calendar';
import '@use-kona/calendar/style.css';

<Calendar onChange={(date) => console.log(date)} />;
```

## Local development

Use Bun 1.5.0 for development. From the repository root, install the dependencies and start the demo.

```sh
bun install --frozen-lockfile
bun run dev
```

Choose **Event** or **Area**, click or drag in empty calendar space, then name and save the selected range.

| Command              | Purpose                                                       |
| -------------------- | ------------------------------------------------------------- |
| `bun lint`           | Lint the library, demo and tests.                             |
| `bun lint --fix`     | Apply automatic lint fixes.                                   |
| `bun fmt`            | Format files and sort imports.                                |
| `bun fmt --check`    | Check formatting and import order without writing files.      |
| `bun check`          | Type-check the library and demo.                              |
| `bun test`           | Run the test suite.                                           |
| `bun run build`      | Generate the library, declarations and stylesheet in `dist/`. |
| `bun run build:demo` | Build the demo in `dist-demo/`.                               |
| `bun pm pack`        | Rebuild the library via `prepack` and create a local tarball. |

## License

[MIT](https://github.com/use-kona/calendar/blob/master/LICENSE) © 2026 Kona
