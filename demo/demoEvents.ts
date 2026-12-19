import { addDays, startOfWeek } from '@ui-sdk/core/date';
import {
  googleCalendarEventPermissions,
  type KonaCalendarArea,
  type KonaCalendarEvent,
  type KonaCalendarEventDates,
} from '../src/bundle.js';
import { dateAtMinute } from '../src/views/eventDates.js';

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

// The demo supplies occurrences in the same shape as a calendar provider.
export function createOccurrences(
  recurringEventId: string,
  title: string,
  dates: KonaCalendarEventDates,
  intervalDays: number,
  count: number,
  color: string,
): KonaCalendarEvent[] {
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
    const durationMs = dates.endDateTime.getTime() - dates.startDateTime.getTime();
    return { ...event, startDateTime, endDateTime: new Date(startDateTime.getTime() + durationMs) };
  });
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

  function timed(
    id: string,
    title: string,
    day: string,
    startMinute: number,
    endMinute: number,
    color: string,
    responseStatus?: KonaCalendarEvent['responseStatus'],
  ): KonaCalendarEvent {
    return {
      id,
      title,
      startDateTime: dateAtMinute(day, startMinute),
      endDateTime: dateAtMinute(day, endMinute),
      color,
      responseStatus,
    };
  }

  return (
    [
      ...createOccurrences(
        'check-in',
        'Team check-in',
        {
          startDateTime: dateAtMinute(monday, 570),
          endDateTime: dateAtMinute(monday, 615),
        },
        1,
        5,
        teal,
      ),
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
