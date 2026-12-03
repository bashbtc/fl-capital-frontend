import { createHash, createHmac } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export function totp(
  secret: string,
  step = Math.floor(Date.now() / 30_000),
): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of secret.replace(/=+$/u, ''))
    bits += alphabet.indexOf(char.toUpperCase()).toString(2).padStart(5, '0');
  const bytes = Buffer.from(
    (bits.match(/.{8}/gu) ?? []).map((byte) => Number.parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', bytes).update(counter).digest();
  const offset = digest[digest.length - 1]! & 15;
  return String(
    (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000,
  ).padStart(6, '0');
}

/** Real TOTP replay prevention spans tests sharing the prepared administrator. */
export async function freshTotp(secret: string): Promise<string> {
  const path = resolve('.e2e-live/admin-totp-usage.json');
  const fingerprint = createHash('sha256').update(secret).digest('hex');
  const contents = await readFile(path, 'utf8').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    },
  );
  const record = contents
    ? (JSON.parse(contents) as { fingerprint: unknown; step: unknown })
    : null;
  const previous =
    record?.fingerprint === fingerprint &&
    typeof record.step === 'number' &&
    Number.isSafeInteger(record.step)
      ? record.step
      : undefined;
  if (previous !== undefined) {
    await expect
      .poll(() => Math.floor(Date.now() / 30000), { timeout: 35000 })
      .toBeGreaterThan(previous);
  }
  const step = Math.floor(Date.now() / 30000);
  await writeFile(path, JSON.stringify({ fingerprint, step }), { mode: 0o600 });
  return totp(secret, step);
}

const port = Number(process.env.E2E_API_PORT ?? '3101');
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('E2E_API_PORT must be an integer between 1 and 65535.');
export const apiOrigin = `http://localhost:${port}`;

/** Uses the disposable backend's real generated administrator and real MFA. */
export async function signInAdministrator(page: Page): Promise<void> {
  const admin = JSON.parse(
    await readFile('.e2e-live/credentials.json', 'utf8'),
  ) as { email: string; password: string; secret: string };
  const code = await freshTotp(admin.secret);
  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill(admin.email);
  await page.getByLabel('Пароль', { exact: true }).fill(admin.password);
  const challenge = page.waitForResponse(
    (response) =>
      response.url() === `${apiOrigin}/auth/sign-in` &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  expect((await challenge).status()).toBe(401);
  await page.getByLabel('Код подтверждения').fill(code);
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();
}
