import { afterEach, describe, expect, it } from 'vitest';
import { mockAdministration } from './mock-administration';

afterEach(() => mockAdministration.reset());

describe('mock administrator adapter', () => {
  it('keeps user, session, and activity changes together', async () => {
    await mockAdministration.setStatus('demo-001', 'locked');
    expect((await mockAdministration.sessions('demo-001'))[0].state).toBe(
      'ended',
    );
    expect((await mockAdministration.activity('demo-001'))[0].event).toBe(
      'Пользователь заблокирован',
    );
    await mockAdministration.resetMfa('demo-001', 'Потерян телефон');
    expect(await mockAdministration.sessions('demo-001')).toEqual([]);
    expect(
      (await mockAdministration.activity('demo-001'))[0].details,
    ).toContain('Потерян телефон');
  });

  it('can simulate a failed action without changing the user', async () => {
    mockAdministration.failNextMutation();
    await expect(
      mockAdministration.setStatus('demo-001', 'locked'),
    ).rejects.toThrow('не выполнено');
    expect(await mockAdministration.get('demo-001')).toHaveProperty(
      'status',
      'active',
    );
  });
});
