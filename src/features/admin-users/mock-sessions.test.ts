import { afterEach, describe, expect, it } from 'vitest';
import { mockSessions } from './mock-sessions';

afterEach(() => mockSessions.reset());

describe('mock administrator sessions', () => {
  it('shows only the selected user’s sessions with documentation IP addresses', async () => {
    const sessions = await mockSessions.list('demo-001');
    expect(sessions).toHaveLength(3);
    expect(sessions[0].ipAddress).toBe('192.0.2.11');
    expect(sessions[0].country).toBe('Россия');
    expect(sessions[0].city).toBe('Москва');
    expect(Date.parse(sessions[0].lastActiveAt)).toBeGreaterThan(
      Date.parse(sessions[0].signedInAt),
    );
    expect(await mockSessions.list('demo-007')).toEqual([]);
  });

  it('revokes one session, ends all sessions, and clears them after MFA reset', async () => {
    await mockSessions.revoke('demo-001', 'session-demo-001-a');
    expect((await mockSessions.list('demo-001'))[0].state).toBe('ended');
    mockSessions.endAll('demo-002');
    expect((await mockSessions.list('demo-002'))[0].state).toBe('ended');
    mockSessions.clear('demo-001');
    expect(await mockSessions.list('demo-001')).toEqual([]);
  });
});
