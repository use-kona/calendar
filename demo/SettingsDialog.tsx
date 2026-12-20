import { Button } from '@ui-sdk/react/button';
import { type FormEvent, useLayoutEffect, useRef, useState } from 'react';

import type { KonaCalendarTimeFormat, KonaCalendarVisibleHours } from '../src/bundle.js';
import { minutesPerDay } from '../src/views/eventDates.js';
import { createTimeZoneClocks, timeZoneLabel } from '../src/views/timeDisplay.js';
import { validVisibleHours } from '../src/views/timeGrid.js';

const calendarSettingsKey = 'kona-calendar-demo-hours';
const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export const timeZoneColumnLabels: Readonly<Record<string, string>> = { 'Europe/Moscow': 'MSK' };
const timeZoneOptions = [
  'UTC',
  ...(Intl.supportedValuesOf?.('timeZone') ?? [
    'America/Los_Angeles',
    'America/New_York',
    'Asia/Kolkata',
    'Asia/Tokyo',
    'Australia/Sydney',
    'Europe/London',
    'Europe/Madrid',
    'Europe/Moscow',
  ]),
]
  .filter((zone) => zone !== localTimeZone)
  .map((zone) => ({
    zone,
    label: zone === 'UTC' ? zone : `${timeZoneLabel(zone)} (${zone.split('/')[0]})`,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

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

export function readCalendarSettings(): CalendarSettings {
  try {
    const saved: Partial<CalendarSettings> | null = JSON.parse(
      localStorage.getItem(calendarSettingsKey) ?? 'null',
    );
    if (saved) {
      return {
        enabled: typeof saved.enabled === 'boolean' ? saved.enabled : defaultCalendarSettings.enabled,
        hours: saved.hours && validVisibleHours(saved.hours) ? saved.hours : defaultCalendarSettings.hours,
        timeFormat: saved.timeFormat === '12-hour' ? '12-hour' : defaultCalendarSettings.timeFormat,
        timeZones: Array.isArray(saved.timeZones)
          ? createTimeZoneClocks(
              undefined,
              undefined,
              saved.timeZones.filter((zone) => typeof zone === 'string'),
            ).map(({ name }) => name)
          : defaultCalendarSettings.timeZones,
      };
    }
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

interface SettingsDialogProps {
  settings: CalendarSettings;
  onSave: (settings: CalendarSettings) => void;
  onClose: () => void;
}

export function SettingsDialog({ settings, onSave, onClose }: SettingsDialogProps) {
  const { timeFormat } = settings;
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const [draftTimeZones, setDraftTimeZones] = useState<string[]>(settings.timeZones);
  const [pendingTimeZone, setPendingTimeZone] = useState('');
  const [hoursError, setHoursError] = useState('');

  useLayoutEffect(() => {
    settingsDialog.current?.showModal();
  }, []);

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
    onSave(nextSettings);
    try {
      localStorage.setItem(calendarSettingsKey, JSON.stringify(nextSettings));
    } catch {
      // The settings still apply for the current session.
    }
    settingsDialog.current?.close();
  }

  return (
    <dialog
      className="demo-dialog"
      ref={settingsDialog}
      onClose={onClose}
      aria-labelledby="demo-settings-title"
    >
      <form onSubmit={saveSettings} onInput={() => setHoursError('')}>
        <h2 id="demo-settings-title">Calendar settings</h2>
        <label className="demo-settings-toggle">
          <input name="collapseOutsideHours" type="checkbox" defaultChecked={settings.enabled} />
          Collapse hours outside the visible range
        </label>
        <div className="demo-visible-hours">
          <label>
            Visible from
            <input
              name="visibleStart"
              type="time"
              defaultValue={timeInputValue(settings.hours.startMinute)}
              required
            />
          </label>
          <label>
            Visible until
            <input
              name="visibleEnd"
              type="time"
              defaultValue={timeInputValue(settings.hours.endMinute)}
              required
            />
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
                  <Button
                    type="button"
                    aria-label={`Remove ${timeZoneLabel(zone)}`}
                    onClick={() => {
                      setDraftTimeZones((current) => current.filter((entry) => entry !== zone));
                    }}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="demo-time-zone-picker">
            <select
              aria-label="Time zone to add"
              value={pendingTimeZone}
              onChange={(event) => setPendingTimeZone(event.target.value)}
            >
              <option value="">Choose a time zone</option>
              {timeZoneOptions
                .filter(({ zone }) => !draftTimeZones.includes(zone))
                .map(({ zone, label }) => (
                  <option key={zone} value={zone}>
                    {label}
                  </option>
                ))}
            </select>
            <Button
              type="button"
              disabled={!pendingTimeZone}
              onClick={() => {
                setDraftTimeZones((current) => [...current, pendingTimeZone]);
                setPendingTimeZone('');
              }}
            >
              Add
            </Button>
          </div>
        </fieldset>
        <div className="demo-event-actions">
          <Button type="button" onClick={() => settingsDialog.current?.close()}>
            Cancel
          </Button>
          <Button type="submit">Save settings</Button>
        </div>
      </form>
    </dialog>
  );
}
