export function dayCellAtPoint(viewport: HTMLElement, hit: Element, x: number, y: number) {
  const doc = viewport.ownerDocument;
  const cell = hit.closest<HTMLElement>('[data-kona-drop-day]');
  if (cell) return cell;
  // All-day bars span the date cells beneath them.
  if (hit.closest('.kona-scheduler__all-day-events, .kona-scheduler__timeline-bars')) {
    return doc
      .elementsFromPoint(x, y)
      .find(
        (el): el is HTMLElement => el.matches('[data-kona-drop-surface="all-day"]') && viewport.contains(el),
      );
  }
}
