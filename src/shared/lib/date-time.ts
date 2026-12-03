const dateTime = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'Europe/Moscow',
});
const dateOnly = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Moscow',
});

export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? dateOnly.format(date) : '—';
}

/** Application timestamps use Moscow time and always include seconds. */
export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? dateTime.format(date) : '—';
}

/** Calendar dates have no time zone: convert their parts without creating a Date. */
export function parseCalendarDate(value: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/u.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]),
    month = Number(match[2]),
    year = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1]!)
    return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function formatCalendarDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match) return value;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function calendarDateIssue(
  value: string,
  required: boolean,
): string | null {
  if (!value.trim())
    return required ? 'Укажите дату в формате ДД.ММ.ГГГГ.' : null;
  if (!/^\d{2}\.\d{2}\.\d{4}$/u.test(value.trim()))
    return 'Введите дату в формате ДД.ММ.ГГГГ.';
  return parseCalendarDate(value) ? null : 'Такой даты не существует.';
}

export function maskCalendarDate(value: string): string {
  if (!/^[\d.]*$/u.test(value)) return value;
  const digits = value.replaceAll('.', '');
  if (digits.length > 8) return value;
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    .filter(Boolean)
    .join('.');
}
