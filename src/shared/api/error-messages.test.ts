import { describe, expect, it } from 'vitest';
import { ApiError } from './client';
import {
  apiErrorMessage,
  ERROR_MESSAGES,
  fieldIssueMessage,
} from './error-messages';

describe('Russian application error presentation', () => {
  it('has Russian presentation for every registered code', () => {
    for (const [code, message] of Object.entries(ERROR_MESSAGES)) {
      expect(message).toMatch(/[А-Яа-яЁё]/u);
      expect(apiErrorMessage(new ApiError(400, code))).toBe(message);
    }
  });
  it('does not render unexpected server/JavaScript messages or unknown codes', () => {
    const privateText = 'private SQL must match /regexp/';
    expect(apiErrorMessage(new Error(privateText), 'Повторите попытку.')).toBe(
      'Повторите попытку.',
    );
    expect(
      apiErrorMessage(new ApiError(400, privateText), 'Проверьте данные.'),
    ).toBe('Проверьте данные.');
    expect(apiErrorMessage(new ApiError(429))).toBe(
      ERROR_MESSAGES.rate_limit_exceeded,
    );
    expect(apiErrorMessage(new ApiError(503))).toBe(
      ERROR_MESSAGES.service_unavailable,
    );
    expect(apiErrorMessage(new ApiError(500))).toBe(
      ERROR_MESSAGES.internal_error,
    );
    expect(apiErrorMessage(new ApiError(403))).toBe(ERROR_MESSAGES.forbidden);
  });
  it('uses field labels and semantic issues rather than technical constraints', () => {
    expect(
      fieldIssueMessage(
        { field: 'phone', code: 'unknown future code' },
        'Телефон',
      ),
    ).toBe('Проверьте поле «Телефон».');
    expect(
      fieldIssueMessage({ field: 'email', code: 'already_exists' }, 'Почта'),
    ).toContain('уже используется');
    expect(
      fieldIssueMessage({ field: 'email', code: 'invalid_email' }, 'Почта'),
    ).toContain('name@example.com');
    expect(
      fieldIssueMessage({ field: 'firstName', code: 'required' }, 'Имя'),
    ).toBe('Заполните поле «Имя».');
    expect(
      fieldIssueMessage({ field: 'inn', code: 'invalid_format' }, 'ИНН'),
    ).toBe('Проверьте поле «ИНН».');
  });
});
