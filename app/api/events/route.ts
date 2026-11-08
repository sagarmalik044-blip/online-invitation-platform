import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { buildEventSlug, buildShareSlug } from '@/lib/slug';
import { eventCreateSchema } from '@/lib/validation';
import { getTemplate, templateForEventType } from '@/lib/templates';

export async function GET() {
  const session = await requireSession();
  if (!session) return apiError('Sign in to see your events', 401);
  const events = await db.event.findMany({
    where: { ownerId: session.id },
    orderBy: { updatedAt: 'desc' },
    include: {
      invitation: true,
      _count: { select: { guests: true, wishes: true } }
    }
  });
  return json({ events });
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to create an event', 401);
  const limited = enforceRateLimit(req, 'event-create', 20, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = eventCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check the event details', 422, parsed.error.flatten().fieldErrors);
  }

  const input = parsed.data;
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) return apiError('That start date is not valid.', 422);
  let endsAt: Date | null = null;
  if (input.endsAt) {
    endsAt = new Date(input.endsAt);
    if (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      return apiError('The end time must be after the start time.', 422);
    }
  }

  const templateSlug = getTemplate(input.templateSlug || templateForEventType(input.type)).slug;
  const slug = buildEventSlug(input.title);
  const shareSlug = buildShareSlug(input.title);

  try {
    const event = await db.event.create({
      data: {
        ownerId: session.id,
        slug,
        title: input.title,
        type: input.type,
        tagline: input.tagline || null,
        hosts: JSON.stringify(input.hosts),
        story: input.story || null,
        startsAt,
        endsAt,
        timezone: input.timezone || 'Asia/Kolkata',
        venueName: input.venueName || null,
        address: input.address || null,
        city: input.city || null,
        status: 'DRAFT',
        plan: 'FREE',
        invitation: {
          create: {
            templateSlug,
            shareSlug,
            published: false,
            design: JSON.stringify({
              eyebrow:
                input.type === 'WEDDING'
                  ? 'Together with their families'
                  : 'You are invited to celebrate'
            })
          }
        }
      },
      include: { invitation: true }
    });
    return json({ event }, { status: 201 });
  } catch (error) {
    console.error('event create failed', error);
    return apiError('Could not create the event. Please try again.', 500);
  }
}
