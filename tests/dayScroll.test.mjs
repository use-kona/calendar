import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server } from './calendarServer.mjs';

const { bindDayScroll } = await server.ssrLoadModule('/src/views/dayScroll.ts');

function viewport(timeline, touch = true) {
  const labels = Array.from({ length: 3 }, () => ({
    style: {
      removeProperty(key) {
        delete this[key];
      },
    },
  }));
  const days = Object.assign(new EventTarget(), {
    ownerDocument: {
      defaultView: {
        CSS: { supports: () => timeline },
        matchMedia: (query) => ({ matches: touch && query === '(pointer: coarse)' }),
      },
    },
    toggleAttribute(name, value) {
      this[name] = value;
    },
    hasAttribute(name) {
      return !!this[name];
    },
    scrollLeft: 3200,
    querySelectorAll: () => labels,
  });
  return { days, labels };
}

test('desktop relies on sticky labels even without scroll timelines', () => {
  const { days, labels } = viewport(false, false);
  bindDayScroll(days);
  assert.equal(days.hasAttribute('data-kona-split-scroll'), false);
  days.scrollLeft += 20.5;
  days.dispatchEvent(new Event('scroll'));
  for (const label of labels) assert.equal(label.style.transform, undefined);
});

test('native scroll timelines keep control of the hour labels when available', () => {
  const { days, labels } = viewport(true);
  bindDayScroll(days);
  assert.equal(days.hasAttribute('data-kona-split-scroll'), true);
  days.dispatchEvent(new Event('scroll'));
  for (const label of labels) assert.equal(label.style.transform, undefined);
});

test('without scroll timelines the gutter and both hour buttons follow the date offset', () => {
  const { days, labels } = viewport(false);
  const dispose = bindDayScroll(days);
  for (const label of labels) assert.equal(label.style.transform, 'translateX(3200px)');
  days.scrollLeft = 3360;
  days.dispatchEvent(new Event('scroll'));
  for (const label of labels) assert.equal(label.style.transform, 'translateX(3360px)');
  dispose();
  days.dispatchEvent(new Event('scroll'));
  for (const label of labels) assert.equal(label.style.transform, undefined);
});

test('keyboard navigation scrolls hours independently from the focused date strip', async () => {
  const { bindDateNavigation } = await server.ssrLoadModule('/src/views/bindDateNavigation.ts');
  const { days } = viewport(true);
  const hours = {
    clientHeight: 500,
    scrollHeight: 1200,
    scrollTop: 0,
    scrollBy({ top }) {
      this.scrollTop += top;
    },
  };
  bindDayScroll(days);
  days.querySelector = (selector) => selector === '.kona-scheduler__time-grid' ? hours : null;
  days.scrollTo = ({ left }) => { days.scrollLeft = left; };
  const dispose = bindDateNavigation(days, true, () => 100, () => {});
  function press(key) {
    days.dispatchEvent(Object.assign(new Event('keydown'), { key }));
  }
  press('PageDown');
  assert.equal(hours.scrollTop, 500);
  assert.equal(days.scrollLeft, 3200);
  press('ArrowRight');
  assert.equal(days.scrollLeft, 3300);
  assert.equal(hours.scrollTop, 500);
  press('ArrowUp');
  assert.ok(hours.scrollTop < 500);
  assert.equal(days.scrollLeft, 3300);
  dispose();
});

test('desktop paging skips the sticky header and date navigation preserves the hour', async () => {
  const { bindDateNavigation } = await server.ssrLoadModule('/src/views/bindDateNavigation.ts');
  const { days } = viewport(true, false);
  Object.assign(days, {
    clientHeight: 590,
    scrollTop: 100,
    querySelector: (selector) => selector === '.kona-scheduler__day-header' ? { offsetHeight: 90 } : {},
    scrollBy({ top }) {
      this.scrollTop += top;
    },
    scrollTo({ left }) {
      this.scrollLeft = left;
    },
  });
  bindDayScroll(days);
  const dispose = bindDateNavigation(days, true, () => 100, () => {});
  days.dispatchEvent(Object.assign(new Event('keydown'), { key: 'PageDown' }));
  assert.equal(days.scrollTop, 600);
  days.dispatchEvent(Object.assign(new Event('keydown'), { key: 'ArrowRight' }));
  assert.equal(days.scrollLeft, 3300);
  assert.equal(days.scrollTop, 600);
  dispose();
});
