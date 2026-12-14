import type { Clock } from '@inv/core';

/**
 * Structured JSON logs (Bible §21: "Structured JSON with request ID. No PII or secrets in
 * logs"). One line per event on stdout; the collector (P5-15) ships it.
 *
 * The clock is injected — `new Date()` is banned in product code by the P5-05 lint gate — so a
 * test can assert the exact line a request writes.
 */

export type LogLevel = 'info' | 'warn' | 'error';

export type LogFields = Readonly<Record<string, string | number | boolean | null | undefined>>;

export interface Logger {
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

export type LogWriter = (line: string) => void;

const writeToStdout: LogWriter = (line) => {
  process.stdout.write(`${line}\n`);
};

export function createJsonLogger(clock: Clock, write: LogWriter = writeToStdout): Logger {
  const emit = (level: LogLevel, message: string, fields: LogFields = {}): void => {
    // Fixed keys are written last so a caller cannot spoof `level`, `msg` or `time`.
    const record: Record<string, unknown> = {
      ...fields,
      time: clock.now().toISOString(),
      level,
      msg: message,
    };
    write(JSON.stringify(record));
  };

  return {
    info: (message, fields) => {
      emit('info', message, fields);
    },
    warn: (message, fields) => {
      emit('warn', message, fields);
    },
    error: (message, fields) => {
      emit('error', message, fields);
    },
  };
}

/** A logger that keeps nothing — for tests that assert on responses, not logs. */
export function createNullLogger(): Logger {
  return { info: () => undefined, warn: () => undefined, error: () => undefined };
}
