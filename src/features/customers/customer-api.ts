import { apiRequest } from '@/shared/api/client';
import { protectedRequest } from '@/features/auth/auth-api';
import type {
  CustomerDetailResponseDto,
  CustomerPageResponseDto,
  CustomerConfigurationResponseDto,
  CustomerReadinessDto,
  CustomerNotePageResponseDto,
  CustomerActivityPageDto,
  CustomerConsentResponseDto,
  DocumentFileResponseDto,
  CreateCustomerDto,
  UpdateCustomerDto,
  CustomerIdentityInputDto,
  RepresentativeInputDto,
  BankAccountInputDto,
  CustomerQuestionnaireDto,
  CustomerReviewInputDto,
  CustomerWalletInputDto,
  KycPageDto,
  KycCheckDto,
  KycReportDto,
  StartKycDto,
  KycExchangePageDto,
  KycExchangeRevealDto,
} from '@/shared/api/generated';

export type Customer = CustomerDetailResponseDto;
export type CustomerType = Customer['customerType'];
export type Identity = Omit<CustomerIdentityInputDto, 'version'>;
export type {
  CreateCustomerDto,
  UpdateCustomerDto,
  RepresentativeInputDto,
  BankAccountInputDto,
  CustomerQuestionnaireDto,
  CustomerReviewInputDto,
  CustomerWalletInputDto,
};
export const customerKeys = {
  all: ['customers'] as const,
  detail: (id: number) => ['customers', 'detail', id] as const,
};

