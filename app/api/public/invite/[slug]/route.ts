import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { safeJson } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/**
 * The smallest public projection needed by the social preview image.
 * Only published invitations are exposed; the guest list, RSVPs and wishes
 * are never part of this response.
 */
export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  const invitation = await db.invitation
    .findUnique({
      where: { shareSlug: params.slug },
      select: {
        published: true,
        templateSlug: true,
        event: {
          select: {
            title: true,
            hosts: true,
            startsAt: true,
            timezone: true,
            venueName: true,
            city: true,
            status: true
          }
        }
      }
    })
    .catch(() => null);

  if (!invitation || !invitation.published || invitation.event.status !== 'PUBLISHED') {
    return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
  }

  return NextResponse.json(
    {
      title: invitation.event.title,
      hosts: safeJson<string[]>(invitation.event.hosts, []),
      startsAt: invitation.event.startsAt.toISOString(),
      timezone: invitation.event.timezone,
      venueName: invitation.event.venueName,
      city: invitation.event.city,
      templateSlug: invitation.templateSlug
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400'
      }
    }
  );
}
