// @vitest-environment jsdom
import { parseCustomerPhone, customerPhoneIssue } from './customer-form';
import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CustomerCountryInput,
  CustomerPhoneInput,
} from './CustomerContactFields';

afterEach(cleanup);
const countries = [
  { countryId: 1, code: 'RU', name: 'Россия', callingCode: '7' },
  { countryId: 2, code: 'KZ', name: 'Казахстан', callingCode: '7' },
  { countryId: 3, code: 'BY', name: 'Беларусь', callingCode: '375' },
];

it('searches countries by ISO code and selects with the keyboard', async () => {
  const { container } = render(
    <form>
      <CustomerCountryInput
        name="citizenship"
        label="Гражданство"
        countries={countries}
      />
    </form>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: 'Гражданство' }));
  const search = screen.getByRole('combobox', { name: 'Поиск: Гражданство' });
  expect(search).toHaveFocus();
  await user.type(search, 'KZ{Enter}');
  expect(
    screen.getByRole('combobox', { name: 'Гражданство' }),
  ).toHaveTextContent('Казахстан');
  expect(
    new FormData(container.querySelector('form')!).get('citizenship'),
  ).toBe('Казахстан');
  expect(container.querySelector('select')).toBeNull();
});

it('preserves an older country string until the operator deliberately changes it', async () => {
  const { container } = render(
    <form>
      <CustomerCountryInput
        name="issuingCountry"
        label="Страна выдачи"
        countries={countries}
        defaultValue="Киргизская Республика"
      />
    </form>,
  );
  expect(screen.getByLabelText('Страна выдачи — вручную')).toHaveValue(
    'Киргизская Республика',
  );
  expect(
    new FormData(container.querySelector('form')!).get('issuingCountry'),
  ).toBe('Киргизская Республика');
  await userEvent.click(
    screen.getByRole('combobox', { name: 'Страна выдачи' }),
  );
  await userEvent.click(screen.getByRole('option', { name: 'Беларусь' }));
  expect(
    screen.queryByLabelText('Страна выдачи — вручную'),
  ).not.toBeInTheDocument();
  expect(
    new FormData(container.querySelector('form')!).get('issuingCountry'),
  ).toBe('Беларусь');
});

function Phone({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  const [country, setCountry] = useState<string | undefined>(
    () => parseCustomerPhone(initial)?.country ?? (!initial ? 'RU' : undefined),
  );
  return (
    <form>
      <CustomerPhoneInput
        name="phone"
        label="Телефон"
        countries={countries}
        value={value}
        country={country}
        onCountryChange={setCountry}
        error={customerPhoneIssue(value, country)}
        onChange={setValue}
        onBlur={vi.fn()}
      />
    </form>
  );
}

it('changes the calling code without losing the national number and accepts an international paste', async () => {
  const { container } = render(<Phone initial="+79991234567" />);
  const user = userEvent.setup();
  expect(screen.getByLabelText('Телефон *')).toHaveValue('9991234567');
  await user.click(
    screen.getByRole('combobox', { name: 'Страна телефонного номера' }),
  );
  await user.click(screen.getByRole('option', { name: 'Беларусь +375' }));
  expect(new FormData(container.querySelector('form')!).get('phone')).toBe(
    '+3759991234567',
  );
  const phone = screen.getByLabelText('Телефон *');
  await user.clear(phone);
  await user.click(phone);
  await user.paste('+7 (999) 765-43-21');
  expect(phone).toHaveValue('9997654321');
  expect(new FormData(container.querySelector('form')!).get('phone')).toBe(
    '+7 (999) 765-43-21',
  );
});

it('does not reinterpret an ambiguous historical local telephone number', () => {
  const { container } = render(<Phone initial="8 (999) 123-45-67" />);
  expect(screen.getByLabelText('Телефон *')).toHaveValue('8 (999) 123-45-67');
  expect(
    screen.getByRole('combobox', { name: 'Страна телефонного номера' }),
  ).toHaveTextContent('Сохранённый номер без изменения');
  expect(new FormData(container.querySelector('form')!).get('phone')).toBe(
    '8 (999) 123-45-67',
  );
});

it('keeps Russia and Kazakhstan separate even though their calling code is identical', async () => {
  const { container } = render(<Phone initial="+79991234567" />);
  const user = userEvent.setup();
  const country = screen.getByRole('combobox', {
    name: 'Страна телефонного номера',
  });
  expect(country).toHaveTextContent('Россия +7');
  await user.click(country);
  expect(screen.getByRole('option', { name: 'Россия +7' })).toBeVisible();
  await user.click(screen.getByRole('option', { name: 'Казахстан +7' }));
  expect(country).toHaveTextContent('Казахстан +7');
  expect(screen.getByText(/Номер относится к стране «Россия»/)).toBeVisible();
  const input = screen.getByLabelText('Телефон *');
  await user.clear(input);
  await user.type(input, '7711234567');
  expect(new FormData(container.querySelector('form')!).get('phone')).toBe(
    '+77711234567',
  );
  expect(
    new FormData(container.querySelector('form')!).get('phoneCountry'),
  ).toBe('KZ');
  expect(
    screen.queryByText(/Номер относится к стране/),
  ).not.toBeInTheDocument();
});
it('detects Kazakhstan when a complete international number is pasted into a Russian selection', async () => {
  render(<Phone />);
  const user = userEvent.setup();
  await user.click(screen.getByLabelText('Телефон *'));
  await user.paste('+7 771 123-45-67');
  expect(
    screen.getByRole('combobox', { name: 'Страна телефонного номера' }),
  ).toHaveTextContent('Казахстан +7');
  expect(screen.getByLabelText('Телефон *')).toHaveValue('7711234567');
});