function request<T>(
  path: string,
  options: Parameters<typeof apiRequest>[1] = {},
) {
  return protectedRequest(() => apiRequest<T>(path, options));
}
const base = (id: number) => `/customers/${id}`;
export const customersApi = {
  kyc: (id: number, personId: number, cursor?: string, signal?: AbortSignal) =>
    request<KycPageDto>(
      `${base(id)}/kyc?personId=${personId}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
      { signal },
    ),
  kycResponses: (
    id: number,
    checkId: string,
    cursor?: string,
    signal?: AbortSignal,
  ) =>
    request<KycExchangePageDto>(
      `${base(id)}/kyc/${checkId}/responses${cursor ? '?cursor=' + encodeURIComponent(cursor) : ''}`,
      { signal },
    ),
  revealKycResponse: (
    id: number,
    checkId: string,
    exchangeId: string,
    signal?: AbortSignal,
  ) =>
    request<KycExchangeRevealDto>(
      `${base(id)}/kyc/${checkId}/responses/${exchangeId}/reveal`,
      { method: 'POST', signal },
    ),
  startKyc: (id: number, body: StartKycDto) =>
    request<KycCheckDto>(`${base(id)}/kyc`, { method: 'POST', body }),
  revealKyc: (id: number, checkId: string, signal?: AbortSignal) =>
    request<KycReportDto>(`${base(id)}/kyc/${checkId}/reveal`, {
      method: 'POST',
      signal,
    }),
  resolveKyc: (id: number, checkId: string) =>
    request<KycCheckDto>(`${base(id)}/kyc/${checkId}/resolve`, {
      method: 'POST',
      body: { acknowledged: true },
    }),
  list: (query: URLSearchParams, signal?: AbortSignal) =>
    request<CustomerPageResponseDto>(`/customers?${query}`, { signal }),
  get: (id: number, signal?: AbortSignal) =>
    request<Customer>(base(id), { signal }),
  configuration: () =>
    request<CustomerConfigurationResponseDto>('/customers/configuration'),
  create: (body: CreateCustomerDto) =>
    request<Customer>('/customers', { method: 'POST', body }),
  update: (id: number, body: UpdateCustomerDto) =>
    request<Customer>(base(id), { method: 'PATCH', body }),
  representative: (
    id: number,
    body: RepresentativeInputDto,
    personId?: number,
    version?: number,
  ) =>
    request(`${base(id)}/representatives${personId ? `/${personId}` : ''}`, {
      method: personId ? 'PATCH' : 'POST',
      body: personId ? { ...body, version } : body,
    }),
  bankAccount: (
    id: number,
    body: BankAccountInputDto,
    accountId?: number,
    version?: number,
  ) =>
    request(`${base(id)}/bank-accounts${accountId ? `/${accountId}` : ''}`, {
      method: accountId ? 'PATCH' : 'POST',
      body: accountId ? { ...body, version } : body,
    }),
  questionnaire: (id: number, body: CustomerQuestionnaireDto) =>
    request(`${base(id)}/questionnaire`, { method: 'PUT', body }),
  notes: (id: number, cursor?: string) =>
    request<CustomerNotePageResponseDto>(
      `${base(id)}/notes?limit=25${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  note: (id: number, text: string) =>
    request(`${base(id)}/notes`, { method: 'POST', body: { text } }),
  reveal: (id: number, personId: number) =>
    request<Identity>(
      `${base(id)}/persons/${personId}/identity-document/reveal`,
      { method: 'POST' },
    ),
  identity: (id: number, personId: number, body: CustomerIdentityInputDto) =>
    request(`${base(id)}/persons/${personId}/identity-document`, {
      method: 'PUT',
      body,
    }),
  review: (id: number, body: CustomerReviewInputDto) =>
    request(`${base(id)}/reviews`, { method: 'POST', body }),
  wallet: (id: number, body: CustomerWalletInputDto) =>
    request(`${base(id)}/wallets`, { method: 'POST', body }),
  deleteWallet: (id: number, walletId: number, version: number) =>
    request(`${base(id)}/wallets/${walletId}`, {
      method: 'DELETE',
      body: { version },
    }),
  revealHistory: (id: number, eventId: string) =>
    request<import('@/shared/api/generated').CustomerHistoryRevealDto>(
      `${base(id)}/activity/${eventId}/reveal`,
      { method: 'POST' },
    ),
  readiness: (id: number, representativeId?: number) =>
    request<CustomerReadinessDto>(
      `${base(id)}/readiness${representativeId ? `?representativeId=${representativeId}` : ''}`,
    ),
  activity: (id: number, cursor?: string) =>
    request<CustomerActivityPageDto>(
      `${base(id)}/activity?limit=25${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  upload: (
    id: number,
    kind: DocumentFileResponseDto['kind'],
    file: File,
    personId?: number,
  ) => {
    const body = new FormData();
    body.append('kind', kind);
    if (personId) body.append('representativeId', String(personId));
    body.append('file', file);
    return request<DocumentFileResponseDto>(`${base(id)}/documents`, {
      method: 'POST',
      body,
    });
  },
  finalize: (id: number, fileId: string) =>
    request(`${base(id)}/documents/${fileId}/finalize`, { method: 'POST' }),
  download: (id: number, fileId: string) =>
    request<Blob>(`${base(id)}/documents/${fileId}/download`, {
      method: 'POST',
      responseType: 'blob',
    }),
  consent: (id: number, representativeId?: number) =>
    request<CustomerConsentResponseDto>(`${base(id)}/consents`, {
      method: 'POST',
      body: { representativeId },
    }),
  preview: (id: number, consentId: string) =>
    request<string>(`${base(id)}/consents/${consentId}/preview`, {
      method: 'POST',
      responseType: 'text',
    }),
  attach: (id: number, consentId: string, fileId: string) =>
    request(`${base(id)}/consents/${consentId}/signed-file`, {
      method: 'POST',
      body: { fileId },
    }),
};

export const customerTypeLabels: Record<CustomerType, string> = {
  individual: 'Физическое лицо',
  self_employed: 'Самозанятый',
  entrepreneur: 'ИП',
  company: 'Организация',
};
export const reviewStateLabels: Record<string, string> = {
  not_started: 'Не начата',
  in_review: 'На проверке',
  passed: 'Пройдена',
  attention: 'Требует внимания',
};
export const reviewKindLabels: Record<string, string> = {
  kyc: 'KYC',
  identity_document: 'Удостоверяющий документ',
  representative_authority: 'Полномочия представителя',
  npd: 'Статус НПД',
};
export const documentKindLabels: Record<
  DocumentFileResponseDto['kind'],
  string
> = {
  consent: 'Согласие',
  identity: 'Удостоверяющий документ',
  charter: 'Устав',
  authority: 'Полномочия',
  other: 'Другое',
};
export const customerActionLabels: Record<string, string> = {
  'customer.investor_test_created': 'Создана попытка тестирования инвестора',
  'customer.investor_test_cancelled': 'Попытка тестирования инвестора отменена',
  'customer.investor_test_completed':
    'Сохранено решение по тестированию инвестора',
  'customer.investor_status_changed': 'Изменён статус инвестора',
  'customer.investor_document_generated': 'Сформирован документ инвестора',
  'customer.investor_document_viewed': 'Открыт документ инвестора для печати',
  'customer.investor_scan_attached': 'Прикреплён подписанный скан инвестора',
  'customer.investor_scan_unlinked': 'Убрана связь подписанного скана',

  'customer.company_check_started': 'Запрошена проверка Контур.Фокуса',
  'customer.company_check_report_viewed': 'Раскрыт отчёт Контур.Фокуса',
  'customer.company_check_response_viewed':
    'Раскрыт исходный ответ Контур.Фокуса',
  'customer.company_check_request_started': 'Отправлен запрос в Контур.Фокус',
  'customer.company_check_response_recorded': 'Сохранён ответ Контур.Фокуса',
  'customer.company_check_completed': 'Проверка Контур.Фокуса завершена',
  'customer.company_check_failed':
    'Проверка Контур.Фокуса завершена без отчёта',
  'customer.kyc_requested': 'Запрошена проверка Beorg',
  'customer.kyc_submission_started': 'Паспорт отправляется на проверку Beorg',
  'customer.kyc_submitted': 'Beorg принял паспорт на проверку',
  'customer.kyc_completed': 'Получен отчёт Beorg',
  'customer.kyc_failed': 'Проверка Beorg требует внимания',
  'customer.kyc_report_viewed': 'Раскрыты значения отчёта Beorg',
  'customer.kyc_submission_resolved':
    'Разрешён повторный запуск проверки Beorg',
  'customer.kyc_response_received': 'Сохранён ответ Beorg',
  'customer.kyc_response_viewed': 'Раскрыт полный ответ Beorg',
  'customer.created': 'Клиент создан',
  'customer.updated': 'Карточка изменена',
  'customer.type_changed': 'Тип клиента изменён',
  'customer.representative_added': 'Представитель добавлен',
  'customer.representative_updated': 'Представитель изменён',
  'customer.identity_document_updated': 'Документ личности обновлён',
  'customer.pii_viewed': 'Раскрыты персональные данные',
  'customer.review_recorded': 'Сохранено решение проверки',
  'customer.bank_account_added': 'Реквизиты добавлены',
  'customer.bank_account_updated': 'Реквизиты изменены',
  'customer.questionnaire_updated': 'Анкета сохранена',
  'customer.note_added': 'Комментарий добавлен',
  'customer.wallet_deleted': 'Кошелёк удалён',
  'customer.audit_changes_viewed': 'Раскрыты подробности изменений',
  'customer.wallet_added': 'Кошелёк добавлен',
  'customer.wallet_verified': 'Владение кошельком подтверждено',
  'customer.wallet_revoked': 'Подтверждение кошелька отозвано',
  'customer.ownership_revision_saved': 'Сохранена версия структуры владения',
  'customer.ownership_details_viewed': 'Раскрыта структура владения',
  'customer.ownership_evidence_viewed': 'Открыты документы о владении',
  'customer.document_uploaded': 'Оригинал файла загружен',
  'customer.document_stored': 'Файл сохранён',
  'customer.document_checked': 'Проверка файла завершена',
  'customer.document_downloaded': 'Разрешено скачивание оригинала',
  'customer.consent_generated': 'Согласие сформировано',
  'customer.consent_viewed': 'Согласие открыто для печати',
  'customer.consent_signed_file_added': 'Подписанное согласие прикреплено',
};
