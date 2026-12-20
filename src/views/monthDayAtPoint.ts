export function monthDayAtPoint(viewport: HTMLElement, x: number, y: number) {
  const bounds = viewport.getBoundingClientRect();
  const header = viewport.querySelector('.kona-scheduler__month-weekdays');
  if (
    x < bounds.left ||
    x >= bounds.right ||
    y < (header?.getBoundingClientRect().bottom ?? bounds.top) ||
    y >= bounds.bottom
  ) {
    return;
  }

  for (const hit of viewport.ownerDocument.elementsFromPoint(x, y)) {
    const cell = hit.closest<HTMLElement>('[data-kona-drop-surface="month"]');
    if (!cell || !viewport.contains(cell)) continue;
    // Spanning cards belong to their first cell but can cover other cells.
    const { left, right } = cell.getBoundingClientRect();
    if (x >= left && x < right) return cell;
  }
}
