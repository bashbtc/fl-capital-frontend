// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { UserActivityTimeline } from './UserActivityTimeline';
import type { UserActivity } from './user-model';

afterEach(cleanup);
function event(
  action: string,
  second: number,
  mode: string | null = '019535d9-3df7-79fb-b466-fa907fa17f9e',
): UserActivity {
  return {
    id: `${action}:${second}`,
    action,
    at: `2026-11-16T10:00:${String(second).padStart(2, '0')}Z`,
    event:
      action === 'session.listed' ? 'Просмотр сеансов пользователя' : action,
    details: '',
    source: 'audit',
    actorKind: 'user',
    actorId: '1',
    actorUserId: 1,
    actorDisplayName: 'Администратор Первый',
    effectiveUserId: 2,
    effectiveDisplayName: 'Иван Петров',
    subjectUserId: 2,
    payloadVersion: 1,
    resourceType: 'user',
    resourceId: '2',
    actorSessionUuid: 'internal-actor-session',
    impersonationSessionUuid: mode,
    reason: null,
    endReason: 'manual',
  };
}

describe('UserActivityTimeline', () => {
  it('groups a session once, orders indented actions chronologically and keeps correlation IDs out of the feed', () => {
    const items = [
      event('impersonation.ended', 5),
      event('session.listed', 3),
      event('user.created', 2, null),
      event('impersonation.started', 1),
    ];
    render(
      <MemoryRouter>
        <UserActivityTimeline items={items} />
      </MemoryRouter>,
    );
    const groups = screen.getAllByRole('region', {
      name: 'Сеанс работы от имени пользователя',
    });
    expect(groups).toHaveLength(1);
    const steps = within(groups[0]!).getAllByRole('listitem');
    expect(steps[0]).toHaveTextContent('Начало работы');
    expect(steps[1]).toHaveTextContent('Просмотр сеансов пользователя');
    expect(steps[2]).toHaveTextContent('Возврат в свой аккаунт');
    expect(steps[0]).toHaveTextContent('13:00:01');
    expect(steps[2]).toHaveTextContent('13:00:05');
    expect(
      within(groups[0]!).getByRole('link', { name: 'Администратор Первый' }),
    ).toHaveAttribute('href', '/users/1');
    expect(
      within(groups[0]!).getByRole('link', { name: 'Иван Петров' }),
    ).toHaveAttribute('href', '/users/2');
    expect(groups[0]).not.toHaveTextContent(
      items[0]!.impersonationSessionUuid!,
    );
    expect(groups[0]).not.toHaveTextContent('internal-actor-session');
    expect(items[0]!.action).toBe('impersonation.ended');
  });
  it('keeps different sessions separate and merges earlier pages into the existing group', () => {
    const items = [
      event('impersonation.ended', 9),
      event('impersonation.started', 8, 'another-mode'),
    ];
    const view = render(
      <MemoryRouter>
        <UserActivityTimeline items={items} />
      </MemoryRouter>,
    );
    expect(
      screen.getAllByRole('region', {
        name: 'Сеанс работы от имени пользователя',
      }),
    ).toHaveLength(2);
    expect(
      screen.getByText('Начало сеанса находится в предыдущих событиях.'),
    ).toBeInTheDocument();
    view.rerender(
      <MemoryRouter>
        <UserActivityTimeline
          items={[...items, event('impersonation.started', 1)]}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getAllByRole('region', {
        name: 'Сеанс работы от имени пользователя',
      }),
    ).toHaveLength(2);
    expect(
      screen.queryByText('Начало сеанса находится в предыдущих событиях.'),
    ).not.toBeInTheDocument();
  });
  it('distinguishes actual sign-out and automatic termination in readable labels', () => {
    render(
      <MemoryRouter>
        <UserActivityTimeline
          items={[
            { ...event('impersonation.ended', 4), endReason: 'sign_out' },
            event('impersonation.expired', 5, 'expired-mode'),
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Выход из системы')).toBeInTheDocument();
    expect(screen.getByText('Истекли 15 минут')).toBeInTheDocument();
  });
});
