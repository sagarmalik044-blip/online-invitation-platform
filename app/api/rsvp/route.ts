import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { encryptSecret, hashToken, randomToken } from '@/lib/crypto';
import { guestLimitFor } from '@/lib/plans';
import { normalizePhone } from '@/lib/slug';
import { rsvpSchema } from '@/lib/validation';
import { sendEmail, hostRsvpEmail } from '@/lib/email';
import { absoluteUrl } from '@/lib/utils';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const limited = enforceRateLimit(req, 'rsvp', 24, 10 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = rsvpSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check your reply', 422, parsed.error.flatten().fieldErrors);
  }
  const input = parsed.data;

  const invitation = await db.invitation.findUnique({
    where: { shareSlug: input.shareSlug },
    include: {
      event: {
        include: { owner: { select: { email: true, name: true } } }
      }
    }
  });

  if (!invitation || !invitation.published) return apiError('This invitation is not open for replies.', 404);
  if (!invitation.allowRsvp) return apiError('The hosts have closed RSVPs for this event.', 403);
  if (invitation.rsvpDeadline && invitation.rsvpDeadline.getTime() < Date.now()) {
    return apiError('The RSVP deadline has passed. Please contact the hosts directly.', 410);
  }

  const event = invitation.event;
  let guest = null;

  if (input.guestToken) {
    guest = await db.guest.findFirst({
      where: { eventId: event.id, tokenHash: hashToken(input.guestToken) },
      include: { rsvp: true }
    });
  }

  if (!guest) {
    if (!input.phone || input.phone.replace(/\D/g, '').length < 8) {
      return apiError('Please add a phone number so the hosts can reach you.', 422);
    }
    const phone = normalizePhone(input.phone);
    guest = await db.guest.findFirst({
      where: { eventId: event.id, phone },
      include: { rsvp: true }
    });

    if (!guest) {
      const count = await db.guest.count({ where: { eventId: event.id } });
      const limit = guestLimitFor(event.plan);
      if (count >= limit) {
        return apiError(
          'The guest list has reached its limit. Please message the hosts so they can add you.',
          409
        );
      }
      const token = randomToken(18);
      guest = await db.guest.create({
        data: {
          eventId: event.id,
          name: input.name,
          phone,
          email: input.email || null,
          tokenHash: hashToken(token),
          tokenEnc: encryptSecret(token),
          status: input.response,
          plusOnesAllowed: 4
        },
        include: { rsvp: true }
      });
    }
  }

  const maxParty = Math.max(1, 1 + (guest.plusOnesAllowed ?? 0));
  const attendees = input.response === 'DECLINED' ? 1 : Math.min(Math.max(1, input.attendees), maxParty);

  const now = new Date();
  await db.$transaction([
    db.guest.update({
      where: { id: guest.id },
      data: {
        status: input.response,
        mealPreference: input.response === 'ATTENDING' ? input.mealPreference || null : null,
        lastOpenedAt: now
      }
    }),
    db.rsvp.upsert({
      where: { guestId: guest.id },
      create: {
        guestId: guest.id,
        response: input.response,
        attendees,
        mealPreference: input.mealPreference || null,
        message: input.message || null
      },
      update: {
        response: input.response,
        attendees,
        mealPreference: input.response === 'ATTENDING' ? input.mealPreference || null : null,
        message: input.message || null
      }
    })
  ]);

  void sendEmail({
    to: event.owner.email,
    subject: `${guest.name} replied to ${event.title}`,
    html: hostRsvpEmail({
      hostName: event.owner.name,
      guestName: guest.name,
      response: input.response,
      eventTitle: event.title,
      attendees,
      dashboardUrl: absoluteUrl(`/dashboard/events/${event.id}/guests`)
    })
  }).catch(() => null);

  return json({
    ok: true,
    response: input.response,
    attendees,
    guestName: guest.name
  });
}
