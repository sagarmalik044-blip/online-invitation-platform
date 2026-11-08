import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { absoluteUrl } from '@/lib/utils';
import { guestLimitFor, getPlan } from '@/lib/plans';

type Params = { params: { id: string } };

export async function POST(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to publish', 401);

  const event = await db.event.findFirst({
    where: { id: params.id, ownerId: session.id },
    include: { invitation: true }
  });
  if (!event) return apiError('Event not found', 404);
  if (!event.invitation) return apiError('This event has no invitation yet.', 400);

  const guestCount = await db.guest.count({ where: { eventId: event.id } });
  const limit = guestLimitFor(event.plan);
  if (guestCount > limit) {
    return apiError(
      `Your plan allows ${limit} guests and this event has ${guestCount}. Upgrade the plan or trim the guest list before publishing.`,
      409
    );
  }

  const updated = await db.event.update({
    where: { id: event.id },
    data: {
      status: 'PUBLISHED',
      invitation: {
        update: {
          published: true,
          publishedAt: event.invitation.publishedAt ?? new Date()
        }
      }
    },
    include: { invitation: true }
  });

  return json({
    published: true,
    url: absoluteUrl(`/i/${updated.invitation?.shareSlug ?? ''}`),
    shareSlug: updated.invitation?.shareSlug,
    plan: getPlan(event.plan).name
  });
}
