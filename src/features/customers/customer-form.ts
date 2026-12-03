import {
  parsePhoneNumberFromString,
  isSupportedCountry,
  validatePhoneNumberLength,
} from 'libphonenumber-js/max';
import { z } from 'zod';
import type { CustomerType } from './customer-api';

export const customerFormFields = {
  firstName: { label: 'Имя', maxLength: 100 },
  middleName: { label: 'Отчество', maxLength: 100 },
  lastName: { label: 'Фамилия', maxLength: 100 },
  email: { label: 'Электронная почта', maxLength: 254 },
  phone: { label: 'Телефон', maxLength: 32 },
  telegram: { label: 'Telegram', maxLength: 64 },
  inn: { label: 'ИНН', maxLength: 12 },
  companyName: { label: 'Полное наименование', maxLength: 500 },
  shortName: { label: 'Краткое наименование', maxLength: 500 },
  kpp: { label: 'КПП', maxLength: 9 },
  ogrn: { label: 'ОГРН', maxLength: 13 },
  ogrnip: { label: 'ОГРНИП', maxLength: 15 },
  legalAddress: { label: 'Юридический адрес', maxLength: 1000 },
  registrationPlace: { label: 'Место регистрации', maxLength: 1000 },
  registeredAddress: {
    label: 'Адрес регистрации физического лица',
    maxLength: 1000,
  },
} as const;

export type CustomerFormField = keyof typeof customerFormFields;
export type CustomerFormValues = Record<CustomerFormField, string>;
export type CustomerFormErrors = Partial<Record<CustomerFormField, string>>;

export function visibleCustomerFields(type: CustomerType): CustomerFormField[] {
  return type === 'company'
    ? [
        'companyName',
        'shortName',
        'inn',
        'kpp',
        'ogrn',
        'registrationPlace',
        'legalAddress',
        'phone',
        'email',
        'telegram',
      ]
    : [
        'lastName',
        'firstName',
        'middleName',
        'inn',
        ...(type === 'entrepreneur'
          ? (['ogrnip', 'registeredAddress'] as const)
          : []),
        'phone',
        'email',
        'telegram',
      ];
}

/** Parsing requires either a complete international prefix or an explicit phone country. */
export function parseCustomerPhone(value: string, country?: string) {
  if (!/^\+?[0-9 ()-]+$/u.test(value.trim()) || value.trim().length > 32)
    return undefined;
  const region = country && isSupportedCountry(country) ? country : undefined;
  if ((country && !region) || (!value.trim().startsWith('+') && !region))
    return undefined;
  return parsePhoneNumberFromString(value.trim(), {
    defaultCountry: region,
    extract: false,
  });
}

export function customerPhoneIssue(
  value: string,
  country?: string,
): string | undefined {
  if (!value.trim()) return 'Заполните поле «Телефон».';
  const region = country && isSupportedCountry(country) ? country : undefined;
  const phone = parseCustomerPhone(value, country);
  if (!phone)
    return 'Введите номер телефона с кодом страны, например +7 999 123-45-67.';
  if (phone.number.length > 16)
    return 'В международном номере должно быть не более 15 цифр.';
  const length = validatePhoneNumberLength(
    value,
    country && isSupportedCountry(country) ? country : undefined,
  );
  if (length === 'TOO_SHORT')
    return 'Номер слишком короткий для выбранной страны.';
  if (length === 'TOO_LONG' || length === 'INVALID_LENGTH')
    return 'Проверьте длину номера для выбранной страны.';
  if (!phone.isValid() || phone.ext)
    return 'Проверьте номер телефона и код страны: такой код региона или мобильной сети не подходит.';
  if (
    region &&
    phone.country !== region &&
    !(!phone.country && phone.getPossibleCountries().includes(region))
  ) {
    const name = phone.country
      ? new Intl.DisplayNames(['ru'], { type: 'region' }).of(phone.country)
      : undefined;
    return name
      ? `Номер относится к стране «${name}». Выберите её или исправьте номер.`
      : 'Номер не соответствует выбранной стране. Проверьте страну телефонного номера.';
  }
}

function fieldError(
  field: CustomerFormField,
  input: string,
  type: CustomerType,
): string | undefined {
  const value = input.trim();
  const { label, maxLength } = customerFormFields[field];
  if (!value)
    return field === 'shortName' ? undefined : `Заполните поле «${label}».`;
  if (value.length > maxLength)
    return `Поле «${label}» должно содержать не более ${maxLength} символов.`;
  if (field === 'email' && !z.email().safeParse(value).success)
    return 'Введите корректный адрес электронной почты, например name@example.com.';
  if (field === 'inn') {
    const company = type === 'company';
    if (!(company ? /^[0-9]{10}$/u : /^[0-9]{12}$/u).test(value))
      return company
        ? 'ИНН организации должен содержать 10 цифр без пробелов.'
        : 'ИНН физического лица или ИП должен содержать 12 цифр без пробелов.';
  }
  if (field === 'telegram' && !/^@?[a-zA-Z0-9_]{3,63}$/u.test(value))
    return 'Введите имя Telegram: от 3 до 63 латинских букв, цифр или знаков подчёркивания; @ в начале необязателен.';
  const digits = { kpp: 9, ogrn: 13, ogrnip: 15 };
  if (field in digits) {
    const length = digits[field as keyof typeof digits];
    if (!/^[0-9]+$/u.test(value) || value.length !== length)
      return `${label} должен содержать ${length} цифр без пробелов.`;
  }
}

export function validateCustomerForm(
  values: CustomerFormValues,
  type: CustomerType,
  phone: { country?: string; unchangedValue?: string } = {},
): CustomerFormErrors {
  return Object.fromEntries(
    visibleCustomerFields(type).flatMap((field) => {
      if (
        field === 'phone' &&
        phone.unchangedValue !== undefined &&
        values.phone === phone.unchangedValue
      )
        return [];
      const error =
        field === 'phone'
          ? customerPhoneIssue(values.phone, phone.country)
          : fieldError(field, values[field], type);
      return error ? [[field, error]] : [];
    }),
  );
}
