import { mockActivity } from './mock-activity';
import { mockSessions } from './mock-sessions';
import {
  mockUsers,
  type UserProfileInput,
  type UserStatus,
} from './mock-users';

let failNextMutation = false;

async function maybeFail() {
  if (!failNextMutation) return;
  failNextMutation = false;
  await new Promise((resolve) => setTimeout(resolve, 180));
  throw new Error('Демо: действие не выполнено. Попробуйте ещё раз.');
}

// UI-facing mock adapter. Replacing it with real API calls is a separate task.
export const mockAdministration = {
  list: mockUsers.list,
  get: mockUsers.get,
  sessions: mockSessions.list,
  activity: mockActivity.list,
  async create(input: UserProfileInput) {
    await maybeFail();
    const created = await mockUsers.create(input);
    mockActivity.record(created.id, 'Аккаунт создан', 'Администратор · Демо');
    return created;
  },
  async update(id: string, input: UserProfileInput) {
    await maybeFail();
    const updated = await mockUsers.update(id, input);
    mockActivity.record(id, 'Профиль обновлён', 'Администратор · Демо');
    return updated;
  },
  async setStatus(id: string, status: UserStatus) {
    await maybeFail();
    const updated = await mockUsers.setStatus(id, status);
    if (status === 'locked') {
      mockSessions.endAll(id);
      mockActivity.record(
        id,
        'Пользователь заблокирован',
        'Сеансы завершены · Демо',
      );
    } else {
      mockActivity.record(
        id,
        'Пользователь разблокирован',
        'Администратор · Демо',
      );
    }
    return updated;
  },
  async resetPassword(id: string) {
    await maybeFail();
    const result = await mockUsers.resetPassword(id);
    mockSessions.endAll(id);
    mockActivity.record(id, 'Пароль сброшен', 'Сеансы завершены · Демо');
    return result;
  },
  async resetMfa(id: string, reason: string) {
    await maybeFail();
    const updated = await mockUsers.resetMfa(id);
    mockSessions.clear(id);
    mockActivity.record(id, '2FA сброшена', `Причина: ${reason} · Демо`);
    return updated;
  },
  async revokeSession(userId: string, sessionId: string, device: string) {
    await maybeFail();
    await mockSessions.revoke(userId, sessionId);
    mockActivity.record(userId, 'Сеанс завершён', `${device} · Демо`);
  },
  failNextMutation() {
    failNextMutation = true;
  },
  reset() {
    failNextMutation = false;
    mockUsers.reset();
    mockSessions.reset();
    mockActivity.reset();
  },
};
