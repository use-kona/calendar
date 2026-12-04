export function dayCellAtPoint(viewport: HTMLElement, x: number, y: number) {
  const doc = viewport.ownerDocument;
  const hit = doc.elementFromPoint(x, y);
  if (!hit || !viewport.contains(hit)) return;
  const cell = hit.closest<HTMLElement>('[data-kona-drop-day]');
  if (cell) return cell;
  // All-day bars span the date cells beneath them.
  if (hit.closest('.kona-week-calendar__all-day-events')) {
    return doc.elementsFromPoint(x, y).find((el): el is HTMLElement =>
      el.matches('[data-kona-drop-surface="all-day"]') && viewport.contains(el));
  }
}
