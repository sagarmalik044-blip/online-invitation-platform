import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { Logger } from './logger.ts';
import type { MetricsRegistry } from './metrics.ts';

/**
 * The worker's Prometheus scrape endpoint, bound to loopback only (the VM's collector
 * scrapes it; nothing public). `/metrics` is the standard text exposition, `/healthz` is a
 * process-only liveness answer used by the local proofs to wait for boot.
 */

export interface MetricsServerOptions {
  readonly registry: MetricsRegistry;
  readonly port: number;
  readonly host?: string;
  readonly logger: Logger;
}

export interface MetricsServer {
  readonly port: number;
  readonly url: string;
  close(): Promise<void>;
}

export async function startMetricsServer(options: MetricsServerOptions): Promise<MetricsServer> {
  const host = options.host ?? '127.0.0.1';

  const handler = (request: IncomingMessage, response: ServerResponse): void => {
    const url = request.url ?? '/';
    if (url === '/metrics') {
      const body = options.registry.render();
      response.writeHead(200, {
        'content-type': 'text/plain; version=0.0.4; charset=utf-8',
        'content-length': Buffer.byteLength(body),
      });
      response.end(body);
      return;
    }
    if (url === '/healthz') {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('ok\n');
      return;
    }
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('not found\n');
  };

  const server: Server = createServer(handler);

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(options.port, host);
  });

  const address = server.address();
  const boundPort = typeof address === 'object' && address !== null ? address.port : options.port;
  options.logger.info('worker.metrics_listening', { host, port: boundPort });

  return {
    port: boundPort,
    url: `http://${host}:${boundPort}`,
    async close(): Promise<void> {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error === undefined ? resolve() : reject(error)));
      });
    },
  };
}
