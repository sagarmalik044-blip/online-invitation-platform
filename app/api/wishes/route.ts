import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { hashToken } from '@/lib/crypto';
import { wishSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const limited = enforceRateLimit(req, 'wish', 12, 10 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = wishSchema.safeParse(body);
  if (!parsed.success) return apiError('Please check your wish', 422, parsed.error.flatten().fieldErrors);
  const input = parsed.data;

  const invitation = await db.invitation.findUnique({
    where: { shareSlug: input.shareSlug },
    include: { event: true }
  });
  if (!invitation || !invitation.published) return apiError('This invitation is not available.', 404);
  if (!invitation.allowWishes) return apiError('The hosts have closed the wish wall.', 403);

  let guestId: string | null = null;
  let guestName = input.guestName;
  if (input.guestToken) {
    const guest = await db.guest.findFirst({
      where: { eventId: invitation.eventId, tokenHash: hashToken(input.guestToken) },
      select: { id: true, name: true }
    });
    if (guest) {
      guestId = guest.id;
      guestName = guest.name;
    }
  }

  if (input.guestName.trim().length < 2) return apiError('Please add your name.', 422);
  if (input.message.trim().length < 2) return apiError('Please write a few words.', 422);

  const wish = await db.wish.create({
    data: {
      eventId: invitation.eventId,
      guestId,
      guestName,
      message: input.message.trim(),
      mediaUrl: input.mediaUrl || null,
      approved: false
    }
  });

  return json(
    {
      wish: {
        id: wish.id,
        guestName: wish.guestName,
        message: wish.message,
        createdAt: wish.createdAt.toISOString()
      },
      pending: true
    },
    { status: 201 }
  );
}
