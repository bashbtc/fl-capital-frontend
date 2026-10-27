import { afterEach, describe, expect, it } from 'vitest';
import { mockUsers, type UserListQuery } from './mock-users';

const query: UserListQuery = {
  search: '',
  role: 'all',
  status: 'all',
  sort: 'name',
  direction: 'asc',
  page: 1,
  pageSize: 8,
};

afterEach(() => mockUsers.reset());

describe('mock administrator user repository', () => {
  it('paginates deterministic fictional users', async () => {
    const first = await mockUsers.list(query);
    const second = await mockUsers.list({ ...query, page: 2 });
    expect(first.total).toBeGreaterThan(8);
    expect(first.pages).toBe(2);
    expect(second.users.length).toBe(first.total - 8);
    expect(first.users[0].firstName).toBeTruthy();
    expect(first.users[0].lastName).toBeTruthy();
  });

  it('searches first name, last name, and email and applies filters', async () => {
    const byFirstName = await mockUsers.list({ ...query, search: 'София' });
    const byLastName = await mockUsers.list({ ...query, search: 'Волкова' });
    const byEmail = await mockUsers.list({ ...query, search: 'sofia.volkova' });
    expect(byFirstName.users.map((user) => user.id)).toEqual(
      byLastName.users.map((user) => user.id),
    );
    expect(byFirstName.users.map((user) => user.id)).toEqual(
      byEmail.users.map((user) => user.id),
    );
    expect(
      (await mockUsers.list({ ...query, status: 'locked' })).users.every(
        (user) => user.status === 'locked',
      ),
    ).toBe(true);
  });

  it('sorts each column in both directions and leaves missing dates last', async () => {
    for (const sort of [
      'name',
      'role',
      'status',
      'mfa',
      'lastSignIn',
    ] as const) {
      const ascending = await mockUsers.list({ ...query, sort, pageSize: 20 });
      const descending = await mockUsers.list({
        ...query,
        sort,
        direction: 'desc',
        pageSize: 20,
      });
      expect(ascending.users.map((user) => user.id)).not.toEqual(
        descending.users.map((user) => user.id),
      );
      if (sort === 'lastSignIn') {
        expect(ascending.users.at(-1)?.lastSignInAt).toBeNull();
        expect(descending.users.at(-1)?.lastSignInAt).toBeNull();
      }
    }
  });

  it('can fail once and recover on retry', async () => {
    mockUsers.failNextList();
    await expect(mockUsers.list(query)).rejects.toThrow('Не удалось загрузить');
    await expect(mockUsers.list(query)).resolves.toHaveProperty('total', 12);
  });

  it('creates and edits users with duplicate-email protection', async () => {
    const created = await mockUsers.create({
      firstName: ' Тест ',
      lastName: ' Оператор ',
      email: 'NEW@example.com',
      role: 'user',
    });
    expect(created).toMatchObject({
      firstName: 'Тест',
      lastName: 'Оператор',
      email: 'new@example.com',
      status: 'active',
      mfaState: 'reset-required',
      mustChangePassword: true,
    });
    expect(created.temporaryPassword).toMatch(/^Demo-/);
    expect(await mockUsers.get(created.id)).not.toHaveProperty(
      'temporaryPassword',
    );
    await expect(
      mockUsers.update(created.id, {
        firstName: 'Новый',
        lastName: 'Оператор',
        email: 'anna.mironova@example.com',
        role: 'user',
      }),
    ).rejects.toThrow('уже существует');
    const updated = await mockUsers.update(created.id, {
      firstName: 'Новый',
      lastName: 'Оператор',
      email: 'new@example.com',
      role: 'administrator',
    });
    expect(updated).toMatchObject({
      firstName: 'Новый',
      role: 'administrator',
    });
  });

  it('changes mock status and resets credentials without storing a password', async () => {
    await expect(
      mockUsers.setStatus('demo-001', 'locked'),
    ).resolves.toHaveProperty('status', 'locked');
    await expect(mockUsers.resetMfa('demo-001')).resolves.toHaveProperty(
      'mfaState',
      'reset-required',
    );
    const result = await mockUsers.resetPassword('demo-001');
    expect(result.temporaryPassword).toMatch(/^Demo-/);
    expect(await mockUsers.get('demo-001')).toMatchObject({
      mustChangePassword: true,
    });
    expect(await mockUsers.get('demo-001')).not.toHaveProperty(
      'temporaryPassword',
    );
  });
});
