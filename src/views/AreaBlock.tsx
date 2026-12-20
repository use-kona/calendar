import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import type { KonaCalendarDaysViewProps } from '../KonaCalendar.js';
import { useCalendarText } from '../translations.js';
import type { ResizeEdge } from './eventDates.js';
import { openContextMenuWithKeyboard } from './openContextMenuWithKeyboard.js';
import { type AreaEditingProps, useAreaEditing } from './useAreaEditing.js';

interface AreaBlockProps
  extends AreaEditingProps, Pick<KonaCalendarDaysViewProps, 'renderArea' | 'renderAreaContextMenu'> {
  preview: boolean;
  hidden: boolean;
  description: string;
  style: CSSProperties;
  tabbable: boolean;
}

export function AreaBlock(props: AreaBlockProps) {
  const {
    area,
    preview,
    hidden,
    edges,
    onAreaSelect,
    onAreaChange,
    description,
    style,
    tabbable,
    renderArea,
    renderAreaContextMenu,
  } = props;
  const text = useCalendarText();
  const { editWithKeyboard, startDrag } = useAreaEditing(props);
  const instructions = onAreaChange
    ? [text.moveTimed, edges.resizeStart && text.resizeTimedStart, edges.resizeEnd && text.resizeTimedEnd]
        .filter(Boolean)
        .join(' ')
    : undefined;

  const stripeRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const showLabel = !hidden && (preview || hovered || focused);

  useLayoutEffect(() => {
    if (!showLabel) return;
    const stripe = stripeRef.current;
    const label = labelRef.current;
    const viewport = stripe?.closest<HTMLElement>('.kona-scheduler__days');
    const header = viewport?.querySelector('.kona-scheduler__day-header');
    const hours = viewport?.querySelector('.kona-scheduler__hours');
    const ownerWindow = viewport?.ownerDocument.defaultView;
    if (!stripe || !label || !viewport || !header || !hours || !ownerWindow) return;
    const root = viewport.ownerDocument.documentElement;

    const placeLabel = () => {
      const viewportRect = viewport.getBoundingClientRect();
      const stripeRect = stripe.getBoundingClientRect();
      const viewportLeft = viewportRect.left + viewport.clientLeft;
      const viewportTop = viewportRect.top + viewport.clientTop;
      const left = Math.max(0, viewportLeft, hours.getBoundingClientRect().right);
      const top = Math.max(0, viewportTop, header.getBoundingClientRect().bottom);
      const right = Math.min(root.clientWidth, viewportLeft + viewport.clientWidth);
      const bottom = Math.min(root.clientHeight, viewportTop + viewport.clientHeight);
      const visible =
        stripeRect.right > left &&
        stripeRect.left < right &&
        stripeRect.bottom > top &&
        stripeRect.top < bottom;
      if (!visible || left >= right || top >= bottom) {
        label.style.visibility = 'hidden';
        return;
      }

      label.style.setProperty('--kona-area-label-max-width', `${right - left}px`);
      label.style.maxHeight = `${bottom - top}px`;
      const { width, height } = label.getBoundingClientRect();
      const labelStart = onAreaChange || onAreaSelect ? stripeRect.right + 4 : stripeRect.left;
      const x = Math.max(left, Math.min(labelStart, right - width));
      const y = Math.max(top, Math.min(stripeRect.top, bottom - height));
      label.style.left = `${x - stripeRect.left}px`;
      label.style.top = `${y - stripeRect.top}px`;
      label.style.visibility = 'visible';
    };

    const dismissLabel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHovered(false);
        setFocused(false);
      }
    };

    placeLabel();

    const observer = new ownerWindow.ResizeObserver(placeLabel);
    for (const element of [viewport, header, stripe, label]) observer.observe(element);
    ownerWindow.addEventListener('scroll', placeLabel, { capture: true, passive: true });
    ownerWindow.addEventListener('resize', placeLabel);
    ownerWindow.addEventListener('keydown', dismissLabel);

    return () => {
      observer.disconnect();
      ownerWindow.removeEventListener('scroll', placeLabel, true);
      ownerWindow.removeEventListener('resize', placeLabel);
      ownerWindow.removeEventListener('keydown', dismissLabel);
    };
  }, [showLabel, style, onAreaChange, onAreaSelect]);

  function resizeHandle(edge: ResizeEdge) {
    return (
      <span
        className="kona-scheduler__resize-handle"
        data-kona-resize-edge={edge}
        aria-hidden="true"
        onPointerDown={(press) => startDrag(press, edge)}
      />
    );
  }

  const stripeRole = onAreaChange ? 'group' : 'img';
  const stripe = (
    <div
      className="kona-scheduler__area"
      ref={stripeRef}
      style={style}
      hidden={hidden}
      inert={preview}
      data-kona-area={preview ? undefined : area.id}
      data-kona-area-preview={preview ? '' : undefined}
      data-draggable={onAreaChange ? '' : undefined}
      role={onAreaSelect ? 'button' : stripeRole}
      aria-description={instructions}
      aria-label={description}
      aria-keyshortcuts={renderAreaContextMenu ? 'Shift+F10' : undefined}
      onPointerDown={(press) => startDrag(press)}
      onClick={
        onAreaSelect &&
        ((click) => {
          click.stopPropagation();
          onAreaSelect(area, click.currentTarget);
        })
      }
      onKeyDown={(key) => {
        if (renderAreaContextMenu && openContextMenuWithKeyboard(key)) return;
        if (onAreaSelect && (key.key === 'Enter' || key.key === ' ')) {
          key.preventDefault();
          key.stopPropagation();
          if (!key.repeat) onAreaSelect(area, key.currentTarget);
          return;
        }
        editWithKeyboard(key);
      }}
      tabIndex={tabbable ? 0 : -1}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch' && event.buttons === 0) setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
    >
      {onAreaChange && edges.resizeStart && resizeHandle('start')}
      {onAreaChange && edges.resizeEnd && resizeHandle('end')}
      {showLabel && (
        <span className="kona-scheduler__area-label" ref={labelRef} aria-hidden="true">
          {area.title}
          {preview && <small>{props.formatEventTime(area)}</small>}
        </span>
      )}
    </div>
  );
  const rendered = renderArea ? renderArea(area, stripe) : stripe;
  return renderAreaContextMenu && !preview ? renderAreaContextMenu(area, rendered) : rendered;
}
