import { afterEach, describe, expect, it } from 'vitest';
import { mockActivity } from './mock-activity';

afterEach(() => mockActivity.reset());

describe('mock administrator activity', () => {
  it('shows stable history and records only the selected user’s mock actions', async () => {
    expect(await mockActivity.list('demo-001')).toHaveLength(4);
    mockActivity.record('demo-001', '2FA сброшена', 'Причина: потерян телефон');
    const activity = await mockActivity.list('demo-001');
    expect(activity[0]).toMatchObject({
      event: '2FA сброшена',
      details: 'Причина: потерян телефон',
    });
    expect(await mockActivity.list('demo-002')).not.toContainEqual(activity[0]);
    mockActivity.reset();
    expect(await mockActivity.list('demo-001')).toHaveLength(4);
  });
});
