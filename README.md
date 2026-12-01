# @use-kona/calendar

React scheduling calendar built with Vite and UI SDK. In the local demo, drag across empty calendar space to select a range, then name and save the event.

```sh
pnpm install
pnpm dev
pnpm typecheck
pnpm build
```

The ESM library, TypeScript declarations, and stylesheet are built into `dist/`.
Run `pnpm build:demo` to compile the demo into `dist-demo/`.

`WeekCalendar` hosts the Day, 3 days, Work week, Week, and Month scheduling views. The parent controls `view`, the ISO `date` (`YYYY-MM-DD`), and the `events` array. Events use local `Date` objects (`startDateTime`, `endDateTime`) for timed ranges or ISO dates (`startDate`, `endDate`) for all-day ranges. Both use exclusive ends.

Pass `areas` to show named time ranges, such as work projects, in Day, 3 days, Work week, and Week. Each `WeekCalendarArea` has an `id`, `title`, `startDateTime`, `endDateTime`, and optional CSS `color`. The dates use the same local-time and exclusive-end rules as timed events. Areas appear as translucent, diagonal stripes in separate lanes to the left of the timed events. The parent creates and stores areas, and the demo's **Add area** form shows how to add one.

Day-based views scroll horizontally and snap to day boundaries. With the day grid focused, Left and Right move by one date. Month scrolls vertically through weeks. Both use UI SDK virtualization and keep the viewport anchored when the date window extends. `onVisibleRangeChange` reports the first and last visible dates, inclusive, for headings or event queries. Scrolling leaves the selected `date` intact.

Pass `onEventCreate={(dates) => …}` to enable mouse drag selection. Drag in the time grid for a timed event in 15-minute increments, or in the all-day row or Month for an all-day event. Release to receive the dates, or press Escape to cancel. Pass those dates as `eventDraft` to keep the dashed preview visible while the event form is open. Clear the draft on cancel or save. On save, supply the event's ID and title and add it to `events`.

Pass `onEventChange` to enable event moves and resizing and persist the proposed dates. On the time grid, drag a timed event by its top or bottom edge to resize it in 15-minute increments with a 15-minute minimum duration. With the event focused, Shift + Up or Down adjusts the end and Alt + Shift + Up or Down adjusts the start. Timed events also snap to 15 minutes when moved on the time grid and retain their time of day when moved in Month. All-day events move by whole days. The `views` prop can supply either a custom day-based renderer or a custom month renderer. See [the demo](./demo/main.tsx) for controlled state and navigation.

In Month, all-day events span their occupied dates and wrap onto the next week. Drag either end of the event to resize it in whole days, with a one-day minimum. With the event focused, Shift + Left or Right adjusts the end and Alt + Shift + Left or Right adjusts the start on the week where that edge appears.

`Calendar` provides the standalone date picker.

```tsx
import { Calendar } from '@use-kona/calendar';
import '@use-kona/calendar/style.css';

<Calendar onChange={(date) => console.log(date)} />;
```
