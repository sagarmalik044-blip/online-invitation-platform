import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';

const auth = betterAuth({
  database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
  secret: '0123456789abcdef0123456789abcdef',
  baseURL: 'https://api.invitationhub.store',
  emailAndPassword: { enabled: true },
  advanced: {
    useSecureCookies: false,
    cookies: {
      session_token: {
        name: '__Host-ws_session',
        attributes: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' },
      },
    },
  },
});

const email = `probe-${Date.now()}@example.invalid`;
const password = 'correct horse battery staple 42';

const signUp = await auth.api.signUpEmail({
  body: { email, password, name: 'Probe User' },
  asResponse: true,
});
console.log('signup status', signUp.status);
console.log(
  'signup set-cookie',
  signUp.headers.getSetCookie().map((c) => c.split('=')[0]),
);

const signIn = await auth.api.signInEmail({
  body: { email, password },
  asResponse: true,
});
console.log('signin status', signIn.status);
for (const c of signIn.headers.getSetCookie()) {
  const [pair, ...attrs] = c.split(';');
  console.log('  cookie', pair.split('=')[0], ';', attrs.map((a) => a.trim()).join('; '));
}
const cookiePair = signIn.headers
  .getSetCookie()
  .map((c) => c.split(';')[0])
  .find((c) => c.includes('session'));
console.log('cookie pair name', cookiePair?.split('=')[0]);

const session = await auth.api.getSession({ headers: new Headers({ cookie: cookiePair }) });
console.log('session user email?', session?.user?.email === email);

const signOut = await auth.api.signOut({
  headers: new Headers({ cookie: cookiePair }),
  asResponse: true,
});
console.log('signout status', signOut.status);
console.log(
  'signout set-cookie',
  signOut.headers.getSetCookie().map((c) => c.split('=')[0]),
);

const after = await auth.api.getSession({ headers: new Headers({ cookie: cookiePair }) });
console.log('after signout session', after === null ? 'null' : 'present');
