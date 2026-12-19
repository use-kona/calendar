import { createContext, useContext } from 'react';

const english = {
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  calendarDays: 'Calendar days',
  calendarWeeks: 'Calendar weeks',
  calendarMonths: 'Calendar months',
  timeZones: 'Time zones',
  local: 'Local',
  allDay: 'All day',
  plannedTime: (duration: string) => `Planned time: ${duration}`,
  showHoursBefore: (time: string) => `Show hours before ${time}`,
  showHoursAfter: (time: string) => `Show hours after ${time}`,
  hideHoursBefore: (time: string) => `Hide hours before ${time}`,
  hideHoursAfter: (time: string) => `Hide hours after ${time}`,
  showMore: (count: number, formattedCount: string) => `Show ${formattedCount} more`,
  eventsFor: (date: string) => `Events for ${date}`,

  timeline: 'Timeline',
  timelineZoom: 'Timeline zoom',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoomLevels: { days: 'Days', weeks: 'Weeks', months: 'Months', quarters: 'Quarters' },
  quarterColumn: (quarter: number) => `Q${quarter}`,
  week: (week: number) => `W${week}`,
  quarter: (quarter: number, year: number) => `Q${quarter} ${year}`,
  showOnTimeline: (title: string) => `Show ${title} on timeline`,
  showEvent: (title: string) => `Show ${title}`,
  scrollLeft: (title: string) => `Scroll left to ${title}`,
  scrollRight: (title: string) => `Scroll right to ${title}`,

  recurringEvent: 'Recurring event',
  changeRecurring: (title: string) => `Change recurring event: ${title}`,
  deleteRecurring: (title: string) => `Delete recurring event: ${title}`,
  confirmDeleteRecurring: 'Delete recurring event?',
  thisEvent: 'This event only',
  followingEvents: 'This and following events',
  allEvents: 'All events in this series',

  needsAction: 'Awaiting your response',
  tentative: 'Tentatively accepted',
  declined: 'Declined',
  accepted: 'Accepted',
  readOnly: 'You cannot change this event.',
  cannotMoveSelection: 'Selection includes events you cannot move.',
  moveTimed: 'Move with Alt and the arrow keys.',
  moveAllDay: 'Move with Alt and Left or Right.',
  resizeTimedStart: 'Resize start with Alt and Shift and Up or Down.',
  resizeTimedEnd: 'Resize end with Shift and Up or Down.',
  resizeAllDayStart: 'Resize start with Alt and Shift and Left or Right.',
  resizeAllDayEnd: 'Resize end with Shift and Left or Right.',

  dragInstructions:
    'Drag to the calendar, or press Space to pick up. Arrow keys choose a slot, A toggles all day, Enter schedules, and Escape cancels.',
  pointerPickup: (title: string) => `Picked up ${title}. Drop onto the calendar. Escape cancels.`,
  keyboardPickup: (title: string) =>
    `Picked up ${title}. Use arrow keys to choose a slot, A to toggle all day, and Enter to schedule. Escape cancels.`,
  dropTarget: (title: string, date: string) => `${title}, ${date}.`,
  scheduled: (title: string) => `Scheduled ${title}.`,
  canceled: (title: string) => `Canceled scheduling ${title}.`,
};

export type KonaCalendarTranslations = typeof english;

const russian: KonaCalendarTranslations = {
  previousMonth: 'Предыдущий месяц',
  nextMonth: 'Следующий месяц',
  calendarDays: 'Дни календаря',
  calendarWeeks: 'Недели календаря',
  calendarMonths: 'Месяцы календаря',
  timeZones: 'Часовые пояса',
  local: 'Местное',
  allDay: 'Весь день',
  plannedTime: (duration) => `Запланировано: ${duration}`,
  showHoursBefore: (time) => `Показать часы до ${time}`,
  showHoursAfter: (time) => `Показать часы после ${time}`,
  hideHoursBefore: (time) => `Скрыть часы до ${time}`,
  hideHoursAfter: (time) => `Скрыть часы после ${time}`,
  showMore: (_, count) => `Ещё ${count}`,
  eventsFor: (date) => `События на ${date}`,

  timeline: 'Шкала времени',
  timelineZoom: 'Масштаб таймлайна',
  zoomIn: 'Приблизить',
  zoomOut: 'Отдалить',
  zoomLevels: { days: 'Дни', weeks: 'Недели', months: 'Месяцы', quarters: 'Кварталы' },
  quarterColumn: (quarter) => `${quarter} кв.`,
  week: (week) => `Нед. ${week}`,
  quarter: (quarter, year) => `${quarter} кв. ${year}`,
  showOnTimeline: (title) => `Показать «${title}» на шкале времени`,
  showEvent: (title) => `Показать «${title}»`,
  scrollLeft: (title) => `Прокрутить влево к событию «${title}»`,
  scrollRight: (title) => `Прокрутить вправо к событию «${title}»`,

  recurringEvent: 'Повторяющееся событие',
  changeRecurring: (title) => `Изменить повторяющееся событие «${title}»`,
  deleteRecurring: (title) => `Удалить повторяющееся событие «${title}»`,
  confirmDeleteRecurring: 'Удалить повторяющееся событие?',
  thisEvent: 'Только это событие',
  followingEvents: 'Это и все последующие события',
  allEvents: 'Все события серии',

  needsAction: 'Ожидается ваш ответ',
  tentative: 'Под вопросом',
  declined: 'Отклонено',
  accepted: 'Принято',
  readOnly: 'Вы не можете изменить это событие.',
  cannotMoveSelection: 'Среди выбранных событий есть те, которые нельзя перемещать.',
  moveTimed: 'Для перемещения нажмите Alt и клавишу со стрелкой.',
  moveAllDay: 'Для перемещения нажмите Alt и стрелку влево или вправо.',
  resizeTimedStart: 'Чтобы изменить начало, нажмите Alt, Shift и стрелку вверх или вниз.',
  resizeTimedEnd: 'Чтобы изменить конец, нажмите Shift и стрелку вверх или вниз.',
  resizeAllDayStart: 'Чтобы изменить начало, нажмите Alt, Shift и стрелку влево или вправо.',
  resizeAllDayEnd: 'Чтобы изменить конец, нажмите Shift и стрелку влево или вправо.',

  dragInstructions:
    'Перетащите в календарь или нажмите пробел. Стрелками выберите время, клавишей A переключите режим «Весь день». Enter подтверждает, Escape отменяет.',
  pointerPickup: (title) => `Выбрано «${title}». Перетащите в календарь. Для отмены нажмите Escape.`,
  keyboardPickup: (title) =>
    `Выбрано «${title}». Стрелками выберите время, клавишей A переключите режим «Весь день». Enter подтверждает, Escape отменяет.`,
  dropTarget: (title, date) => `«${title}», ${date}.`,
  scheduled: (title) => `Запланировано «${title}».`,
  canceled: (title) => `Планирование «${title}» отменено.`,
};

export function calendarTranslations(locale?: string, overrides?: Partial<KonaCalendarTranslations>) {
  const defaults = locale?.split('-')[0]?.toLowerCase() === 'ru' ? russian : english;
  return overrides ? { ...defaults, ...overrides } : defaults;
}

export const CalendarTextContext = createContext(english);

export function useCalendarText() {
  return useContext(CalendarTextContext);
}
