import { db } from './db';
import { hashToken, hashIp } from './crypto';
import { getTemplate, type Template } from './templates';
import { safeJson, absoluteUrl } from './utils';
import { formatEventDate, formatEventTime, safeTimezone } from './format';
import { getPlan } from './plans';

export type AgendaItem = { time: string; title: string; note?: string };

export type InviteDesign = {
  eyebrow?: string;
  message?: string;
  dressCode?: string;
  hashtag?: string;
  quote?: string;
  agenda?: AgendaItem[];
};

export type InviteViewModel = {
  event: {
    id: string;
    title: string;
    type: string;
    tagline: string | null;
    hosts: string[];
    story: string | null;
    startsAt: string;
    endsAt: string | null;
    timezone: string;
    venueName: string | null;
    address: string | null;
    city: string | null;
    mapUrl: string | null;
    language: string;
  };
  invitation: {
    templateSlug: string;
    shareSlug: string;
    message: string | null;
    design: InviteDesign;
    allowRsvp: boolean;
    allowWishes: boolean;
    allowGifts: boolean;
    rsvpDeadline: string | null;
  };
  template: Template;
  guest: {
    id: string;
    name: string;
    token: string;
    plusOnesAllowed: number;
    status: string;
    rsvp: {
      response: string;
      attendees: number;
      mealPreference: string | null;
      message: string | null;
    } | null;
  } | null;
  wishes: Array<{ id: string; guestName: string; message: string; createdAt: string }>;
  stats: {
    attendingHouseholds: number;
    attendingGuests: number;
    invitedHouseholds: number;
    wishCount: number;
  };
  labels: {
    date: string;
    time: string;
    day: string;
    month: string;
    year: string;
    weekday: string;
    dateRange: string;
  };
  preview: boolean;
  hostName: string;
  plan: {
    id: string;
    name: string;
    watermark: boolean;
  };
};

function dateParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
    timeZone: timezone
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    day: lookup.day ?? '',
    month: lookup.month ?? '',
    year: lookup.year ?? '',
    weekday: lookup.weekday ?? ''
  };
}

export function parseDesign(value: string | null | undefined): InviteDesign {
  return safeJson<InviteDesign>(value, {});
}

