import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { decryptSecret, encryptSecret, hashToken, randomToken } from '@/lib/crypto';
import { guestLimitFor } from '@/lib/plans';
import { guestImportSchema } from '@/lib/validation';
import { normalizePhone } from '@/lib/slug';
import { absoluteUrl } from '@/lib/utils';

type Params = { params: { id: string } };

async function ownedEvent(eventId: string, userId: string) {
  return db.event.findFirst({
    where: { id: eventId, ownerId: userId },
    include: { invitation: true }
  });
}

function guestPayload(
  guest: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    groupName: string | null;
    side: string | null;
    status: string;
    plusOnesAllowed: number;
    mealPreference: string | null;
    notes: string | null;
    tokenEnc: string;
    createdAt: Date;
    lastOpenedAt: Date | null;
    rsvp?: { response: string; attendees: number; mealPreference: string | null; message: string | null } | null;
    checkIn?: { checkedInAt: Date } | null;
  },
  shareSlug: string
) {
  const token = decryptSecret(guest.tokenEnc);
  return {
    id: guest.id,
    name: guest.name,
    phone: guest.phone,
    email: guest.email,
    groupName: guest.groupName,
    side: guest.side,
    status: guest.status,
    plusOnesAllowed: guest.plusOnesAllowed,
    mealPreference: guest.mealPreference,
    notes: guest.notes,
    createdAt: guest.createdAt.toISOString(),
    lastOpenedAt: guest.lastOpenedAt?.toISOString() ?? null,
    rsvp: guest.rsvp
      ? {
          response: guest.rsvp.response,
          attendees: guest.rsvp.attendees,
          mealPreference: guest.rsvp.mealPreference,
          message: guest.rsvp.message
        }
      : null,
    checkedInAt: guest.checkIn?.checkedInAt.toISOString() ?? null,
    guestUrl: token ? absoluteUrl(`/i/${shareSlug}?g=${encodeURIComponent(token)}`) : null,
    passUrl: token ? absoluteUrl(`/checkin/${encodeURIComponent(token)}`) : null
  };
}

export async function GET(req: NextRequest, { params }: Params) {
  const session = await requireSession();
  if (!session) return apiError('Sign in to see the guest list', 401);
  const event = await ownedEvent(params.id, session.id);
  if (!event || !event.invitation) return apiError('Event not found', 404);

  const search = new URL(req.url).searchParams.get('q')?.trim() ?? '';
  const status = new URL(req.url).searchParams.get('status')?.trim() ?? '';
  const guests = await db.guest.findMany({
    where: {
      eventId: event.id,
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { phone: { contains: search } },
              { groupName: { contains: search } }
            ]
          }
        : {}),
      ...(status ? { status } : {})
    },
    include: { rsvp: true, checkIn: true },
    orderBy: [{ status: 'desc' }, { createdAt: 'desc' }],
    take: 500
  });

  return json({
    guests: guests.map((guest) => guestPayload(guest, event.invitation!.shareSlug)),
    shareSlug: event.invitation.shareSlug
  });
}

export async function POST(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to add guests', 401);
  const limited = enforceRateLimit(req, `guest-add:${session.id}`, 60, 60 * 60 * 1000);
  if (limited) return limited;

  const event = await ownedEvent(params.id, session.id);
  if (!event || !event.invitation) return apiError('Event not found', 404);

  const body = await readJson(req);
  const parsed = guestImportSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check the guest details', 422, parsed.error.flatten().fieldErrors);
  }

  const existingCount = await db.guest.count({ where: { eventId: event.id } });
  const limit = guestLimitFor(event.plan);
  if (existingCount + parsed.data.guests.length > limit) {
    return apiError(
      `Your plan allows ${limit} guests. You have ${existingCount} and tried to add ${parsed.data.guests.length}. Upgrade to add more.`,
      409
    );
  }

  const created = [];
  for (const input of parsed.data.guests) {
    const token = randomToken(18);
    const guest = await db.guest.create({
      data: {
        eventId: event.id,
        name: input.name,
        phone: input.phone ? normalizePhone(input.phone) : null,
        email: input.email || null,
        groupName: input.groupName || null,
        side: input.side,
        plusOnesAllowed: input.plusOnesAllowed,
        invitedEvents: JSON.stringify(input.invitedEvents),
        language: input.language,
        tokenHash: hashToken(token),
        tokenEnc: encryptSecret(token)
      },
      include: { rsvp: true, checkIn: true }
    });
    created.push(guestPayload(guest, event.invitation.shareSlug));
  }

  return json({ guests: created, remaining: limit - existingCount - created.length }, { status: 201 });
}
