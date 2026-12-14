import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { magicLink } from 'better-auth/plugins';

const captured = { reset: null, magic: null, verify: null };

const auth = betterAuth({
  database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
  secret: '0123456789abcdef0123456789abcdef',
  baseURL: 'https://api.example.store',
  basePath: '/v1/auth',
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 10,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async (data) => {
      captured.reset = data;
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async (data) => {
      captured.verify = data;
    },
  },
  plugins: [
    magicLink({
      expiresIn: 600,
      storeToken: 'hashed',
      sendMagicLink: async (data) => {
        captured.magic = data;
      },
    }),
  ],
});

const email = `probe-${Date.now()}@example.invalid`;
const password = 'correct horse battery staple 42';

function show(label, r) {
  let cookies = [];
  try {
    cookies = r.headers.getSetCookie().map((c) => c.split(';')[0].split('=')[0]);
  } catch {
    // A Response without a header list has nothing to report; the label still prints status.
  }
  console.log(label, 'status', r.status, 'cookies', cookies.join(','));
}

const signUp = await auth.api.signUpEmail({
  body: { email, password, name: 'Probe' },
  asResponse: true,
});
show('signup', signUp);
console.log('signup body', await signUp.text());

const badIn = await auth.api.signInEmail({
  body: { email, password: 'wrong-password-123' },
  asResponse: true,
});
show('signin-bad', badIn);
console.log('signin-bad body', await badIn.text());

const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
show('signin', signIn);
const signInBody = await signIn.json();
console.log('signin body keys', Object.keys(signInBody), 'token?', typeof signInBody.token);
const cookie = signIn.headers
  .getSetCookie()
  .map((c) => c.split(';')[0])
  .find((c) => c.includes('session'));

const sess = await auth.api.getSession({ headers: new Headers({ cookie }) });
console.log(
  'session keys',
  sess && Object.keys(sess),
  'session keys',
  sess && Object.keys(sess.session),
);

const cp = await auth.api.requestPasswordReset({
  body: { email, redirectTo: '/reset' },
  asResponse: true,
});
show('forgot', cp);
console.log('forgot body', await cp.text(), 'token captured?', captured.reset?.token?.length);

const reset = await auth.api.resetPassword({
  body: { token: captured.reset.token, newPassword: 'another correct horse 43' },
  asResponse: true,
});
show('reset', reset);
console.log('reset body', await reset.text());

const oldSess = await auth.api.getSession({ headers: new Headers({ cookie }) });
console.log('old session after reset', oldSess === null ? 'null' : 'present');

const ml = await auth.api.signInMagicLink({
  body: { email, callbackURL: '/dashboard' },
  headers: new Headers({ origin: 'https://app.example.store' }),
  asResponse: true,
});
show('magic-send', ml);
console.log(
  'magic body',
  await ml.text(),
  'token captured?',
  captured.magic?.token?.length,
  'url',
  captured.magic?.url,
);

const verify = await auth.api.magicLinkVerify({
  query: { token: captured.magic.token, callbackURL: '/dashboard' },
  headers: new Headers({ origin: 'https://app.example.store' }),
  asResponse: true,
});
show('magic-verify', verify);
console.log('magic-verify location', verify.headers.get('location'));
console.log('magic-verify body', await verify.text());
const magicCookie = verify.headers
  .getSetCookie()
  .map((c) => c.split(';')[0])
  .find((c) => c.includes('session'));
const magicSess = await auth.api.getSession({ headers: new Headers({ cookie: magicCookie }) });
console.log('magic session', magicSess ? 'present' : 'null');

const replay = await auth.api.magicLinkVerify({
  query: { token: captured.magic.token },
  asResponse: true,
});
show('magic-replay', replay);
console.log('magic-replay body', await replay.text());

const ev = await auth.api.verifyEmail({
  query: { token: captured.verify.token },
  asResponse: true,
});
show('email-verify', ev);
console.log('email-verify body', await ev.text());

const out = await auth.api.signOut({
  headers: new Headers({ cookie: magicCookie }),
  asResponse: true,
});
show('signout', out);
const afterOut = await auth.api.getSession({ headers: new Headers({ cookie: magicCookie }) });
console.log('after signout', afterOut === null ? 'null' : 'present');
