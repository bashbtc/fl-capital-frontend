import { protectedRequest } from '@/features/auth/auth-api';
import { apiRequest } from '@/shared/api/client';
import type {
  DocumentFileResponseDto,
  OwnershipEvidencePageDto,
  OwnershipHistoryDto,
  OwnershipRevealDto,
  OwnershipRevisionDto,
  OwnershipSummaryDto,
  SaveOwnershipDto,
} from '@/shared/api/generated';

const base = (id: number) => '/customers/' + id + '/ownership';
function request<T>(path: string, options?: Parameters<typeof apiRequest>[1]) {
  return protectedRequest(() => apiRequest<T>(path, options));
}

export const ownershipApi = {
  summary: (id: number, signal?: AbortSignal) =>
    request<OwnershipSummaryDto>(base(id), { signal }),
  history: (id: number, before?: number, signal?: AbortSignal) =>
    request<OwnershipHistoryDto>(
      base(id) + '/history' + (before ? '?before=' + before : ''),
      { signal },
    ),
  reveal: (id: number, revision: number, signal: AbortSignal) =>
    request<OwnershipRevealDto>(
      base(id) + '/revisions/' + revision + '/reveal',
      { method: 'POST', signal },
    ),
  save: (id: number, body: SaveOwnershipDto, signal: AbortSignal) =>
    request<OwnershipRevisionDto>(base(id), { method: 'PUT', body, signal }),
  evidence: (id: number, signal: AbortSignal, before?: string) =>
    request<OwnershipEvidencePageDto>(
      base(id) +
        '/evidence/reveal' +
        (before ? '?before=' + encodeURIComponent(before) : ''),
      { method: 'POST', signal },
    ),
  upload: (id: number, file: File, signal: AbortSignal) => {
    const body = new FormData();
    body.append('kind', 'ownership');
    body.append('file', file);
    return request<DocumentFileResponseDto>('/customers/' + id + '/documents', {
      method: 'POST',
      body,
      signal,
    });
  },
  finalize: (id: number, fileId: string, signal: AbortSignal) =>
    request<DocumentFileResponseDto>(
      '/customers/' + id + '/documents/' + fileId + '/finalize',
      { method: 'POST', signal },
    ),
  download: (id: number, fileId: string, signal: AbortSignal) =>
    request<Blob>('/customers/' + id + '/documents/' + fileId + '/download', {
      method: 'POST',
      responseType: 'blob',
      signal,
    }),
};
