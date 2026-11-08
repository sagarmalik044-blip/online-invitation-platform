import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { getInviteData } from '@/lib/invite';
import { InviteExperience } from '@/components/invite/invite-experience';
import { absoluteUrl, safeJson } from '@/lib/utils';
import { formatEventDate } from '@/lib/format';

type Props = {
  params: { slug: string };
  searchParams: { g?: string; preview?: string };
};

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const invitation = await db.invitation.findUnique({
    where: { shareSlug: params.slug },
    select: {
      published: true,
      event: {
        select: {
          title: true,
          tagline: true,
          hosts: true,
          startsAt: true,
          timezone: true,
          venueName: true,
          city: true
        }
      }
    }
  });

  if (!invitation) {
    return { title: 'Invitation not found', robots: { index: false, follow: false } };
  }

  const { event } = invitation;
  const hosts = safeJson<string[]>(event.hosts, []);
  const description =
    event.tagline ||
    `${hosts.join(' & ') || event.title} · ${formatEventDate(event.startsAt, event.timezone)}${
      event.venueName ? ` · ${event.venueName}` : ''
    }`;

  return {
    title: `${event.title} — A living invitation`,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title: event.title,
      description,
      type: 'website',
      images: [{ url: absoluteUrl(`/i/${params.slug}/opengraph-image`), width: 1200, height: 630, alt: event.title }]
    },
    twitter: {
      card: 'summary_large_image',
      title: event.title,
      description,
      images: [{ url: absoluteUrl(`/i/${params.slug}/opengraph-image`), alt: event.title }]
    }
  };
}

export default async function InvitePage({ params, searchParams }: Props) {
  const headerList = headers();
  const user = await getCurrentUser();
  const guestToken = typeof searchParams.g === 'string' ? searchParams.g : undefined;
  const preview = searchParams.preview === '1';

  const data = await getInviteData(params.slug, {
    guestToken,
    preview,
    userId: user?.id,
    ip: headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? headerList.get('x-real-ip') ?? undefined,
    userAgent: headerList.get('user-agent') ?? undefined,
    referrer: headerList.get('referer') ?? undefined
  });

  if (!data) notFound();

  return <InviteExperience data={data} />;
}
