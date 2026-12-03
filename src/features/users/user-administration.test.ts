import { afterEach, describe, expect, it, vi } from 'vitest';
import { userAdministration } from './user-administration';

const apiUser = {
  userId: 42,
  firstName: 'Анна',
  middleName: 'Сергеевна',
  lastName: 'Миронова',
  email: 'anna@example.com',
  role: 'user' as const,
  status: 'blocked' as const,
  mfaState: 'enrollment_required' as const,
  mustChangePassword: false,
  lastSignedInAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-11-10T00:00:00Z',
};

afterEach(() => vi.unstubAllGlobals());

describe('live user administration adapter', () => {
  it('refreshes expired access before retrying a protected user request', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: { userId: 1 } })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(apiUser)));
    vi.stubGlobal('fetch', fetch);
    expect(await userAdministration.get('42')).toMatchObject({ id: '42' });
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      '/users/42',
      '/auth/me',
      '/auth/me',
      '/auth/refresh',
      '/users/42',
    ]);
  });
  it('preserves real/effective identity separately and labels role transitions without exposing unapproved details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'audit:019535d9-3df7-79fb-b466-fa907fa17f9e',
                occurredAt: '2026-01-01T00:00:00Z',
                type: 'user.role_changed',
                source: 'audit',
                payloadVersion: 1,
                actorKind: 'user',
                actorId: '12',
                actorUserId: 12,
                effectiveUserId: 34,
                subjectUserId: 42,
                resourceType: 'user',
                resourceId: '42',
                actorSessionUuid: '8a56ff84-62c8-4075-bad7-201b022a6991',
                impersonationSessionUuid:
                  '8a56ff84-62c8-4075-bad7-201b022a6992',
                reason: null,
                details: {
                  previousRole: 'user',
                  newRole: 'administrator',
                  password: 'must-not-render',
                },
              },
            ],
            nextCursor: null,
          }),
          { headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    const result = await userAdministration.activity('42');
    expect(result.items[0]).toMatchObject({
      source: 'audit',
      actorKind: 'user',
      actorId: '12',
      actorUserId: 12,
      effectiveUserId: 34,
      resourceType: 'user',
      resourceId: '42',
      payloadVersion: 1,
      details: 'Прежняя роль: Оператор · Новая роль: Администратор',
      impersonationSessionUuid: '8a56ff84-62c8-4075-bad7-201b022a6992',
    });
  });
  it('uses backend session metadata instead of truncating a local array', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [],
          page: 53,
          pageSize: 2,
          pages: 53,
          total: 105,
        }),
        { headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(await userAdministration.sessions('42', 53, 2)).toEqual({
      items: [],
      page: 53,
      pageSize: 2,
      pages: 53,
      total: 105,
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      'page=53&pageSize=2&state=all',
    );
  });

  it('preserves opaque cursors, audit attribution, reasons, and safe future labels', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: 'audit:019535d9-3df7-79fb-b466-fa907fa17f9e',
              occurredAt: '2026-01-01T00:00:00Z',
              type: 'future_event',
              source: 'audit',
              subjectUserId: 42,
              actorUserId: 1,
              actorKind: 'user',
              actorId: '1',
              effectiveUserId: 1,
              payloadVersion: 1,
              resourceType: 'user',
              resourceId: String(42),
              actorSessionUuid: '8a56ff84-62c8-4075-bad7-201b022a6991',
              impersonationSessionUuid: null,
              reason: '<script>reason</script>',
              details: { password: 'must-not-render', city: 'Москва' },
            },
          ],
          nextCursor: 'opaque:next',
        }),
        { headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await userAdministration.activity('42', 'opaque:+/value');
    expect(result).toMatchObject({
      nextCursor: 'opaque:next',
      items: [
        {
          event: 'future_event',
          subjectUserId: 42,
          actorUserId: 1,
          actorKind: 'user',
          actorId: '1',
          effectiveUserId: 1,
          payloadVersion: 1,
          resourceType: 'user',
          resourceId: String(42),
          actorSessionUuid: '8a56ff84-62c8-4075-bad7-201b022a6991',
          impersonationSessionUuid: null,
          source: 'audit',
          reason: '<script>reason</script>',
          details: 'Город: Москва',
        },
      ],
    });
    expect(
      new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get('cursor'),
    ).toBe('opaque:+/value');
  });
  it('maps directory filters and backend status fields to UI values', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [apiUser],
          page: 2,
          pageSize: 8,
          total: 9,
          pages: 2,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await userAdministration.list({
      search: 'Анна',
      role: 'user',
      status: 'locked',
      sort: 'name',
      direction: 'desc',
      page: 2,
      pageSize: 8,
    });

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      q: 'Анна',
      role: 'user',
      status: 'blocked',
      direction: 'desc',
      page: '2',
    });
    expect(result).toMatchObject({
      total: 9,
      pages: 2,
      users: [
        {
          id: '42',
          status: 'locked',
          mfaState: 'reset-required',
          updatedAt: apiUser.updatedAt,
        },
      ],
    });
  });

  it('sends optimistic profile updates and audited status reasons', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ ...apiUser, status: 'active' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await userAdministration.update(
      '42',
      {
        firstName: 'Анна',
        middleName: 'Сергеевна',
        lastName: 'Новая',
        email: 'anna@example.com',
        role: 'user',
      },
      apiUser.updatedAt,
    );
    await userAdministration.setStatus(
      '42',
      'locked',
      'Временная блокировка доступа',
    );

    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'PATCH' });
    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)),
    ).toMatchObject({
      roleCode: 'user',
      expectedUpdatedAt: apiUser.updatedAt,
    });
    expect(
      String(fetchMock.mock.calls[1]?.[0]).endsWith('/users/42/block'),
    ).toBe(true);
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      reason: 'Временная блокировка доступа',
    });
  });
});
