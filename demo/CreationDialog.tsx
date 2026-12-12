import { Button } from '@ui-sdk/react/button';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { KonaCalendarAreaDates, KonaCalendarEventDates } from '../src/bundle.js';

function positionCreationDialog(dialog: HTMLDialogElement) {
  const previews = dialog.parentElement?.querySelectorAll('[data-kona-create-preview]') ?? [];
  const ranges = Array.from(previews, (preview) => preview.getBoundingClientRect());
  const { left, top, width, height } = dialog.getBoundingClientRect();
  const { clientWidth, clientHeight } = dialog.ownerDocument.documentElement;
  const inset = 16;
  const columns = [
    { x: left, left: 'auto', right: 'auto' },
    { x: inset, left: `${inset}px`, right: 'auto' },
    { x: clientWidth - width - inset, left: 'auto', right: `${inset}px` },
  ];
  const rows = [
    { y: top, top: 'auto', bottom: 'auto' },
    { y: inset, top: `${inset}px`, bottom: 'auto' },
    { y: clientHeight - height - inset, top: 'auto', bottom: `${inset}px` },
  ];
  let leastOverlap = Infinity;
  for (const row of rows) {
    for (const column of columns) {
      const overlap = ranges.reduce((area, range) => {
        const overlapWidth = Math.min(column.x + width, range.right) - Math.max(column.x, range.left);
        const overlapHeight = Math.min(row.y + height, range.bottom) - Math.max(row.y, range.top);
        return area + Math.max(0, overlapWidth) * Math.max(0, overlapHeight);
      }, 0);
      if (overlap >= leastOverlap) continue;
      leastOverlap = overlap;
      dialog.style.margin = `${row.top} ${column.right} ${row.bottom} ${column.left}`;
      if (overlap === 0) return;
    }
  }
}

export type CreationDraft =
  | { kind: 'event'; dates: KonaCalendarEventDates }
  | { kind: 'area'; dates: KonaCalendarAreaDates };

interface CreationDialogProps {
  draft: CreationDraft;
  rangeLabel: string;
  onSave: (title: string, repeat: string, count: number) => void;
  onClose: () => void;
}

export function CreationDialog({ draft, rangeLabel, onSave, onClose }: CreationDialogProps) {
  const [repeat, setRepeat] = useState('once');
  const draftDates = draft.dates;
  const creationDialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = creationDialog.current;
    if (!dialog) return;
    dialog.style.margin = '';
    dialog.showModal();
    positionCreationDialog(dialog);
  }, [draftDates]);

  function saveDraft(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    const fields = new FormData(submission.currentTarget);
    const title = String(fields.get('title') ?? '').trim();
    if (!title) return;

    onSave(title, repeat, Number(fields.get('count')));
    closeCreationDialog();
  }

  function closeCreationDialog() {
    creationDialog.current?.close();
    onClose();
  }

  return (
    <dialog
      className="demo-dialog"
      ref={creationDialog}
      aria-labelledby="demo-event-title"
      aria-describedby="demo-event-range"
      onCancel={(event) => {
        event.preventDefault();
        closeCreationDialog();
      }}
    >
      <form onSubmit={saveDraft}>
        <h2 id="demo-event-title">New {draft.kind}</h2>
        <p id="demo-event-range">{rangeLabel}</p>
        <label>
          {draft.kind === 'area' ? 'Area title' : 'Event title'}
          <input name="title" required pattern=".*\S.*" />
        </label>
        {draft.kind === 'event' && (
          <label>
            Repeat
            <select value={repeat} onChange={(event) => setRepeat(event.target.value)}>
              <option value="once">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        )}
        {draft.kind === 'event' && repeat !== 'once' && (
          <label>
            Number of occurrences
            <input type="number" name="count" min="2" max="365" defaultValue="4" required />
          </label>
        )}
        <div className="demo-event-actions">
          <Button type="button" onClick={closeCreationDialog}>
            Cancel
          </Button>
          <Button type="submit">Save {draft.kind}</Button>
        </div>
      </form>
    </dialog>
  );
}
