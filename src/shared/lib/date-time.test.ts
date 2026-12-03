import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateTime,
  parseCalendarDate,
  formatCalendarDate,
  calendarDateIssue,
  maskCalendarDate,
} from './date-time';
import { sessionTimeLabel, signInLabel } from '@/features/users/user-format';

describe('application timestamp format', () => {
  it('shows seconds and uses the same Moscow timestamp in directories, profiles, sessions and activity', () => {
    const value = '2026-11-16T10:04:05Z';
    expect(formatDateTime(value)).toContain('13:04:05');
    expect(sessionTimeLabel(value)).toBe(formatDateTime(value));
    expect(signInLabel(value)).toBe(formatDateTime(value));
  });
  it('handles missing and invalid dates without losing the page', () => {
    expect(signInLabel(null)).toBe('Нет входов');
    expect(formatDateTime('invalid')).toBe('—');
  });
  it('uses the same Moscow calendar day for date-only headings', () => {
    expect(formatDate('2026-11-15T23:04:05Z')).toBe('16 ноября 2026 г.');
  });
});

describe('Russian calendar dates without time-zone conversion', () => {
  it.each([
    ['01.01.1990', '1990-01-01'],
    ['29.02.2024', '2024-02-29'],
    ['31.12.2099', '2099-12-31'],
  ])('round trips %s', (display, iso) => {
    expect(parseCalendarDate(display)).toBe(iso);
    expect(formatCalendarDate(iso)).toBe(display);
  });
  it.each([
    '29.02.2025',
    '31.04.2026',
    '00.12.2026',
    '12.00.2026',
    '01.01.0000',
    '2026-01-01',
    '1.1.2026',
  ])('rejects an invalid or non-Russian date %s', (value) =>
    expect(parseCalendarDate(value)).toBeNull(),
  );
  it('distinguishes missing, malformed and impossible dates in Russian', () => {
    expect(calendarDateIssue('', false)).toBeNull();
    expect(calendarDateIssue('', true)).toContain('ДД.ММ.ГГГГ');
    expect(calendarDateIssue('2024-02-29', true)).toContain('ДД.ММ.ГГГГ');
    expect(calendarDateIssue('29.02.2025', true)).toBe(
      'Такой даты не существует.',
    );
    expect(maskCalendarDate('29022024')).toBe('29.02.2024');
    expect(maskCalendarDate('2024-02-29')).toBe('2024-02-29');
  });
});
