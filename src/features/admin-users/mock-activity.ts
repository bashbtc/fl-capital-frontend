import { mockUsers } from './mock-users';

export interface MockActivity {
  id: string;
  at: string;
  event: string;
  details: string;
}

const extra: Record<string, MockActivity[]> = {
  'demo-001': [
    {
      id: 'activity-001-b',
      at: '2026-10-16T07:25:00Z',
      event: 'Вход в аккаунт',
      details: 'Safari · iPhone · 198.51.100.23',
    },
    {
      id: 'activity-001-c',
      at: '2026-10-10T13:10:00Z',
      event: 'Вход в аккаунт',
      details: 'Firefox · Windows · 203.0.113.42',
    },
    {
      id: 'activity-001-d',
      at: '2026-10-09T08:45:00Z',
      event: 'Сеанс завершён',
      details: 'Предыдущий сеанс · Демо',
    },
  ],
};

let recorded: (MockActivity & { userId: string })[] = [];
let sequence = 0;

export const mockActivity = {
  async list(userId: string): Promise<MockActivity[]> {
    const user = await mockUsers.get(userId);
    if (!user) return [];
    const initial: MockActivity[] = user.lastSignInAt
      ? [
          {
            id: `activity-${userId}-sign-in`,
            at: user.lastSignInAt,
            event: 'Вход в аккаунт',
            details: 'Chrome · macOS · Демо',
          },
        ]
      : [];
    return [
      ...recorded.filter((item) => item.userId === userId),
      ...(extra[userId] ?? []),
      ...initial,
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ id, at, event, details }) => ({ id, at, event, details }));
  },
  record(userId: string, event: string, details = '') {
    sequence += 1;
    recorded = [
      {
        id: `activity-demo-${sequence}`,
        userId,
        at: new Date(
          Date.parse('2026-10-21T12:00:00Z') + sequence * 60_000,
        ).toISOString(),
        event,
        details,
      },
      ...recorded,
    ];
  },
  reset() {
    recorded = [];
    sequence = 0;
  },
};
