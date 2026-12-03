// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OwnershipRevealDto } from '@/shared/api/generated';
import { CustomerOwnership } from './CustomerOwnership';
import { ownershipApi } from './ownership-api';

const revision = {
  revision: 1,
  savedAt: '2026-11-27T10:00:00Z',
  savedBy: 'Администратор',
};
const detail: OwnershipRevealDto = {
  ...revision,
  files: [],
  snapshot: {
    parties: [{ id: 'example', name: 'Приватный участник', kind: 'person' }],
    relationships: [
      {
        id: 'edge',
        companyId: 'root',
        ownerId: 'example',
        kind: 'equity',
        share: null,
      },
    ],
    beneficiaries: [],
    evidence: [],
  },
};

function mount(canWrite = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CustomerOwnership
        id={42}
        companyName="Компания"
        canReveal
        canWrite={canWrite}
      />
    </QueryClientProvider>,
  );
  return client;
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('CustomerOwnership', () => {
  it('keeps protected values out of the query cache and hides a late response', async () => {
    vi.spyOn(ownershipApi, 'summary').mockResolvedValue({
      applicable: true,
      current: revision,
    });
    let resolve: (row: OwnershipRevealDto) => void = () => {};
    const reveal = vi.spyOn(ownershipApi, 'reveal').mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const client = mount(false);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: 'Открыть защищённые сведения',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Скрыть сведения' }));
    await act(async () => {
      resolve(detail);
    });
    expect(reveal.mock.calls[0]?.[2].aborted).toBe(true);
    expect(screen.queryByText('Приватный участник')).not.toBeInTheDocument();
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .findAll()
          .map((query) => query.state.data),
      ),
    ).not.toContain('Приватный участник');
  });

  it('saves incomplete data as a version without any review step', async () => {
    vi.spyOn(ownershipApi, 'summary').mockResolvedValue({
      applicable: true,
      current: null,
    });
    const save = vi.spyOn(ownershipApi, 'save').mockResolvedValue(revision);
    mount();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Заполнить структуру' }),
    );
    await user.type(
      screen.getByLabelText('Примечание к структуре'),
      'Участники пока не указаны',
    );
    await user.click(
      screen.getByRole('button', { name: 'Сохранить структуру' }),
    );
    expect(
      await screen.findByText('Структура владения сохранена.'),
    ).toBeVisible();
    expect(save).toHaveBeenCalledWith(
      42,
      {
        expectedRevision: null,
        snapshot: {
          parties: [],
          relationships: [],
          beneficiaries: [],
          evidence: [],
          notes: 'Участники пока не указаны',
        },
      },
      expect.any(AbortSignal),
    );
    expect(screen.queryByText('Проверено')).not.toBeInTheDocument();
  });
});
