import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import type { KonaCalendarVisibleHours } from '../KonaCalendar.js';
import { dateAtMinute } from './eventDates.js';
import type { createTimeZoneClocks } from './timeDisplay.js';
import { minuteAtPoint } from './timeGrid.js';

interface TimeGutterProps {
  day: string;
  hours: KonaCalendarVisibleHours;
  localClock: Intl.DateTimeFormat;
  zoneClocks: ReturnType<typeof createTimeZoneClocks>;
  children: ReactNode;
}

export function TimeGutter({ day, hours, localClock, zoneClocks, children }: TimeGutterProps) {
  const gutter = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number }>(undefined);
  const [minute, setMinute] = useState<number>();
  const visible = minute !== undefined;
  const hintClocks = useMemo(
    () =>
      [{ name: 'local', label: 'Local', clock: localClock }, ...zoneClocks].map(({ name, label, clock }) => ({
        name,
        label,
        clock,
        offset: new Intl.DateTimeFormat('en', {
          timeZone: clock.resolvedOptions().timeZone,
          timeZoneName: 'shortOffset',
        }),
      })),
    [localClock, zoneClocks],
  );

  function dismiss() {
    pointer.current = undefined;
    setMinute(undefined);
  }

  function placeHint() {
    const element = gutter.current;
    const point = pointer.current;
    if (!element || !point) return;
    const rect = element.getBoundingClientRect();
    const hoveredMinute = Math.floor(minuteAtPoint(point.y, rect, hours));
    if (hoveredMinute < hours.startMinute || hoveredMinute >= hours.endMinute) return dismiss();
    element.style.setProperty('--kona-time-cursor-y', `${point.y - rect.top}px`);
    setMinute(hoveredMinute);

    const label = hint.current;
    const viewport = element.closest('.kona-scheduler__days');
    if (!label || !viewport) return;
    const bottom = Math.min(
      viewport.getBoundingClientRect().bottom,
      element.ownerDocument.documentElement.clientHeight,
    );
    label.toggleAttribute('data-above', point.y + 1 + label.offsetHeight > bottom);
  }

  function hover(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || event.buttons) return dismiss();
    pointer.current = { x: event.clientX, y: event.clientY };
    placeHint();
  }

  useLayoutEffect(() => {
    const element = gutter.current;
    const label = hint.current;
    const win = element?.ownerDocument.defaultView;
    if (!visible || !element || !label || !win) return;

    const update = () => {
      const point = pointer.current;
      if (point && !element.contains(element.ownerDocument.elementFromPoint(point.x, point.y)))
        return dismiss();
      placeHint();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    update();

    const observer = new win.ResizeObserver(update);
    observer.observe(element);
    observer.observe(label);
    win.addEventListener('scroll', update, { capture: true, passive: true });
    win.addEventListener('blur', dismiss);
    win.addEventListener('keydown', escape);

    return () => {
      observer.disconnect();
      win.removeEventListener('scroll', update, true);
      win.removeEventListener('blur', dismiss);
      win.removeEventListener('keydown', escape);
    };
  }, [visible, hours.startMinute, hours.endMinute]);

  const instant = visible ? dateAtMinute(day, minute) : undefined;
  return (
    <div
      ref={gutter}
      className="kona-scheduler__hours"
      data-kona-time-cursor={visible ? '' : undefined}
      aria-hidden="true"
      onPointerEnter={hover}
      onPointerMove={hover}
      onPointerLeave={dismiss}
      onPointerDown={dismiss}
      onPointerCancel={dismiss}
    >
      {children}
      {instant && (
        <div ref={hint} className="kona-scheduler__time-hint">
          {hintClocks.map(({ name, label, clock, offset }) => {
            const utcOffset = offset
              .formatToParts(instant)
              .find((part) => part.type === 'timeZoneName')
              ?.value.replace(/^GMT/, 'UTC');
            return (
              <Fragment key={name}>
                <span dir="auto">
                  {label} <bdi className="kona-scheduler__utc-offset">{utcOffset}</bdi>
                </span>
                <strong>{clock.format(instant)}</strong>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
