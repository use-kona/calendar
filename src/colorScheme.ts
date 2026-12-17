import type { CSSProperties } from 'react';

type CalendarMode = 'light' | 'dark' | 'auto';

export type KonaCalendarColorScheme =
  | CalendarMode
  | {
      mode?: CalendarMode;
      dayBackgroundColor?: string;
      dayTextColor?: string;
      mutedTextColor?: string;
      weekendBackgroundColor?: string;
      weekendTextColor?: string;
      delimiter?: string;
      primaryColor?: string;
      primaryTextColor?: string;
      nowColor?: string;
      defaultEventBackgroundColor?: string;
      subtleBackgroundColor?: string;
      hoverBackgroundColor?: string;
      selectedBackgroundColor?: string;
      menuBackgroundColor?: string;
      menuBorderColor?: string;
    };

export function calendarStyle(scheme?: KonaCalendarColorScheme): CSSProperties | undefined {
  if (!scheme) return;
  const colors = typeof scheme === 'string' ? { mode: scheme } : scheme;
  return {
    colorScheme: colors.mode === 'auto' ? 'light dark' : colors.mode,
    '--kona-surface': colors.dayBackgroundColor,
    '--kona-text': colors.dayTextColor,
    '--kona-muted': colors.mutedTextColor,
    '--kona-weekend': colors.weekendBackgroundColor,
    '--kona-weekend-text': colors.weekendTextColor,
    '--kona-line': colors.delimiter,
    '--kona-accent': colors.primaryColor,
    '--kona-event-accent': colors.primaryColor,
    '--kona-on-accent': colors.primaryTextColor,
    '--kona-now-color': colors.nowColor,
    '--kona-event-fill': colors.defaultEventBackgroundColor,
    '--kona-subtle': colors.subtleBackgroundColor,
    '--kona-hover': colors.hoverBackgroundColor,
    '--kona-selected': colors.selectedBackgroundColor,
    '--kona-menu': colors.menuBackgroundColor,
    '--kona-menu-line': colors.menuBorderColor,
  } as CSSProperties;
}
