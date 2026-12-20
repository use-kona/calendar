import { addDays, formatDateRange } from '@ui-sdk/core/date';
import { PopoverClose, PopoverDescription, PopoverTitle } from '@ui-sdk/react/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip';
import { useState } from 'react';
import type { CSSProperties } from 'react';

import type {
  KonaCalendarEvent,
  KonaCalendarEventPermissions,
  KonaCalendarResponseStatus,
  KonaCalendarTimeFormat,
} from '../src/bundle.js';
import { eventDurationMs, millisecondsPerMinute } from '../src/views/eventDates.js';
import { timeFormatOptions } from '../src/views/timeDisplay.js';
import './EventDetails.css';

type Attendee = {
  name: string;
  initials: string;
  color: string;
  status: 'Going' | 'Maybe';
  organizer?: boolean;
};
type DemoDetails = {
  description: string;
  location?: string;
  meeting?: string;
  attendees?: readonly Attendee[];
};

const team: readonly Attendee[] = [
  { name: 'Alex Morgan', initials: 'AM', color: 'violet', status: 'Going', organizer: true },
  { name: 'Jamie Chen', initials: 'JC', color: 'blue', status: 'Going' },
  { name: 'Sam Rivera', initials: 'SR', color: 'rose', status: 'Going' },
  { name: 'Taylor Kim', initials: 'TK', color: 'amber', status: 'Maybe' },
];

// Illustrative metadata belongs to the demo, separate from the calendar's event model.
// This is a sample meeting address, not a provisioned Google Meet room.
const sampleMeeting = 'https://meet.google.com/abc-defg-hij';
const demoDetails: Readonly<Record<string, DemoDetails>> = {
  retro: {
    description:
      'Reflect on the sprint: what went well, what got in the way, and one thing to improve next time.',
    meeting: sampleMeeting,
    attendees: team,
  },
  'check-in': {
    description: 'A quick round of progress, priorities, and anything the team can help unblock.',
    meeting: sampleMeeting,
    attendees: team,
  },
  kickoff: {
    description: 'Align on the project goals, agree on the first milestones, and make space for questions.',
    meeting: sampleMeeting,
    attendees: team,
  },
  review: {
    description: 'Walk through the latest onboarding designs and collect feedback before the next iteration.',
    meeting: sampleMeeting,
    attendees: team.slice(0, 3),
  },
  planning: {
    description: 'Set a clear sprint goal, review the backlog, and agree on what we can deliver together.',
    meeting: sampleMeeting,
    attendees: team,
  },
  prototype: {
    description: 'Try the interactive prototype together and discuss the details that need another pass.',
    meeting: sampleMeeting,
    attendees: team.slice(0, 3),
  },
  offsite: {
    description:
      'A day away from our desks to reconnect, share ideas, and plan what comes next. Lunch is included.',
    location: 'The Garden Studio · 24 Park Lane',
    attendees: team,
  },
  coffee: {
    description: 'Catch up over a flat white and swap a few ideas.',
    location: 'Sunday Coffee · 12 Market Street',
  },
};

const responseLabels = {
  accepted: 'You’re going',
  tentative: 'You’re a maybe',
  declined: 'You declined',
  needsAction: 'Awaiting your response',
} satisfies Record<KonaCalendarResponseStatus, string>;

const iconPaths = {
  close: 'm6 6 12 12M6 18 18 6',
  calendar: 'M8 3v4m8-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  video: 'm16 9 5-3v12l-5-3M5 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z',
  copy: 'M9 9h11v12H9zM15 5V2H2v13h3',
  check: 'm5 12 4 4L19 6',
  clock: 'M12 8v4l2 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  location: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  arrow: 'M7 17 17 7M7 7h10v10',
} as const;

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      className="demo-info-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

function eventSchedule(event: KonaCalendarEvent, locale: string, timeFormat: KonaCalendarTimeFormat) {
  if ('startDate' in event) {
    return { date: formatDateRange(event.startDate, addDays(event.endDate, -1), locale), time: 'All day' };
  }
  const { startDateTime: start, endDateTime: end } = event;
  const sameDay = start.toDateString() === end.toDateString();
  const date = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(start);
  const options = timeFormatOptions(timeFormat);
  const time = new Intl.DateTimeFormat(
    locale,
    sameDay ? { ...options, timeStyle: 'short' } : { ...options, dateStyle: 'medium', timeStyle: 'short' },
  ).formatRange(start, end);
  const minutes = Math.round(eventDurationMs(event) / millisecondsPerMinute);
  const duration = [
    minutes >= 60 && `${Math.floor(minutes / 60)} hr`,
    minutes % 60 > 0 && `${minutes % 60} min`,
  ]
    .filter(Boolean)
    .join(' ');
  return { date, time: `${time}${duration ? ` · ${duration}` : ''}` };
}

