import { healthResponseSchema } from '@inv/contracts';
import { describe, expect, it } from 'vitest';
import { app } from './index.ts';

describe('GET /healthz', () => {
  it('answers 200 with the contract payload', async () => {
    const res = await app.request('/healthz');
    expect(res.status).toBe(200);

    const body = healthResponseSchema.parse(await res.json());
    expect(body.status).toBe('ok');
    expect(typeof body.commit).toBe('string');
  });
});
