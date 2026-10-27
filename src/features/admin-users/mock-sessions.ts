import { mockUsers } from './mock-users';

export interface MockUserSession {
  id: string;
  device: string;
  ipAddress: string;
  country: string;
  city: string;
  signedInAt: string;
  lastActiveAt: string;
  state: 'active' | 'ended';
}

// All addresses are from documentation-only TEST-NET ranges.
const extraSessions: Record<string, MockUserSession[]> = {
  'demo-001': [
    {
      id: 'session-001-b',
      device: 'Safari · iPhone',
      ipAddress: '198.51.100.23',
      country: 'Россия',
      city: 'Санкт-Петербург',
      signedInAt: '2026-10-16T07:25:00Z',
      lastActiveAt: '2026-10-16T12:40:00Z',
      state: 'ended',
    },
    {
      id: 'session-001-c',
      device: 'Firefox · Windows',
      ipAddress: '203.0.113.42',
      country: 'Казахстан',
      city: 'Алматы',
      signedInAt: '2026-10-10T13:10:00Z',
      lastActiveAt: '2026-10-11T08:30:00Z',
      state: 'ended',
    },
  ],
  'demo-002': [
    {
      id: 'session-002-b',
      device: 'Chrome · Android',
      ipAddress: '198.51.100.44',
      country: 'Россия',
      city: 'Казань',
      signedInAt: '2026-10-14T06:45:00Z',
      lastActiveAt: '2026-10-14T09:15:00Z',
      state: 'ended',
    },
  ],
};

const clearedUsers = new Set<string>();
const endedUsers = new Set<string>();
const revokedSessions = new Set<string>();

const dateTimeFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Moscow',
});

export function sessionTimeLabel(value: string) {
  return dateTimeFormat.format(new Date(value));
}

export const mockSessions = {
  async list(userId: string): Promise<MockUserSession[]> {
    const user = await mockUsers.get(userId);
    if (!user?.lastSignInAt || clearedUsers.has(userId)) return [];
    const index = Number(userId.slice(-3));
    const primary: MockUserSession = {
      id: `session-${userId}-a`,
      device: 'Chrome · macOS',
      ipAddress: `192.0.2.${index + 10}`,
      country: 'Россия',
      city: 'Москва',
      signedInAt: user.lastSignInAt,
      lastActiveAt: new Date(
        Date.parse(user.lastSignInAt) + 24 * 60_000,
      ).toISOString(),
      state:
        user.status === 'locked' ||
        endedUsers.has(userId) ||
        revokedSessions.has(`session-${userId}-a`)
          ? 'ended'
          : 'active',
    };
    return [primary, ...(extraSessions[userId] ?? [])];
  },
  async revoke(userId: string, sessionId: string): Promise<void> {
    const session = (await this.list(userId)).find(
      (item) => item.id === sessionId,
    );
    if (!session) throw new Error('Сеанс не найден.');
    revokedSessions.add(sessionId);
  },
  endAll(userId: string) {
    endedUsers.add(userId);
  },
  clear(userId: string) {
    clearedUsers.add(userId);
  },
  reset() {
    clearedUsers.clear();
    endedUsers.clear();
    revokedSessions.clear();
  },
};
