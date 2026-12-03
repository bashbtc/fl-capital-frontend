// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import type {
  CompanyCheckDto,
  CompanyCheckRevealDto,
} from '@/shared/api/generated';
import { CustomerFocus } from './CustomerFocus';
import { focusApi } from './company-focus-api';
import type { Customer } from './customer-api';

const customer = {
  customerId: 20,
  version: 1,
  customerType: 'company',
} as Customer;
const check: CompanyCheckDto = {
  checkId: 7,
  customerVersion: 1,
  createdBy: 3,
  author: 'Сотрудник',
  createdAt: '2026-12-03T09:00:00Z',
  startedAt: null,
  completedAt: '2026-12-03T09:00:06Z',
  state: 'partial',
  failure: 'access_or_limit_denied',
  isCurrent: true,
  hasReport: true,
  methods: [{ method: 'req', state: 'succeeded', attempt: 1, failure: null }],
};
const page = (items: CompanyCheckDto[] = [], enabled = true) => ({
  enabled,
  applicable: true,
  nextProviderRequestAt: null,
  items,
  nextCursor: null,
});
const details: CompanyCheckRevealDto = {
  schemaVersion: 1,
  check,
  snapshot: {
    inn: '1234567890',
    ogrn: '1234567890123',
    companyName: 'Защищённые данные из карточки',
    shortName: null,
    kpp: null,
    legalAddress: null,
  },
  sections: [
    {
      method: 'req',
      facts: [
        { name: 'registryDirector', value: 'Защищённое имя руководителя' },
      ],
      comparisons: [],
      markers: [],
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function view(card = customer) {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onUse = vi.fn();
  render(
    <QueryClientProvider client={cache}>
      <CustomerFocus customer={card} canReveal onUse={onUse} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onUse, cache };
}

it('keeps partial results as manual evidence and clears disclosed data on page hide', async () => {
  vi.spyOn(focusApi, 'history').mockResolvedValue(page([check]));
  const reveal = vi.spyOn(focusApi, 'reveal').mockResolvedValue(details);
  const { user, onUse, cache } = view();
  await user.click(await screen.findByRole('button', { name: /Проверка №7/u }));
  expect(screen.getByText('Частичный отчёт')).toBeVisible();
  expect(
    screen.queryByText('Защищённое имя руководителя'),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Раскрыть отчёт' }));
  expect(await screen.findByText('Защищённое имя руководителя')).toBeVisible();
  expect(reveal).toHaveBeenCalledWith(20, 7, expect.any(AbortSignal));
  await user.click(
    screen.getByRole('button', { name: 'Использовать как основание КУС' }),
  );
  expect(onUse).toHaveBeenCalledWith(check);
  fireEvent(window, new Event('pagehide'));
  expect(
    screen.queryByText('Защищённое имя руководителя'),
  ).not.toBeInTheDocument();
  expect(
    JSON.stringify(
      cache
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    ),
  ).not.toContain('Защищённое имя руководителя');
});

it('does not expose a late report from a closed attempt; stale attempts can still be reviewed', async () => {
  vi.spyOn(focusApi, 'history').mockResolvedValue(
    page([check, { ...check, checkId: 6, isCurrent: false }]),
  );
  let finish!: (data: CompanyCheckRevealDto) => void;
  const reveal = vi
    .spyOn(focusApi, 'reveal')
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce({
      ...details,
      check: { ...check, checkId: 6, isCurrent: false },
    });
  const { user } = view();
  await user.click(await screen.findByRole('button', { name: /Проверка №7/u }));
  await user.click(screen.getByRole('button', { name: 'Раскрыть отчёт' }));
  const signal = reveal.mock.calls[0]?.[2];
  await user.click(screen.getByRole('button', { name: /Проверка №6/u }));
  expect(signal?.aborted).toBe(true);
  finish({
    ...details,
    sections: [
      {
        method: 'req',
        facts: [{ name: 'registryDirector', value: 'Старый сетевой ответ' }],
        comparisons: [],
        markers: [],
      },
    ],
  });
  await user.click(screen.getByRole('button', { name: 'Раскрыть отчёт' }));
  expect(await screen.findByText('Защищённое имя руководителя')).toBeVisible();
  expect(screen.queryByText('Старый сетевой ответ')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Использовать как основание КУС' }),
  ).not.toBeInTheDocument();
});

it('reuses its request ID after a transport failure and suppresses duplicate concurrent starts', async () => {
  vi.spyOn(focusApi, 'history').mockResolvedValue(page());
  let rejectFirst!: (error: Error) => void;
  const start = vi
    .spyOn(focusApi, 'start')
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectFirst = reject;
        }),
    )
    .mockResolvedValueOnce(check);
  const { user } = view();
  const button = await screen.findByRole('button', {
    name: 'Запустить проверку',
  });
  await user.dblClick(button);
  expect(start).toHaveBeenCalledTimes(1);
  rejectFirst(new Error('transport'));
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  expect(start).toHaveBeenCalledTimes(2);
  expect(start.mock.calls[0]?.[1]).toEqual(start.mock.calls[1]?.[1]);
  expect(await screen.findByText('Проверка принята.')).toBeVisible();
});

it('does not offer a launch when disabled', async () => {
  vi.spyOn(focusApi, 'history').mockResolvedValue(page([], false));
  view();
  expect(
    await screen.findByRole('button', { name: 'Запустить проверку' }),
  ).toBeDisabled();
});

it('does not render or request data for an entrepreneur', () => {
  const list = vi.spyOn(focusApi, 'history');
  view({ ...customer, customerType: 'entrepreneur' });
  expect(screen.queryByText(/Контур.Фокус/u)).not.toBeInTheDocument();
  expect(list).not.toHaveBeenCalled();
});
