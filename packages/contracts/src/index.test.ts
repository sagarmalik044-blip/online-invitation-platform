import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './index.ts';

describe('healthResponseSchema', () => {
  it('accepts a healthy payload', () => {
    expect(healthResponseSchema.parse({ status: 'ok', commit: '70c89ea' })).toEqual({
      status: 'ok',
      commit: '70c89ea',
    });
  });

  it('rejects an unknown status', () => {
    expect(healthResponseSchema.safeParse({ status: 'down', commit: '70c89ea' }).success).toBe(
      false,
    );
  });
});
