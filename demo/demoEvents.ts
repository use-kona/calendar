import { addDays, startOfWeek } from '@ui-sdk/core/date';

import {
  googleCalendarEventPermissions,
  type KonaCalendarArea,
  type KonaCalendarEvent,
  type KonaCalendarEventDates,
} from '../src/bundle.js';
import { dateAtMinute, eventDurationMs, timedRange } from '../src/views/eventDates.js';

export const weekStartsOn = 1;

export function projectGroup({ id }: KonaCalendarEvent) {
  if (['research', 'design-sprint', 'usability'].includes(id)) {
    return { id: 'design', label: 'Product design' };
  }
  if (['launch', 'development', 'pilot', 'rollout'].includes(id)) {
    return { id: 'release', label: 'Release' };
  }
  return { id: 'other', label: 'No project' };
}

export const eventColors = {
  blue: '#548af4',
  teal: '#159487',
  violet: '#9164cb',
  amber: '#ca8523',
  rose: '#cb5982',
  green: '#569341',
} as const;

interface RecurringEvent {
  recurringEventId: string;
  title: string;
  color: string;
  dates: KonaCalendarEventDates;
  intervalDays: number;
  count: number;
}

// The demo supplies occurrences in the same shape as a calendar provider.
export function createOccurrences({
  recurringEventId,
  title,
  color,
  dates,
  intervalDays,
  count,
}: RecurringEvent): KonaCalendarEvent[] {
  return Array.from({ length: count }, (_, index) => {
    const event = { id: `${recurringEventId}-${index + 1}`, recurringEventId, title, color };
    const offset = index * intervalDays;
    if ('startDate' in dates) {
      return {
        ...event,
        startDate: addDays(dates.startDate, offset),
        endDate: addDays(dates.endDate, offset),
      };
    }
    const startDateTime = new Date(dates.startDateTime);
    if (offset) startDateTime.setDate(startDateTime.getDate() + offset);
    return { ...event, ...timedRange(startDateTime, eventDurationMs(dates)) };
  });
}

function timed(day: string, startMinute: number, endMinute: number) {
  return {
    startDateTime: dateAtMinute(day, startMinute),
    endDateTime: dateAtMinute(day, endMinute),
  };
}

function accessRole(id: string) {
  if (id === 'arts-weekend') return 'reader';
  if (id === 'planning') return 'writer';
  return 'owner';
}

