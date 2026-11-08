import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { decryptSecret } from '@/lib/crypto';
import { formatEventDate, formatEventTime } from '@/lib/format';
import { guestWhatsAppMessage, sendWhatsApp, whatsappShareUrl } from '@/lib/whatsapp';
import { absoluteUrl, safeJson } from '@/lib/utils';

type Params = { params: { id: string } };

export async function POST(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to send invitations', 401);
  const limited = enforceRateLimit(req, 'whatsapp-send', 30, 60 * 60 * 1000);
  if (limited) return limited;

  const event = await db.event.findFirst({
    where: { id: params.id, ownerId: session.id },
    include: { invitation: true }
  });
  if (!event || !event.invitation) return apiError('Event not found', 404);
  if (!event.invitation.published) return apiError('Publish the invitation before sharing it.', 409);

  const body = await readJson(req);
  const guestIds: string[] = Array.isArray(body?.guestIds)
    ? body.guestIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 100)
    : [];

  const guests = await db.guest.findMany({
    where: {
      eventId: event.id,
      ...(guestIds.length ? { id: { in: guestIds } } : { phone: { not: null } })
    },
    take: 100
  });
  if (!guests.length) return apiError('No guests with phone numbers to message.', 400);

  const hosts = safeJson<string[]>(event.hosts, []);
  const hostLine = hosts.length ? hosts.join(' & ') : event.title;
  const dateLabel = `${formatEventDate(event.startsAt, event.timezone)} · ${formatEventTime(event.startsAt, event.timezone)}`;
  const results = [];

  for (const guest of guests) {
    const token = decryptSecret(guest.tokenEnc);
    const link = token
      ? absoluteUrl(`/i/${event.invitation.shareSlug}?g=${encodeURIComponent(token)}`)
      : absoluteUrl(`/i/${event.invitation.shareSlug}`);
    const message = guestWhatsAppMessage({
      guestName: guest.name,
      hosts: hostLine,
      title: event.title,
      dateLabel,
      venue: event.venueName,
      link
    });
    const fallbackLink = whatsappShareUrl(message, guest.phone);
    const result = await sendWhatsApp({ to: guest.phone, text: message, shareUrl: fallbackLink });

    await db.messageLog.create({
      data: {
        eventId: event.id,
        userId: session.id,
        guestId: guest.id,
        channel: 'WHATSAPP',
        template: 'guest-invite',
        to: guest.phone,
        status: result.status,
        providerId: result.providerId,
        error: result.error
      }
    });

    results.push({
      guestId: guest.id,
      guestName: guest.name,
      status: result.status,
      shareUrl: result.shareUrl,
      error: result.error
    });
  }

  return json({
    results,
    demo: results.every((result) => result.status === 'DEMO'),
    sent: results.filter((result) => result.status === 'SENT').length
  });
}
