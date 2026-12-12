// The time grid scrolls vertically, so its sticky children can't follow the
// outer date scroller. Mirror the CSS scroll timeline where it isn't supported.
export function bindHourLabels(days: HTMLElement) {
  if (days.ownerDocument.defaultView?.CSS.supports('animation-timeline: --kona-days')) return;

  const labels = days.querySelectorAll<HTMLElement>('.kona-scheduler__hours, .kona-scheduler__hours-toggle');
  function pin() {
    const offset = days.scrollLeft;
    labels.forEach((element) => {
      element.style.transform = `translateX(${offset}px)`;
    });
  }

  pin();
  days.addEventListener('scroll', pin, { passive: true });
  return () => {
    days.removeEventListener('scroll', pin);
    labels.forEach((element) => element.style.removeProperty('transform'));
  };
}
