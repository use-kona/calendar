// A single desktop scrollport lets the browser pin both axes natively.
// Touch needs separate scrollports so a vertical swipe can't change dates.
const splitScroll = 'data-kona-split-scroll';

export function hourViewport(days: HTMLElement) {
  const grid = days.querySelector<HTMLElement>('.kona-scheduler__time-grid');
  if (!grid) return;
  if (days.hasAttribute(splitScroll)) return { scroller: grid, inset: 0, height: grid.clientHeight };

  const inset = days.querySelector<HTMLElement>('.kona-scheduler__day-header')?.offsetHeight ?? 0;
  return { scroller: days, inset, height: days.clientHeight - inset };
}

export function bindDayScroll(days: HTMLElement) {
  const view = days.ownerDocument.defaultView;
  const split = !!view?.matchMedia('(pointer: coarse)').matches;
  days.toggleAttribute(splitScroll, split);
  if (!split || view?.CSS.supports('animation-timeline: --kona-days')) return;

  // Mirror the horizontal offset only on touch browsers without scroll timelines.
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
