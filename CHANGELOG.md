# Changelog

## 0.1.1

### Timeline

- Added `TimelineView.renderGroupHeader` to replace the entire header for any row group. Return the supplied `defaultHeader` to keep the built-in toggle for individual groups. Existing timelines keep their default headers.
- Exported `TimelineGroupHeaderProps` with `group`, `count`, `expanded`, and `onToggle`. The count includes collapsed rows, and the calendar preserves each group's expansion state across zoom changes.
- Moved horizontal pinning and focus handling to the header container so custom controls stay in the left column while the timeline scrolls.

### Demo and documentation

- Added custom project headers with colored folder icons, row counts, and expand controls to the demo. The “No project” group uses the default header.
- Documented the renderer in the README and added regression coverage for custom headers, default headers, and ungrouped rows in the same timeline.
- Included this changelog in the npm package.

## 0.1.0 — 2026-12-20

Initial public release of `@use-kona/calendar` for React 19, with TypeScript declarations, a stylesheet, and a standalone demo.

### Views

- Added `KonaCalendar` with composable `DailyView`, `MonthlyView`, and `TimelineView` components, plus a standalone `Calendar` date picker.
- Added continuous date scrolling, day snapping, a pinned time gutter, configurable visible hours, time zones, and planned time totals that count overlapping events once.
- Added month rows with multi-day events and an overflow popup.
- Added an all-day timeline with collapsible groups, custom row markers and labels, shortcuts to offscreen events, and zoom levels from days to quarters.

### Scheduling

- Added event and area creation, drag previews, resizing, touch gestures, and moves between timed and all-day sections.
- Added multi-selection, batch edits and deletions, Alt-drag duplication, and external task drops.
- Added recurring event previews and scope selection for one occurrence, future occurrences, or the whole series.
- Added RSVP indicators, per-event permissions, and a Google Calendar permissions helper.

### Customization

- Added custom event and area renderers, context menus, event detail callbacks, and actions beside hidden hours.
- Added light and dark color schemes, theme overrides, locale-aware date and time formatting, and customizable interface text with English and Russian translations.
