import type { UserRole, UserStatus } from './mock-users';

export const roleLabel: Record<UserRole, string> = {
  administrator: 'Администратор',
  user: 'Оператор',
};

export const statusLabel: Record<UserStatus, string> = {
  active: 'Активен',
  locked: 'Заблокирован',
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Europe/Moscow',
});

export function signInLabel(value: string | null) {
  return value ? dateFormat.format(new Date(value)) : 'Нет входов';
}
