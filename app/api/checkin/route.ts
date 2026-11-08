import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { checkinSchema } from '@/lib/validation';
import { hashToken } from '@/lib/crypto';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to use the check-in desk', 401);

  const body = await readJson(req);
  const parsed = checkinSchema.safeParse(body);
  if (!parsed.success) return apiError('Check the guest details', 422, parsed.error.flatten().fieldErrors);
  const input = parsed.data;

  const event = await db.event.findFirst({
    where: { id: input.eventId, ownerId: session.id },
    select: { id: true, title: true }
  });
  if (!event) return apiError('Event not found', 404);

  const guest = await db.guest.findFirst({
    where: {
      eventId: event.id,
      ...(input.guestId
        ? { id: input.guestId }
        : input.guestToken
          ? { tokenHash: hashToken(input.guestToken) }
          : { id: '__none__' })
    },
    include: { checkIn: true }
  });
  if (!guest) return apiError('Guest not found on this list', 404);

  if (guest.checkIn) {
    return json({
      already: true,
      guest: { id: guest.id, name: guest.name },
      checkedInAt: guest.checkIn.checkedInAt.toISOString()
    });
  }

  // A check-in is a door event, not an RSVP. Never overwrite the guest's
  // reply here: undo must leave the original PENDING / ATTENDING / DECLINED
  // status exactly as it was.
  const checkIn = await db.checkIn.create({
    data: {
      guestId: guest.id,
      eventId: event.id,
      checkedInBy: session.name,
      note: input.note || null
    }
  });

  return json({
    already: false,
    guest: { id: guest.id, name: guest.name },
    checkedInAt: checkIn.checkedInAt.toISOString()
  });
}

export async function DELETE(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Unauthorized', 401);
  const body = await readJson(req);
  const guestId = typeof body?.guestId === 'string' ? body.guestId : '';
  if (!guestId) return apiError('guestId is required', 422);
  const guest = await db.guest.findFirst({
    where: { id: guestId, event: { ownerId: session.id } },
    include: { checkIn: true }
  });
  if (!guest?.checkIn) return apiError('No check-in found', 404);
  await db.checkIn.delete({ where: { guestId: guest.id } });
  return json({ undone: true });
}
