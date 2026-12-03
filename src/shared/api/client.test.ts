import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, setImpersonationContext } from './client';

afterEach(() => {
  setImpersonationContext(undefined);
  vi.unstubAllGlobals();
});
describe('impersonation request context', () => {
  it('keeps semantic field issues and discards server text, values and malformed entries', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            errorCode: 'validation_failed',
            message: 'private SQL must match /regexp/',
            issues: [
              {
                field: 'email',
                code: 'invalid_email',
                value: 'private@email.example',
              },
              { field: 'phone', code: ['invalid'] },
              null,
            ],
          }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    try {
      await apiRequest('/customers', { method: 'POST' });
      throw new Error('Expected request failure');
    } catch (error) {
      expect(error).toMatchObject({
        status: 400,
        errorCode: 'validation_failed',
        issues: [{ field: 'email', code: 'invalid_email' }],
      });
      expect(String(error)).not.toContain('private SQL');
      expect(JSON.stringify(error)).not.toContain('private@email');
    }
  });
  it('sends multipart bytes with credentials and context without replacing the boundary header', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    setImpersonationContext('expected-context');
    const body = new FormData();
    body.append('file', new File(['original'], 'original.zip'));
    const controller = new AbortController();
    await apiRequest('/customers/12/documents', {
      method: 'POST',
      body,
      signal: controller.signal,
    });
    const request = fetch.mock.calls[0]![1];
    expect(request.body).toBe(body);
    expect(request.credentials).toBe('include');
    expect(request.headers).not.toHaveProperty('Content-Type');
    expect(request.headers['X-Impersonation-Context']).toBe('expected-context');
    expect(request.signal).toBe(controller.signal);
  });
  it('reads authorized binary originals and printable snapshots without assuming JSON', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('original', { status: 200 }))
      .mockResolvedValueOnce(new Response('<p>snapshot</p>', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const blob = await apiRequest<Blob>('/customers/12/documents/id/download', {
      method: 'POST',
      responseType: 'blob',
    });
    expect(await blob.text()).toBe('original');
    expect(
      await apiRequest('/customers/12/consents/id/preview', {
        method: 'POST',
        responseType: 'text',
      }),
    ).toBe('<p>snapshot</p>');
  });
  it('sends the expected mode on actions but lets identity probes discover authoritative state', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetch);
    setImpersonationContext('current-mode');
    await apiRequest('/sessions');
    expect(fetch.mock.calls[0]![1].headers).toEqual({
      'X-Impersonation-Context': 'current-mode',
    });
    fetch.mockResolvedValue(new Response('{}', { status: 200 }));
    await apiRequest('/auth/me');
    expect(fetch.mock.calls[1]![1].headers).toEqual({});
  });
  it('surfaces a context mismatch without retrying it under another identity', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ errorCode: 'impersonation_context_changed' }),
          { status: 409, headers: { 'content-type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetch);
    await expect(apiRequest('/sessions')).rejects.toMatchObject({
      status: 409,
      errorCode: 'impersonation_context_changed',
    });
    expect(fetch).toHaveBeenCalledOnce();
  });
});