function permissionLabel({ canModify, canDelete, canRespond }: KonaCalendarEventPermissions) {
  if (canModify) return canDelete ? 'You can edit this event' : 'The organizer allows guests to edit';
  if (canRespond) return 'You can respond, but cannot change this event';
  return canDelete ? 'Event details are locked' : 'Read-only calendar';
}

export function EventDetails({
  event,
  locale,
  timeFormat,
}: {
  event: KonaCalendarEvent;
  locale: string;
  timeFormat: KonaCalendarTimeFormat;
}) {
  const details = demoDetails[event.recurringEventId ?? event.id];
  const schedule = eventSchedule(event, locale, timeFormat);
  const [copyStatus, setCopyStatus] = useState('');
  const going = details?.attendees?.filter((person) => person.status === 'Going').length ?? 0;
  const maybe = details?.attendees?.filter((person) => person.status === 'Maybe').length ?? 0;

  async function copyMeeting() {
    if (!details?.meeting) return;
    try {
      await navigator.clipboard.writeText(details.meeting);
      setCopyStatus('Link copied');
    } catch {
      setCopyStatus('Couldn’t copy. Use the meeting link’s context menu.');
    }
  }

  return (
    <div
      className="demo-info-body"
      style={{ '--demo-event-color': event.color ?? '#548af4' } as CSSProperties}
    >
      <header className="demo-info-header">
        <div className="demo-info-calendar">
          <span aria-hidden="true" />
          {details?.attendees ? 'Team calendar' : 'My calendar'}
        </div>
        <PopoverClose className="demo-info-close" aria-label="Close event details">
          <Icon name="close" />
        </PopoverClose>
        <PopoverTitle className="demo-info-title">{event.title}</PopoverTitle>
      </header>
      <div className="demo-info-schedule">
        <Icon name="calendar" />
        <div>
          <PopoverDescription className="demo-info-date">{schedule.date}</PopoverDescription>
          <p className="demo-info-secondary">{schedule.time}</p>
          {event.recurringEventId && <p className="demo-info-secondary">Recurring event</p>}
          {event.permissions && <p className="demo-info-secondary">{permissionLabel(event.permissions)}</p>}
        </div>
      </div>
      {details?.meeting && (
        <section className="demo-info-meeting" aria-label="Video meeting">
          <div className="demo-info-meeting-row">
            <a className="demo-info-join" href={details.meeting} target="_blank" rel="noreferrer">
              <Icon name="video" />
              Join Google Meet
              <Icon name="arrow" />
            </a>
            <span className="demo-info-sample">Demo</span>
            <button
              type="button"
              className="demo-info-copy"
              aria-label="Copy meeting link"
              onClick={copyMeeting}
            >
              <Icon name={copyStatus === 'Link copied' ? 'check' : 'copy'} />
            </button>
          </div>
          <span className="demo-info-copy-status" role="status">
            {copyStatus}
          </span>
        </section>
      )}
      {details?.location && (
        <div className="demo-info-schedule">
          <Icon name="location" />
          <p>{details.location}</p>
        </div>
      )}
      {details?.description && (
        <section className="demo-info-section" aria-label="About this event">
          <h3>About this event</h3>
          <p className="demo-info-secondary">{details.description}</p>
        </section>
      )}
      {details?.attendees && (
        <section className="demo-info-section" aria-label="Attendees">
          <div className="demo-info-section-heading">
            <h3>
              Attendees <span>{details.attendees.length}</span>
            </h3>
            <span className="demo-info-secondary">
              {going} going{maybe > 0 && ` · ${maybe} maybe`}
            </span>
          </div>
          <ul className="demo-info-attendees">
            {details.attendees.map((person) => (
              <li key={person.name}>
                <Tooltip>
                  <TooltipTrigger
                    className="demo-info-attendee"
                    aria-label={`${person.name}${person.organizer ? ' · Organizer' : ''} · ${person.status}`}
                  >
                    <span className="demo-info-avatar" data-color={person.color} aria-hidden="true">
                      {person.initials}
                    </span>
                    <span className="demo-info-attendance" data-status={person.status} aria-hidden="true">
                      <Icon name={person.status === 'Going' ? 'check' : 'clock'} />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="demo-info-tooltip" sideOffset={8}>
                    {person.name}
                    {person.organizer && ' · Organizer'} · {person.status}
                  </TooltipContent>
                </Tooltip>
              </li>
            ))}
          </ul>
        </section>
      )}
      {event.responseStatus && (
        <p className="demo-info-response" data-response={event.responseStatus}>
          {responseLabels[event.responseStatus]}
        </p>
      )}
    </div>
  );
}
