import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { server } from './calendarServer.mjs';

const {
  Calendar,
  KonaCalendar,
  DailyView,
  MonthlyView,
  TimelineView,
  CalendarDragProvider,
  useCalendarDraggable,
} = await server.ssrLoadModule('/src/index.ts');

function render(view, props) {
  return renderToStaticMarkup(
    h(KonaCalendar, { date: '2026-12-17', onDateChange() {}, timeFormat: '24-hour', ...props }, view),
  );
}

const day = h(DailyView, { visibleHours: { startMinute: 480, endMinute: 1200 } });

test('Russian locale translates daily controls and regional variants', () => {
  const html = render(day, { locale: 'ru-RU' });
  assert.match(html, /Весь день/);
  assert.match(html, /Показать часы до 08:00/);
  assert.match(html, /Показать часы после 20:00/);
  assert.match(html, /aria-label="Дни календаря"/);
});

test('overrides compose with view locale and stay local to each calendar', () => {
  const html = render(h(DailyView, { ...day.props, locale: 'ru' }), {
    locale: 'en',
    translations: { showHoursBefore: (time) => 'Start ' + time },
  });
  assert.match(html, /Start 08:00/);
  assert.match(html, /Показать часы после 20:00/);
  assert.match(render(day, { locale: 'fr-FR' }), /Show hours before 08:00/);
  assert.match(render(day), /All day/);
});

test('month, timeline and date picker labels follow the locale', () => {
  assert.match(render(h(MonthlyView), { locale: 'ru' }), /aria-label="Недели календаря"/);
  assert.match(render(h(TimelineView), { locale: 'ru' }), /aria-label="Шкала времени"/);
  const picker = renderToStaticMarkup(h(Calendar, { locale: 'ru' }));
  assert.match(picker, /aria-label="Предыдущий месяц"/);
  assert.match(picker, /aria-label="Следующий месяц"/);
});

test('draggable sources use the provider language', () => {
  function Source() {
    const { dragProps } = useCalendarDraggable({ id: 'item', title: 'Review' });
    return h('button', dragProps);
  }
  const html = renderToStaticMarkup(h(CalendarDragProvider, { locale: 'ru' }, h(Source)));
  assert.match(html, /aria-description="Перетащите/);
});

test('recurring deletion offers translated scopes and preserves the event title', async () => {
  const { RecurrenceScopePicker } = await server.ssrLoadModule('/src/views/RecurrenceScopePicker.tsx');
  const { CalendarTextContext, calendarTranslations } = await server.ssrLoadModule('/src/translations.ts');
  const event = { id: 'one', title: 'Review', startDate: '2026-12-17', endDate: '2026-12-18' };
  const html = renderToStaticMarkup(
    h(
      CalendarTextContext.Provider,
      { value: calendarTranslations('ru') },
      h(RecurrenceScopePicker, { event, action: 'Delete', scopes: ['this', 'following'] }),
    ),
  );
  assert.match(html, /Удалить повторяющееся событие «Review»/);
  assert.match(html, /Только это событие/);
  assert.match(html, /Это и все последующие события/);
  assert.doesNotMatch(html, /Все события серии/);
});
