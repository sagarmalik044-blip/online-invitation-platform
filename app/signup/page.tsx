import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth/auth-shell';
import { SignupForm } from '@/components/auth/signup-form';
import { getCurrentUser } from '@/lib/session';
import { getTemplate } from '@/lib/templates';

export const metadata: Metadata = {
  title: 'Create your studio',
  description: 'Start a Katha living invitation for your celebration. Free for 25 guests.',
  robots: { index: false, follow: false }
};

export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams
}: {
  searchParams: { template?: string; type?: string; plan?: string; callbackUrl?: string };
}) {
  const user = await getCurrentUser();
  if (user) redirect('/dashboard');

  const template = searchParams.template ? getTemplate(searchParams.template) : null;
  const callbackUrl =
    searchParams.callbackUrl && searchParams.callbackUrl.startsWith('/') && !searchParams.callbackUrl.startsWith('//')
      ? searchParams.callbackUrl
      : undefined;

  return (
    <AuthShell
      eyebrow={template ? `Starting with ${template.name}` : 'A fresh chapter'}
      title={
        <>
          Start your
          <br />
          <span className="italic-accent text-vermilion">story.</span>
        </>
      }
      description={
        template
          ? `${template.name} will be waiting in your studio. Add the details, invite your people and publish when it feels right.`
          : 'Create a free studio, start with any of the eight designs, and publish when the invitation sounds like you.'
      }
      footer={
        <>
          Already have a studio?{' '}
          <Link href="/login" className="link-underline font-medium text-ink">
            Sign in
          </Link>
        </>
      }
    >
      {template ? (
        <div className="mb-5 flex items-center justify-between border border-line bg-paper-light px-3 py-2.5">
          <div>
            <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-ink-faint">Pre-selected design</p>
            <p className="mt-0.5 font-display text-lg leading-none">{template.name}</p>
          </div>
          <span className="font-devanagari text-sm text-vermilion">{template.nativeName}</span>
        </div>
      ) : null}
      <SignupForm
        template={template?.slug}
        eventType={template?.occasion}
        plan={searchParams.plan}
        callbackUrl={callbackUrl}
      />
    </AuthShell>
  );
}
