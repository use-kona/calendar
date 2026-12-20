import { Button } from '@ui-sdk/react/button';
import { type CSSProperties, useRef } from 'react';

import { KonaCalendarTimelineZoom } from '../CalendarViews.js';
import { useCalendarText } from '../translations.js';

const levels = Object.values(KonaCalendarTimelineZoom).reverse();
const last = levels.length - 1;

interface TimelineZoomProps {
  zoom: KonaCalendarTimelineZoom;
  onPreview: (zoom?: KonaCalendarTimelineZoom) => void;
  onChange: (zoom: KonaCalendarTimelineZoom) => void;
}

export function TimelineZoom({ zoom, onPreview, onChange }: TimelineZoomProps) {
  const text = useCalendarText();
  const index = levels.indexOf(zoom);
  const dragging = useRef(false);
  const label = text.zoomLevels[zoom];

  function cancelDrag() {
    if (!dragging.current) return;
    dragging.current = false;
    onPreview();
  }

  return (
    <div className="kona-scheduler__timeline-zoom" role="group" aria-label={text.timelineZoom}>
      <Button
        aria-label={text.zoomOut}
        title={text.zoomOut}
        disabled={index === 0}
        onClick={() => onChange(levels[index - 1])}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </Button>
      <input
        type="range"
        min={0}
        max={last}
        step={1}
        value={index}
        aria-label={text.timelineZoom}
        aria-valuetext={label}
        style={{ '--kona-zoom-fill': `${(index / last) * 100}%` } as CSSProperties}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          // Explicit pointer capture prevents WebKit from dragging the native range thumb.
          dragging.current = true;
        }}
        onChange={(event) => {
          const next = levels[event.currentTarget.valueAsNumber];
          if (dragging.current) onPreview(next);
          else onChange(next);
        }}
        onPointerUp={(event) => {
          if (!dragging.current || !event.isPrimary) return;
          dragging.current = false;
          onChange(levels[event.currentTarget.valueAsNumber]);
        }}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
      />
      <span aria-hidden="true">{label}</span>
      <Button
        aria-label={text.zoomIn}
        title={text.zoomIn}
        disabled={index === last}
        onClick={() => onChange(levels[index + 1])}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </Button>
    </div>
  );
}