export function createDemoEvents(date: string): KonaCalendarEvent[] {
  const monday = startOfWeek(date, weekStartsOn);
  const tuesday = addDays(monday, 1);
  const wednesday = addDays(monday, 2);
  const thursday = addDays(monday, 3);
  const friday = addDays(monday, 4);
  const saturday = addDays(monday, 5);
  const sunday = addDays(monday, 6);
  const { blue, teal, violet, amber, rose, green } = eventColors;

  return (
    [
      ...createOccurrences({
        recurringEventId: 'check-in',
        title: 'Team check-in',
        color: teal,
        dates: timed(monday, 570, 615),
        intervalDays: 1,
        count: 5,
      }),
      { id: 'early-walk', title: 'Morning walk', ...timed(monday, 420, 465), color: green },
      {
        id: 'kickoff',
        title: 'Project kickoff',
        ...timed(monday, 540, 600),
        color: blue,
        responseStatus: 'accepted',
      },
      { id: 'lunch', title: 'Lunch with Sam', ...timed(monday, 735, 795), color: amber },
      { id: 'wireframes', title: 'Sketch onboarding screens', ...timed(monday, 840, 930), color: violet },
      {
        id: 'review',
        title: 'Design review',
        ...timed(tuesday, 630, 690),
        color: violet,
        responseStatus: 'needsAction',
      },
      { id: 'interview', title: 'Customer interview', ...timed(tuesday, 810, 855), color: rose },
      { id: 'dinner', title: 'Dinner', ...timed(tuesday, 1170, 1230), color: amber },
      { id: 'copy', title: 'Write release notes', ...timed(wednesday, 630, 705), color: blue },
      {
        id: 'planning',
        title: 'Sprint planning',
        ...timed(wednesday, 720, 810),
        color: teal,
        responseStatus: 'tentative',
      },
      { id: 'swim', title: 'Lap swim', ...timed(wednesday, 945, 990), color: green },
      { id: 'reading', title: 'Reading', ...timed(wednesday, 1260, 1305), color: violet },
      { id: 'prototype', title: 'Prototype review', ...timed(thursday, 645, 705), color: violet },
      { id: 'feedback', title: 'Customer feedback', ...timed(thursday, 780, 840), color: rose },
      { id: 'handoff', title: 'Engineering handoff', ...timed(thursday, 885, 930), color: blue },
      { id: 'retro', title: 'Team retrospective', ...timed(friday, 675, 720), color: teal },
      { id: 'coffee', title: 'Coffee with Jo', ...timed(friday, 840, 885), color: amber },
      { id: 'market', title: 'Farmers market', ...timed(saturday, 600, 675), color: green },
      { id: 'matinee', title: 'Cinema matinee', ...timed(saturday, 840, 945), color: rose },
      { id: 'trail', title: 'Trail walk', ...timed(sunday, 555, 645), color: green },
      { id: 'brunch', title: 'Sunday brunch', ...timed(sunday, 705, 795), color: amber },
      {
        id: 'launch',
        title: 'Launch window',
        startDate: tuesday,
        endDate: addDays(wednesday, 1),
        color: blue,
      },
      {
        id: 'offsite',
        title: 'Team offsite',
        startDate: friday,
        endDate: saturday,
        color: teal,
        responseStatus: 'declined',
      },
      {
        id: 'arts-weekend',
        title: 'Open studios',
        startDate: saturday,
        endDate: addDays(sunday, 1),
        color: violet,
      },
      {
        id: 'research',
        title: 'User research',
        startDate: date,
        endDate: addDays(date, 4),
        color: amber,
      },
      {
        id: 'design-sprint',
        title: 'Design sprint',
        startDate: addDays(date, 2),
        endDate: addDays(date, 9),
        color: violet,
      },
      {
        id: 'usability',
        title: 'Usability testing',
        startDate: addDays(date, 6),
        endDate: addDays(date, 11),
        color: rose,
      },
      {
        id: 'development',
        title: 'Development',
        startDate: addDays(date, 10),
        endDate: addDays(date, 42),
        color: blue,
      },
      {
        id: 'pilot',
        title: 'Pilot program',
        startDate: addDays(date, 32),
        endDate: addDays(date, 72),
        color: teal,
      },
      {
        id: 'rollout',
        title: 'Public rollout',
        startDate: addDays(date, 69),
        endDate: addDays(date, 105),
        color: green,
      },
    ] satisfies KonaCalendarEvent[]
  ).map((event) => {
    // Sample Google calendar copies: invitations, a shared writable calendar,
    // a locked copy, and a read-only subscription alongside personal events.
    const guest = ['kickoff', 'review', 'offsite'].includes(event.id);
    return {
      ...event,
      permissions: googleCalendarEventPermissions({
        accessRole: accessRole(event.id),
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

export function createDemoAreas(date: string): KonaCalendarArea[] {
  const monday = startOfWeek(date, weekStartsOn);
  const tuesday = addDays(monday, 1);

  return [
    {
      id: 'work-projects',
      title: 'Work projects',
      startDateTime: dateAtMinute(monday, 510),
      endDateTime: dateAtMinute(monday, 720),
    },
    {
      id: 'design',
      title: 'Design',
      startDateTime: dateAtMinute(monday, 570),
      endDateTime: dateAtMinute(monday, 630),
      color: '#a66ad3',
    },
    {
      id: 'review-time',
      title: 'Review time',
      startDateTime: dateAtMinute(tuesday, 600),
      endDateTime: dateAtMinute(tuesday, 720),
      color: '#2e9a82',
    },
  ];
}
