import type { User, UserRole, UserStatus } from './user-model';
import { formatDateTime } from '@/shared/lib/date-time';

export function employeeName(user: User) {
  return `${user.lastName} ${user.firstName} ${user.middleName}`;
}

export const roleLabel: Record<UserRole, string> = {
  administrator: 'Администратор',
  user: 'Оператор',
};

export const statusLabel: Record<UserStatus, string> = {
  active: 'Активен',
  locked: 'Заблокирован',
};

export function signInLabel(value: string | null) {
  return value ? formatDateTime(value) : 'Нет входов';
}

export function sessionTimeLabel(value: string) {
  return formatDateTime(value);
}
