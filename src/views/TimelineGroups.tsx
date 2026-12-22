import { Button } from '@ui-sdk/react/button';
import { useMemo, useState } from 'react';

import type {
  KonaCalendarTimelineViewOptions,
  TimelineGroupHeaderProps,
  TimelineRowGroup,
} from '../CalendarViews.js';
import type { KonaCalendarEvent } from '../KonaCalendar.js';
import { timelineEvents } from './timelinePeriods.js';

type TimelineEvents = ReturnType<typeof timelineEvents>;

type TimelineItem = { rowIndex: number } | { group: TimelineRowGroup; count: number; expanded: boolean };

function timelineLayout(
  events: TimelineEvents,
  getRowGroup: KonaCalendarTimelineViewOptions['getRowGroup'],
  collapsed: ReadonlySet<string>,
) {
  const visibleEvents: TimelineEvents = [];
  const items: TimelineItem[] = [];

  // Only event rows participate in bar placement and title measurement.
  function addRow(event: TimelineEvents[number]) {
    items.push({ rowIndex: visibleEvents.length });
    visibleEvents.push(event);
  }

  const groups = new Map<string, { group: TimelineRowGroup; events: TimelineEvents }>();

  for (const event of events) {
    const group = getRowGroup?.(event);
    if (!group) {
      addRow(event);
      continue;
    }

    const section = groups.get(group.id);
    if (section) section.events.push(event);
    else groups.set(group.id, { group, events: [event] });
  }

  for (const { group, events } of groups.values()) {
    const expanded = !collapsed.has(group.id);
    items.push({ group, count: events.length, expanded });
    if (expanded) events.forEach(addRow);
  }

  return { visibleEvents, items };
}

export function useTimelineGroups(
  events: readonly KonaCalendarEvent[],
  getRowGroup: KonaCalendarTimelineViewOptions['getRowGroup'],
) {
  const [collapsed, setCollapsed] = useState(() => new Set<string>());
  const allDay = useMemo(() => timelineEvents(events), [events]);
  const layout = useMemo(
    () => timelineLayout(allDay, getRowGroup, collapsed),
    [allDay, getRowGroup, collapsed],
  );

  function toggleGroup(id: string) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return { ...layout, toggleGroup };
}

export function TimelineGroupHeader({
  renderGroupHeader,
  ...header
}: TimelineGroupHeaderProps & Pick<KonaCalendarTimelineViewOptions, 'renderGroupHeader'>) {
  const { group, count, expanded, onToggle } = header;
  const defaultHeader = (
    <Button className="kona-scheduler__timeline-toggle" aria-expanded={expanded} onClick={onToggle}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="m6 4 4 4-4 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span title={typeof group.label === 'string' ? group.label : undefined}>{group.label}</span>
      <small>{count}</small>
    </Button>
  );

  return (
    <div className="kona-scheduler__timeline-section">
      <div className="kona-scheduler__timeline-group-header">
        {renderGroupHeader?.(header, defaultHeader) ?? defaultHeader}
      </div>
    </div>
  );
}
