// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  render,
  screen,
  waitFor,
  fireEvent,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router';
import { CustomerFormPage } from './CustomerFormPage';
import { customersApi, type Customer } from './customer-api';
import { ApiError } from '@/shared/api/client';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function view(customer?: Customer) {
  if (customer) vi.spyOn(customersApi, 'get').mockResolvedValue(customer);
  const queries = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queries}>
      <MemoryRouter
        initialEntries={[customer ? '/clients/12/edit' : '/clients/new']}
      >
        <Routes>
          <Route path="/clients/new" element={<CustomerFormPage />} />
          <Route
            path="/clients/:customerId/edit"
            element={<CustomerFormPage />}
          />
          <Route
            path="/clients/:customerId"
            element={<p>Карточка сохранена</p>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const values = {
  Фамилия: 'Проверяемый',
  Имя: 'Иван',
  Отчество: 'Иванович',
  ИНН: '001234567890',
  Телефон: '+7 (999) 123-45-67',
  'Электронная почта': 'local@example.com',
  Telegram: '@customer_test',
};
function fill(input = values) {
  for (const [label, value] of Object.entries(input))
    fireEvent.change(screen.getByLabelText(label, { exact: false }), {
      target: { value },
    });
}
const submit = () => screen.getByRole('button', { name: 'Сохранить клиента' });

describe('CustomerFormPage', () => {
  it('shows all invalid fields in Russian, focuses the first and does not submit', async () => {
    const create = vi.spyOn(customersApi, 'create');
    const user = view();
    fill({
      ...values,
      Телефон: '-------',
      ИНН: '123abc',
      'Электронная почта': 'not-an-email',
    });
    await user.click(submit());
    for (const label of ['ИНН', 'Телефон', 'Электронная почта']) {
      const input = screen.getByLabelText(label, { exact: false });
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveAccessibleDescription(
        /цифр|номер телефона|корректный адрес/,
      );
    }
    expect(screen.getByLabelText('ИНН', { exact: false })).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Проверьте выделенные поля.',
    );
    expect(document.body.textContent).not.toMatch(/must|regular expression/u);
    expect(create).not.toHaveBeenCalled();
    fill();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    create.mockResolvedValue({ customerId: 12 } as Customer);
    await user.click(submit());
    await screen.findByText('Карточка сохранена');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        inn: '001234567890',
        phone: '+7 (999) 123-45-67',
        email: 'local@example.com',
      }),
    );
  });

  it('checks required values and validates a touched field before submit', async () => {
    const create = vi.spyOn(customersApi, 'create');
    const user = view();
    const phone = screen.getByLabelText('Телефон', { exact: false });
    expect(phone).toHaveAttribute('aria-invalid', 'false');
    await user.type(phone, '123');
    await user.tab();
    expect(phone).toHaveAccessibleDescription(/номер телефона|короткий/);
    await user.click(submit());
    expect(
      screen.getByLabelText('Фамилия', { exact: false }),
    ).toHaveAccessibleDescription('Заполните поле «Фамилия».');
    expect(create).not.toHaveBeenCalled();
  });

  it('highlights a server-side duplicate email and preserves entered values for correction', async () => {
    const message = 'Эта электронная почта уже используется. Укажите другую.';
    const create = vi
      .spyOn(customersApi, 'create')
      .mockRejectedValue(
        new ApiError(409, 'customer_email_exists', [
          { field: 'email', code: 'already_exists' },
        ]),
      );
    const user = view();
    fill();
    await user.click(submit());
    const email = screen.getByLabelText('Электронная почта', { exact: false });
    await waitFor(() => expect(email).toHaveAccessibleDescription(message));
    await waitFor(() => expect(email).toHaveFocus());
    expect(email).toHaveValue('local@example.com');
    expect(screen.getByLabelText('Телефон', { exact: false })).toHaveValue(
      values['Телефон'],
    );
    create.mockResolvedValue({ customerId: 12 } as Customer);
    await user.clear(email);
    await user.type(email, 'other@example.com');
    expect(email).toHaveAttribute('aria-invalid', 'false');
    await user.click(submit());
    await screen.findByText('Карточка сохранена');
  });

  it('validates company INN and registration numbers without requiring hidden personal names', async () => {
    const company = {
      customerId: 12,
      customerType: 'company',
      persons: [],
      version: 1,
      companyName: 'ООО Тест',
      inn: '0012345678',
      kpp: '001234567',
      ogrn: '0012345678901',
      registrationPlace: 'Москва',
      legalAddress: 'Тестовая улица',
      phone: '+79001234567',
      email: 'company@example.com',
      telegram: '@company_test',
    } as unknown as Customer;
    const update = vi.spyOn(customersApi, 'update').mockResolvedValue(company);
    const user = view(company);
    await screen.findByDisplayValue('ООО Тест');
    const inn = screen.getByLabelText('ИНН', { exact: false });
    fireEvent.change(inn, { target: { value: '001234567890' } });
    fireEvent.change(screen.getByLabelText('КПП', { exact: false }), {
      target: { value: '123abc' },
    });
    await user.click(submit());
    expect(inn).toHaveAccessibleDescription(
      'ИНН организации должен содержать 10 цифр без пробелов.',
    );
    expect(
      screen.getByLabelText('КПП', { exact: false }),
    ).toHaveAccessibleDescription('КПП должен содержать 9 цифр без пробелов.');
    expect(update).not.toHaveBeenCalled();
    fireEvent.change(inn, { target: { value: company.inn } });
    fireEvent.change(screen.getByLabelText('КПП', { exact: false }), {
      target: { value: company.kpp },
    });
    await user.click(submit());
    await screen.findByText('Карточка сохранена');
    expect(update).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ inn: '0012345678', version: 1 }),
    );
  });
});

it('omits an unchanged historical phone from unrelated edits instead of blocking or rewriting it', async () => {
  const customer = {
    customerId: 12,
    customerType: 'individual',
    version: 1,
    phone: '8 (999) 123-45-67',
    email: 'legacy@example.com',
    telegram: '@legacy_contact',
    inn: '123456789012',
    persons: [
      {
        personRole: 'individual',
        firstName: 'Иван',
        middleName: 'Иванович',
        lastName: 'Проверяемый',
      },
    ],
  } as unknown as Customer;
  const update = vi.spyOn(customersApi, 'update').mockResolvedValue(customer);
  const user = view(customer);
  await screen.findByDisplayValue('legacy@example.com');
  fireEvent.change(
    screen.getByLabelText('Электронная почта', { exact: false }),
    { target: { value: 'updated@example.com' } },
  );
  await user.click(submit());
  await screen.findByText('Карточка сохранена');
  const body = update.mock.calls[0]![1];
  expect(body).toMatchObject({ email: 'updated@example.com', version: 1 });
  expect(body).not.toHaveProperty('phone');
  expect(body).not.toHaveProperty('phoneCountry');
});
