import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth/auth-shell';
import { LoginForm } from '@/components/auth/login-form';
import { getCurrentUser } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your Katha host studio.',
  robots: { index: false, follow: false }
};

export const dynamic = 'force-dynamic';

function safeCallback(value?: string) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  return value;
}

export default async function LoginPage({
  searchParams
}: {
  searchParams: { callbackUrl?: string; error?: string };
}) {
  const user = await getCurrentUser();
  if (user) redirect('/dashboard');
  const callbackUrl = safeCallback(searchParams.callbackUrl);

  return (
    <AuthShell
      eyebrow="The host studio"
      title={
        <>
          Welcome
          <br />
          <span className="italic-accent text-vermilion">back.</span>
        </>
      }
      description="Your events, guests, replies and wishes are exactly where you left them."
      footer={
        <>
          New to Katha?{' '}
          <Link href="/signup" className="link-underline font-medium text-ink">
            Create your studio
          </Link>
        </>
      }
    >
      {searchParams.error ? (
        <p className="mb-4 border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-[11px] leading-relaxed text-vermilion">
          The sign-in attempt could not be completed. Please try again.
        </p>
      ) : null}
      <LoginForm callbackUrl={callbackUrl} />
    </AuthShell>
  );
}
