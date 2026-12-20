import { toISODate } from '@ui-sdk/core/date';
import { Button } from '@ui-sdk/react/button';
import { type FormEvent, useLayoutEffect, useRef } from 'react';

import type { KonaCalendarArea } from '../src/bundle.js';
import { eventColors } from './demoEvents.js';

interface AreaEditorProps {
  area: KonaCalendarArea;
  onSave: (area: KonaCalendarArea) => void;
  onClose: () => void;
}

function localTime(date: Date) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${toISODate(date)}T${hours}:${minutes}`;
}

export function AreaEditor({ area, onSave, onClose }: AreaEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title')).trim();
    const color = String(fields.get('color'));
    const startDateTime = new Date(String(fields.get('start')));
    const endDateTime = new Date(String(fields.get('end')));
    if (endDateTime <= startDateTime) {
      end.current?.setCustomValidity('Choose an end after the start.');
      end.current?.reportValidity();
      return;
    }

    onSave({ ...area, title, color, startDateTime, endDateTime });
    dialog.current?.close();
  }

  return (
    <dialog className="demo-dialog" ref={dialog} aria-labelledby="edit-area-title" onClose={onClose}>
      <form onSubmit={save} onInput={() => end.current?.setCustomValidity('')}>
        <h2 id="edit-area-title">Edit area</h2>
        <label>
          Area title
          <input name="title" defaultValue={area.title} required pattern=".*\S.*" />
        </label>
        <label>
          Start
          <input type="datetime-local" name="start" defaultValue={localTime(area.startDateTime)} required />
        </label>
        <label>
          End
          <input
            ref={end}
            type="datetime-local"
            name="end"
            defaultValue={localTime(area.endDateTime)}
            required
          />
        </label>
        <label>
          Color
          <input type="color" name="color" defaultValue={area.color ?? eventColors.blue} />
        </label>
        <div className="demo-event-actions">
          <Button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button type="submit">Save area</Button>
        </div>
      </form>
    </dialog>
  );
}
