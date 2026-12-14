import { betterAuth } from 'better-auth';
import { getAuthTables } from 'better-auth/db';
import { memoryAdapter } from 'better-auth/adapters/memory';

import { twoFactor } from 'better-auth/plugins';
const auth = betterAuth({
  database: memoryAdapter({}),
  secret: 'x'.repeat(40),
  baseURL: 'http://localhost:3000',
  emailAndPassword: { enabled: true },
  plugins: [twoFactor()],
});
const tables = getAuthTables(auth.options);
for (const [key, t] of Object.entries(tables)) {
  console.log('MODEL', key, t.modelName);
  for (const [f, spec] of Object.entries(t.fields)) console.log('  ', f, JSON.stringify(spec));
}
