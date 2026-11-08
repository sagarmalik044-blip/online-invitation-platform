import { Prisma } from '@prisma/client';
import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { safeJson } from '@/lib/utils';
import { getTemplate } from '@/lib/templates';
import { eventUpdateSchema } from '@/lib/validation';

type Params = { params: { id: string } };

async function ownedEvent(eventId: string, userId: string) {
  return db.event.findFirst({
    where: { id: eventId, ownerId: userId },
    include: { invitation: true }
  });
}

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await requireSession();
  if (!session) return apiError('Sign in to continue', 401);
  const event = await ownedEvent(params.id, session.id);
  if (!event) return apiError('Event not found', 404);
  return json({ event });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to edit this event', 401);
  const event = await ownedEvent(params.id, session.id);
  if (!event) return apiError('Event not found', 404);

  const body = await readJson(req);
  const parsed = eventUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check the details', 422, parsed.error.flatten().fieldErrors);
  }
  const input = parsed.data;

  const eventData: Prisma.EventUpdateInput = {};
  if (input.title !== undefined) eventData.title = input.title;
  if (input.type !== undefined) eventData.type = input.type;
  if (input.tagline !== undefined) eventData.tagline = input.tagline || null;
  if (input.hosts !== undefined) eventData.hosts = JSON.stringify(input.hosts);
  if (input.story !== undefined) eventData.story = input.story || null;
  if (input.timezone !== undefined) eventData.timezone = input.timezone;
  if (input.venueName !== undefined) eventData.venueName = input.venueName || null;
  if (input.address !== undefined) eventData.address = input.address || null;
  if (input.city !== undefined) eventData.city = input.city || null;
  if (input.mapUrl !== undefined) eventData.mapUrl = input.mapUrl || null;
  if (input.language !== undefined) eventData.language = input.language;
  if (input.status !== undefined) eventData.status = input.status;

  if (input.startsAt !== undefined) {
    const startsAt = new Date(input.startsAt);
    if (Number.isNaN(startsAt.getTime())) return apiError('The start date is not valid.', 422);
    eventData.startsAt = startsAt;
  }
  if (input.endsAt !== undefined) {
    if (!input.endsAt) {
      eventData.endsAt = null;
    } else {
      const endsAt = new Date(input.endsAt);
      if (Number.isNaN(endsAt.getTime())) return apiError('The end date is not valid.', 422);
      eventData.endsAt = endsAt;
    }
  }

  const invitationData: Prisma.InvitationUpdateInput = {};
  if (input.invitation) {
    const invitation = input.invitation;
    if (invitation.templateSlug) invitationData.templateSlug = getTemplate(invitation.templateSlug).slug;
    if (invitation.message !== undefined) invitationData.message = invitation.message || null;
    if (invitation.allowRsvp !== undefined) invitationData.allowRsvp = invitation.allowRsvp;
    if (invitation.allowWishes !== undefined) invitationData.allowWishes = invitation.allowWishes;
    if (invitation.allowGifts !== undefined) invitationData.allowGifts = invitation.allowGifts;
    if (invitation.rsvpDeadline !== undefined) {
      if (!invitation.rsvpDeadline) {
        invitationData.rsvpDeadline = null;
      } else {
        const deadline = new Date(invitation.rsvpDeadline);
        if (Number.isNaN(deadline.getTime())) return apiError('The RSVP deadline is not valid.', 422);
        invitationData.rsvpDeadline = deadline;
      }
    }
    if (invitation.design !== undefined) {
      const merged = { ...safeJson<Record<string, unknown>>(event.invitation?.design, {}), ...invitation.design };
      invitationData.design = JSON.stringify(merged);
    }
  }

  if (input.status === 'PUBLISHED') {
    invitationData.published = true;
    invitationData.publishedAt = event.invitation?.publishedAt ?? new Date();
  } else if (input.status === 'DRAFT' || input.status === 'ARCHIVED') {
    invitationData.published = false;
  }

  if (eventData.startsAt && eventData.endsAt && (eventData.endsAt as Date) <= (eventData.startsAt as Date)) {
    return apiError('The end time must be after the start time.', 422);
  }

  try {
    const updated = await db.event.update({
      where: { id: event.id },
      data: {
        ...eventData,
        ...(Object.keys(invitationData).length
          ? { invitation: { update: invitationData } }
          : {})
      },
      include: { invitation: true }
    });
    return json({ event: updated });
  } catch (error) {
    console.error('event update failed', error);
    return apiError('Could not save your changes. Please try again.', 500);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to continue', 401);
  const event = await ownedEvent(params.id, session.id);
  if (!event) return apiError('Event not found', 404);
  await db.event.delete({ where: { id: event.id } });
  return json({ deleted: true });
}
