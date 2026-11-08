import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { guestUpdateSchema } from '@/lib/validation';
import { normalizePhone } from '@/lib/slug';
import { absoluteUrl } from '@/lib/utils';
import { decryptSecret } from '@/lib/crypto';

type Params = { params: { id: string; guestId: string } };

async function ownedGuest(eventId: string, guestId: string, userId: string) {
  return db.guest.findFirst({
    where: { id: guestId, eventId, event: { ownerId: userId } },
    include: { event: { include: { invitation: true } }, rsvp: true, checkIn: true }
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to edit guests', 401);
  const guest = await ownedGuest(params.id, params.guestId, session.id);
  if (!guest) return apiError('Guest not found', 404);

  const body = await readJson(req);
  const parsed = guestUpdateSchema.safeParse(body);
  if (!parsed.success) return apiError('Please check the guest details', 422, parsed.error.flatten().fieldErrors);
  const input = parsed.data;

  const updated = await db.guest.update({
    where: { id: guest.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone ? normalizePhone(input.phone) : null } : {}),
      ...(input.email !== undefined ? { email: input.email || null } : {}),
      ...(input.groupName !== undefined ? { groupName: input.groupName || null } : {}),
      ...(input.side !== undefined ? { side: input.side } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.plusOnesAllowed !== undefined ? { plusOnesAllowed: input.plusOnesAllowed } : {}),
      ...(input.mealPreference !== undefined ? { mealPreference: input.mealPreference || null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {})
    },
    include: { rsvp: true, checkIn: true }
  });

  const token = decryptSecret(updated.tokenEnc);
  return json({
    guest: {
      ...updated,
      tokenEnc: undefined,
      guestUrl:
        token && guest.event.invitation
          ? absoluteUrl(`/i/${guest.event.invitation.shareSlug}?g=${encodeURIComponent(token)}`)
          : null
    }
  });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to remove guests', 401);
  const guest = await ownedGuest(params.id, params.guestId, session.id);
  if (!guest) return apiError('Guest not found', 404);
  await db.guest.delete({ where: { id: guest.id } });
  return json({ deleted: true });
}
