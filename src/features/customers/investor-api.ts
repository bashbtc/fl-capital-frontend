import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api/client';
import { protectedRequest } from '@/features/auth/auth-api';
import type {
  InvestorSummaryDto,
  InvestorTestPageDto,
  InvestorTestDetailDto,
  InvestorDocumentDto,
  InvestorPreviewDto,
  GenerateInvestorDocumentDto,
  AttachInvestorScanDto,
  CompleteInvestorTestDto,
  ChangeInvestorQualificationDto,
} from '@/shared/api/generated';
const path = (id: number) => `/customers/${id}/investor`;
function request<T>(
  url: string,
  options: Parameters<typeof apiRequest>[1] = {},
) {
  return protectedRequest(() => apiRequest<T>(url, options));
}
export const investorApi = {
  summary: (id: number, signal?: AbortSignal) =>
    request<InvestorSummaryDto>(path(id), { signal }),
  tests: (id: number, cursor?: string, signal?: AbortSignal) =>
    request<InvestorTestPageDto>(
      `${path(id)}/tests?limit=10${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
      { signal },
    ),
  detail: (id: number, attemptId: string, signal?: AbortSignal) =>
    request<InvestorTestDetailDto>(`${path(id)}/tests/${attemptId}`, {
      signal,
    }),
  create: (id: number, requestId: string) =>
    request<InvestorTestDetailDto>(`${path(id)}/tests`, {
      method: 'POST',
      body: { requestId },
    }),
  generate: (
    id: number,
    attemptId: string,
    body: GenerateInvestorDocumentDto,
  ) =>
    request<InvestorDocumentDto>(`${path(id)}/tests/${attemptId}/documents`, {
      method: 'POST',
      body,
    }),
  preview: (id: number, documentId: string, signal?: AbortSignal) =>
    request<InvestorPreviewDto>(`${path(id)}/documents/${documentId}/preview`, {
      method: 'POST',
      signal,
    }),
  attach: (id: number, attemptId: string, body: AttachInvestorScanDto) =>
    request<InvestorTestDetailDto>(
      `${path(id)}/tests/${attemptId}/attachments`,
      { method: 'POST', body },
    ),
  unlink: (
    id: number,
    attemptId: string,
    attachmentId: string,
    attemptVersion: number,
  ) =>
    request<InvestorTestDetailDto>(
      `${path(id)}/tests/${attemptId}/attachments/${attachmentId}`,
      { method: 'DELETE', body: { attemptVersion } },
    ),
  complete: (id: number, attemptId: string, body: CompleteInvestorTestDto) =>
    request<InvestorTestDetailDto>(`${path(id)}/tests/${attemptId}/complete`, {
      method: 'POST',
      body,
    }),
  cancel: (id: number, attemptId: string, attemptVersion: number) =>
    request<InvestorTestDetailDto>(`${path(id)}/tests/${attemptId}/cancel`, {
      method: 'POST',
      body: { attemptVersion },
    }),
  change: (id: number, body: ChangeInvestorQualificationDto) =>
    request<InvestorSummaryDto>(`${path(id)}/qualification`, {
      method: 'PATCH',
      body,
    }),
};
export const investorSummaryOptions = (customerId: number) =>
  queryOptions({
    queryKey: ['customers', customerId, 'investor'] as const,
    queryFn: ({ signal }) => investorApi.summary(customerId, signal),
  });
export const investorFormLabels: Record<
  GenerateInvestorDocumentDto['kind'],
  string
> = {
  testing_application: 'Заявление на тестирование',
  questionnaire: 'Тест',
  testing_decision: 'Решение по результатам тестирования',
  risk_notice: 'Уведомление о рисках',
  qualification_notice:
    'Уведомление о последствиях признания квалифицированным инвестором',
  annual_notice: 'Ежегодное информационное сообщение',
  testing_result_notice: 'Уведомление об оценке результатов тестирования',
};
export const investorRoleLabels: Record<AttachInvestorScanDto['role'], string> =
  {
    package: 'Общий скан пакета',
    application: 'Заявление',
    questionnaire: 'Заполненный тест',
    decision: 'Решение',
    notification: 'Уведомление',
    evidence: 'Подтверждающий документ',
  };
