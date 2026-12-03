import { describe, expect, it } from 'vitest';
import { customerPhoneIssue, parseCustomerPhone } from './customer-form';

describe('customer phone numbering plans', () => {
  it.each([
    ['RU', '+79991234567'],
    ['KZ', '+77711234567'],
    ['KZ', '+77172123456'],
    ['BY', '+375291234567'],
    ['UZ', '+998901234567'],
    ['GB', '+442079460018'],
    ['US', '+12133734253'],
    ['DE', '+4930123456'],
  ])('accepts a valid %s numbering range: %s', (country, value) => {
    expect(customerPhoneIssue(value, country)).toBeUndefined();
  });
  it.each([
    ['RU', '+711111111111111'],
    ['RU', '+71111111111'],
    ['BY', '+37529123456'],
    ['GB', '+4420794600189'],
    ['RU', '+999123456789'],
    ['RU', '+79991234567 ext 2'],
  ])(
    'rejects an invalid prefix, length or input for %s: %s',
    (country, value) => {
      expect(customerPhoneIssue(value, country)).toEqual(expect.any(String));
    },
  );
  it('explains a mismatch within the shared +7 numbering zone', () => {
    expect(customerPhoneIssue('+79991234567', 'KZ')).toContain('Россия');
    expect(customerPhoneIssue('+77711234567', 'RU')).toContain('Казахстан');
  });
  it('supports a national trunk prefix only with explicit country context', () => {
    expect(parseCustomerPhone('8 (771) 123-45-67', 'KZ')?.number).toBe(
      '+77711234567',
    );
    expect(customerPhoneIssue('8 (771) 123-45-67', 'KZ')).toBeUndefined();
    expect(customerPhoneIssue('8 (771) 123-45-67')).toEqual(expect.any(String));
  });
  it('supports non-geographic international numbers without inventing a country', () => {
    expect(customerPhoneIssue('+80012345678')).toBeUndefined();
    expect(parseCustomerPhone('+80012345678')?.country).toBeUndefined();
  });
});
