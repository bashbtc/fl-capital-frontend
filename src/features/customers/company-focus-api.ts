import { apiRequest } from '@/shared/api/client';
import { protectedRequest } from '@/features/auth/auth-api';
import type {
  CompanyCheckDto,
  CompanyMethodDto,
  CompanyChecksPageDto,
  CompanyCheckRevealDto,
  CompanyCallsPageDto,
  CompanyCallRevealDto,
  StartCompanyCheckDto,
} from '@/shared/api/generated';

const base = (id: number) => '/customers/' + id + '/company-checks';
const query = (cursor?: number) => (cursor ? '?cursor=' + cursor : '');

function request<T>(url: string, options?: Parameters<typeof apiRequest>[1]) {
  return protectedRequest(() => apiRequest<T>(url, options));
}

export const focusApi = {
  history: (id: number, cursor?: number, signal?: AbortSignal) =>
    request<CompanyChecksPageDto>(base(id) + query(cursor), { signal }),
  start: (id: number, body: StartCompanyCheckDto) =>
    request<CompanyCheckDto>(base(id), { method: 'POST', body }),
  reveal: (id: number, checkId: number, signal: AbortSignal) =>
    request<CompanyCheckRevealDto>(base(id) + '/' + checkId + '/reveal', {
      method: 'POST',
      signal,
    }),
  requests: (
    id: number,
    checkId: number,
    cursor?: number,
    signal?: AbortSignal,
  ) =>
    request<CompanyCallsPageDto>(
      base(id) + '/' + checkId + '/requests' + query(cursor),
      { signal },
    ),
  response: (
    id: number,
    checkId: number,
    requestId: number,
    signal: AbortSignal,
  ) =>
    request<CompanyCallRevealDto>(
      base(id) + '/' + checkId + '/requests/' + requestId + '/reveal',
      { method: 'POST', signal },
    ),
};

export const methodLabel: Record<CompanyMethodDto['method'], string> = {
  req: 'Реквизиты и статус',
  egrDetails: 'Сведения ЕГРЮЛ',
  legalAnalytics: 'Юридические признаки',
  bankruptcyAnalytics: 'Признаки банкротства',
};