export async function getInviteData(
  shareSlug: string,
  options: { guestToken?: string; preview?: boolean; userId?: string; ip?: string; userAgent?: string; referrer?: string } = {}
): Promise<InviteViewModel | null> {
  const invitation = await db.invitation.findUnique({
    where: { shareSlug },
    include: {
      event: {
        include: {
          owner: { select: { name: true } }
        }
      }
    }
  });

  if (!invitation) return null;
  const isOwner = Boolean(options.userId && invitation.event.ownerId === options.userId);
  const canPreview = Boolean(options.preview && isOwner);
  if (!invitation.published && !canPreview) return null;

  const event = invitation.event;
  const timezone = safeTimezone(event.timezone);
  const template = getTemplate(invitation.templateSlug);

  let guest: InviteViewModel['guest'] = null;
  if (options.guestToken) {
    const found = await db.guest.findFirst({
      where: {
        eventId: event.id,
        tokenHash: hashToken(options.guestToken)
      },
      include: { rsvp: true }
    });
    if (found) {
      guest = {
        id: found.id,
        name: found.name,
        token: options.guestToken,
        plusOnesAllowed: found.plusOnesAllowed,
        status: found.status,
        rsvp: found.rsvp
          ? {
              response: found.rsvp.response,
              attendees: found.rsvp.attendees,
              mealPreference: found.rsvp.mealPreference,
              message: found.rsvp.message
            }
          : null
      };
      if (!canPreview) {
        await db.guest
          .update({
            where: { id: found.id },
            data: {
              status: found.status === 'PENDING' ? 'OPENED' : found.status,
              lastOpenedAt: new Date()
            }
          })
          .catch(() => null);
      }
    }
  }

  const [wishes, attendingHouseholds, invitedHouseholds, attendingAggregate, wishCount] = await Promise.all([
    db.wish.findMany({
      where: { eventId: event.id, approved: true },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, guestName: true, message: true, createdAt: true }
    }),
    db.guest.count({ where: { eventId: event.id, status: 'ATTENDING' } }),
    db.guest.count({ where: { eventId: event.id } }),
    db.rsvp.aggregate({
      where: { response: 'ATTENDING', guest: { eventId: event.id } },
      _sum: { attendees: true }
    }),
    db.wish.count({ where: { eventId: event.id, approved: true } })
  ]);

  if (!canPreview) {
    await Promise.all([
      db.invitation.update({ where: { id: invitation.id }, data: { viewCount: { increment: 1 } } }).catch(() => null),
      db.inviteView
        .create({
          data: {
            invitationId: invitation.id,
            guestId: guest?.id,
            ipHash: hashIp(options.ip),
            userAgentHash: options.userAgent ? hashIp(options.userAgent) : null,
            referrer: options.referrer?.slice(0, 200) ?? null
          }
        })
        .catch(() => null)
    ]);
  }

  const plan = getPlan(event.plan);
  const parts = dateParts(event.startsAt, timezone);
  const dateRange = event.endsAt
    ? `${formatEventDate(event.startsAt, timezone)} — ${formatEventDate(event.endsAt, timezone)}`
    : formatEventDate(event.startsAt, timezone);

  return {
    event: {
      id: event.id,
      title: event.title,
      type: event.type,
      tagline: event.tagline,
      hosts: safeJson<string[]>(event.hosts, []),
      story: event.story,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt?.toISOString() ?? null,
      timezone,
      venueName: event.venueName,
      address: event.address,
      city: event.city,
      mapUrl: event.mapUrl,
      language: event.language
    },
    invitation: {
      templateSlug: invitation.templateSlug,
      shareSlug: invitation.shareSlug,
      message: invitation.message,
      design: parseDesign(invitation.design),
      allowRsvp: invitation.allowRsvp,
      allowWishes: invitation.allowWishes,
      allowGifts: invitation.allowGifts,
      rsvpDeadline: invitation.rsvpDeadline?.toISOString() ?? null
    },
    template,
    guest,
    wishes: wishes.map((wish) => ({ ...wish, createdAt: wish.createdAt.toISOString() })),
    stats: {
      attendingHouseholds,
      attendingGuests: attendingAggregate._sum.attendees ?? attendingHouseholds,
      invitedHouseholds,
      wishCount
    },
    labels: {
      date: formatEventDate(event.startsAt, timezone),
      time: formatEventTime(event.startsAt, timezone),
      dateRange,
      ...parts
    },
    preview: canPreview,
    hostName: event.owner.name,
    plan: {
      id: plan.id,
      name: plan.name,
      watermark: plan.watermark
    }
  };
}

export function inviteUrl(shareSlug: string) {
  return absoluteUrl(`/i/${shareSlug}`);
}

export function guestInviteUrl(shareSlug: string, token?: string | null) {
  const base = inviteUrl(shareSlug);
  return token ? `${base}?g=${encodeURIComponent(token)}` : base;
}

export function defaultAgenda(data: InviteViewModel): AgendaItem[] {
  const design = data.invitation.design;
  if (design.agenda?.length) return design.agenda;
  return [
    {
      time: data.labels.time,
      title: data.event.type === 'CORPORATE' ? 'Doors open & welcome' : 'The celebration begins',
      note: data.event.venueName ?? undefined
    }
  ];
}

export function eventTypeCopy(type: string) {
  switch (type) {
    case 'WEDDING':
      return { noun: 'wedding', verb: 'are getting married', formal: 'request the honour of your presence at their wedding' };
    case 'NIKAH':
      return { noun: 'nikah', verb: 'invite you to their nikah', formal: 'request the honour of your presence at their nikah' };
    case 'ENGAGEMENT':
      return { noun: 'engagement', verb: 'are getting engaged', formal: 'invite you to celebrate their engagement' };
    case 'BIRTHDAY':
      return { noun: 'birthday', verb: 'are celebrating a birthday', formal: 'invite you to a birthday celebration' };
    case 'ANNIVERSARY':
      return { noun: 'anniversary', verb: 'are celebrating an anniversary', formal: 'invite you to celebrate their anniversary' };
    case 'BABY_SHOWER':
      return { noun: 'baby shower', verb: 'invite you to a baby shower', formal: 'invite you to celebrate the little one on the way' };
    case 'HOUSEWARMING':
      return { noun: 'housewarming', verb: 'invite you to their new home', formal: 'invite you to a housewarming' };
    case 'CORPORATE':
      return { noun: 'celebration', verb: 'invite you to an evening together', formal: 'request the pleasure of your company' };
    default:
      return { noun: 'celebration', verb: 'invite you to celebrate', formal: 'invite you to celebrate with them' };
  }
}
