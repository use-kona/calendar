import { addDays, daysBetween, startOfWeek } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';

const firstDate = '0001-01-01';
const lastDate = '9999-12-31';

export function createDatePeriods(unit: 'day' | 'workday' | 'week', weekStartsOn: number) {
  const epoch = startOfWeek('2000-01-03', weekStartsOn);
  const firstOffset = daysBetween(epoch, firstDate);
  const lastOffset = daysBetween(epoch, lastDate);

  function indexOf(date: ISODate) {
    const days = daysBetween(epoch, date);
    const week = Math.floor(days / 7);
    if (unit === 'week') return week;
    if (unit === 'workday') return week * 5 + Math.min(days - week * 7, 4);
    return days;
  }

  function dayOffset(index: number, dayOfWeek: number) {
    if (unit === 'week') return index * 7 + dayOfWeek;
    if (unit === 'workday') return index + Math.floor(index / 5) * 2;
    return index;
  }

  function dayAt(index: number, dayOfWeek = 0) {
    return addDays(epoch, dayOffset(index, dayOfWeek));
  }

  function indexAtOrAfter(date: ISODate) {
    const index = indexOf(date);
    return dayAt(index) < date ? index + 1 : index;
  }

  function hasDay(index: number, dayOfWeek: number) {
    const offset = dayOffset(index, dayOfWeek);
    return offset >= firstOffset && offset <= lastOffset;
  }

  const initialIndex = indexOf(firstDate);
  const firstIndex = unit === 'workday' && dayOffset(initialIndex, 0) < firstOffset
    ? initialIndex + 1 : initialIndex;
  const lastIndex = indexOf(lastDate);

  return { indexOf, indexAtOrAfter, dayAt, firstIndex, lastIndex, hasDay };
}
