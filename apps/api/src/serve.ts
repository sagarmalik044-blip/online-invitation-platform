import { serve } from '@hono/node-server';
import { app, env } from './index.ts';

// The only process entry point. `node src/serve.ts` runs TypeScript directly
// (Node 24 type stripping; the code stays erasable-syntax-only, see tsconfig.base.json).
serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`api listening on http://localhost:${info.port}`);
});
