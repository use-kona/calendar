import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { server } from './calendarServer.mjs';

const { Calendar, KonaCalendar, DailyView, MonthlyView, TimelineView } =
  await server.ssrLoadModule('/src/index.ts');

function render(view, colorScheme) {
  return renderToStaticMarkup(
    h(KonaCalendar, { date: '2026-12-17', onDateChange() {}, colorScheme }, h(view)),
  );
}

test('scheduler views and picker scope custom colors to their own roots', () => {
  const scheme = {
    mode: 'dark',
    dayBackgroundColor: '#1f292d',
    primaryColor: 'var(--brand)',
    delimiter: '#080b0c',
  };
  const views = [DailyView, MonthlyView, TimelineView].map((view) => render(view, scheme));
  for (const html of [...views, renderToStaticMarkup(h(Calendar, { colorScheme: scheme }))]) {
    assert.match(html, /color-scheme:dark/);
    assert.match(html, /--kona-surface:#1f292d/);
    assert.match(html, /--kona-accent:var\(--brand\)/);
    assert.match(html, /--kona-line:#080b0c/);
  }
  assert.doesNotMatch(render(DailyView), /color-scheme:|--kona-surface:/);
});

test('standalone schemes work without an app theme', () => {
  assert.match(render(DailyView, 'light'), /color-scheme:light/);
  assert.match(render(MonthlyView, 'dark'), /color-scheme:dark/);
  assert.match(render(TimelineView, 'auto'), /color-scheme:light dark/);
});
