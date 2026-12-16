import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTRACTION_CONFIG, resolveExtractionConfig } from './config.ts';
import { subprocessEnv } from './env.ts';
import { workerForkOptions } from './ocr-pool.ts';

describe('narrow subprocess environment (AUD3-07 #1)', () => {
  it('forwards only allow-listed variables and drops other process variables', () => {
    const secretKey = 'IH_TEST_FORBIDDEN_SECRET';
    const keepKey = 'IH_TEST_ALLOWED_VALUE';
    process.env[secretKey] = 'should-not-leak';
    process.env[keepKey] = 'forwarded';
    try {
      const env = subprocessEnv([keepKey]);
      expect(env[keepKey]).toBe('forwarded');
      expect(env[secretKey]).toBeUndefined();
      expect(JSON.stringify(env)).not.toContain('should-not-leak');
      expect(Object.keys(env).every((key) => key === keepKey)).toBe(true);
    } finally {
      delete process.env[secretKey];
      delete process.env[keepKey];
    }
  });

  it('ships a default allow-list that never includes API secrets', () => {
    const allow = DEFAULT_EXTRACTION_CONFIG.subprocess.envAllowList;
    expect(allow).toContain('PATH');
    expect(allow).not.toContain('DATABASE_URL');
    expect(allow).not.toContain('AUTH_SECRET');
    expect(allow).not.toContain('VALKEY_URL');
    const env = subprocessEnv(allow);
    expect(Object.keys(env).every((key) => allow.includes(key))).toBe(true);
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it('lets a config override narrow the allow-list', () => {
    const config = resolveExtractionConfig({ subprocess: { envAllowList: ['PATH'] } });
    expect(config.subprocess.envAllowList).toEqual(['PATH']);
  });

  it('forks the OCR worker with the narrow allow-list (no API env inherited)', async () => {
    const secretKey = 'IH_TEST_FORK_SECRET';
    const keepKey = 'IH_TEST_FORK_KEEP';
    process.env[secretKey] = 'sentinel-should-not-leak';
    process.env[keepKey] = 'forwarded';
    const dir = await mkdtemp(path.join(tmpdir(), 'ih-env-fork-'));
    try {
      const probePath = path.join(dir, 'probe.mjs');
      await writeFile(
        probePath,
        [
          'const [keepKey, secretKey] = process.argv.slice(2);',
          "process.on('message', () => {",
          '  process.send({',
          '    keys: Object.keys(process.env),',
          '    keep: process.env[keepKey] ?? null,',
          '    secret: process.env[secretKey] ?? null,',
          '  });',
          '  process.exit(0);',
          '});',
          'process.send({ ready: true });',
        ].join('\n'),
      );
      const allow = [keepKey, ...DEFAULT_EXTRACTION_CONFIG.subprocess.envAllowList];
      const child = fork(probePath, [keepKey, secretKey], workerForkOptions(allow));
      try {
        const [ready] = await once(child, 'message');
        expect((ready as { ready?: boolean }).ready).toBe(true);
        child.send({ go: true });
        const [reply] = await once(child, 'message');
        const env = reply as { keys: string[]; keep: string | null; secret: string | null };
        expect(env.keep).toBe('forwarded');
        expect(env.secret).toBeNull();
        expect(env.keys).not.toContain(secretKey);
        expect(JSON.stringify(env.keys)).not.toContain('sentinel-should-not-leak');
      } finally {
        if (child.exitCode === null) child.kill();
      }
    } finally {
      delete process.env[secretKey];
      delete process.env[keepKey];
      await rm(dir, { recursive: true, force: true });
    }
  });
});
