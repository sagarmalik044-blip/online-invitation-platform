import { describe, expect, it } from 'vitest';
import { parseEnv } from './index.ts';

describe('parseEnv', () => {
  it('applies safe defaults', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      GIT_COMMIT: 'unknown',
    });
  });

  it('rejects an invalid port', () => {
    expect(() => parseEnv({ PORT: '70000' })).toThrow(/Invalid environment/);
  });
});
