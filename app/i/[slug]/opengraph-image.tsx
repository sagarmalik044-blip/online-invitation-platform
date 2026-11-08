import { formatEventDate, formatEventTime } from '@/lib/format';
import { createEventOgImage, OG_SIZE } from '@/lib/og';
import { getTemplate } from '@/lib/templates';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';
export const alt = 'A living invitation from Katha';
export const size = OG_SIZE;
export const contentType = 'image/png';

type PublicInvite = {
  title: string;
  hosts: string[];
  startsAt: string;
  timezone: string;
  venueName: string | null;
  city: string | null;
  templateSlug: string;
};

function genericImage() {
  return createEventOgImage({
    title: 'A living invitation',
    hosts: [],
    dateLabel: '',
    venue: '',
    accent: '#B83A2B',
    bg: '#F6F0E4',
    ink: '#241611'
  });
}

export default async function Image({ params }: { params: { slug: string } }) {
  const base = (
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    'http://localhost:3000'
  ).replace(/\/$/, '');

  let data: PublicInvite | null = null;
  try {
    const response = await fetch(`${base}/api/public/invite/${encodeURIComponent(params.slug)}`, {
      cache: 'no-store'
    });
    if (response.ok) data = (await response.json()) as PublicInvite;
  } catch {
    data = null;
  }

  if (!data) return genericImage();

  const template = getTemplate(data.templateSlug);
  const dateLabel = `${formatEventDate(data.startsAt, data.timezone)} · ${formatEventTime(
    data.startsAt,
    data.timezone
  )}`;
  const venue = [data.venueName, data.city].filter(Boolean).join(', ');

  return createEventOgImage({
    title: data.title,
    hosts: data.hosts,
    dateLabel,
    venue,
    accent: template.palette.accent,
    bg: template.palette.bg,
    ink: template.palette.ink
  });
}
