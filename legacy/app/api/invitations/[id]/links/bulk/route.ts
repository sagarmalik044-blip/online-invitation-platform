import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/db';
import { generateInviteToken } from '@/src/lib/tokens';
import { guestBulkSchema, rsvpSchema } from '@/src/lib/validation';
import { rateLimit } from '@/src/lib/rate-limit';

// POST /api/invitations/:id/links/bulk — bulk personalized link generation (CSV-uploaded list as JSON)
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const ip = req.headers.get('x-forwarded-for') ?? 'local';
  if (!rateLimit(`bulk:${ip}`, 10).ok) return NextResponse.json({ error: 'Rate limited' }, { status: 429 });
  const body = await req.json();
  const parsed = guestBulkSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const created: { name: string; url: string }[] = [];
  for (const g of parsed.data.guests) {
    const { token, tokenHash } = generateInviteToken();
    await prisma.guestLink.create({
      data: { invitationId: params.id, tokenHash, guestName: g.name, guestEmail: g.email, guestPhone: g.phone }
    });
    created.push({ name: g.name, url: `${process.env.NEXT_PUBLIC_BASE_URL ?? ''}/i/${token}` });
  }
  return NextResponse.json({ links: created });
}
