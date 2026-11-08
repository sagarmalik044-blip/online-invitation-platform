import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const base = 'http://localhost:3000';
const origin = 'http://localhost:3000';
const guestToken = 'demo-guest-rohan-2026';
const shareSlug = 'aarav-weds-meher-demo';

async function post(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body)
  });
  const payload = await res.json().catch(() => null);
  return { status: res.status, payload };
}

async function main() {
  const guest = await db.guest.findFirst({
    where: { tokenHash: (await import('crypto')).createHash('sha256').update(guestToken).digest('hex') },
    include: { rsvp: true }
  });
  if (!guest) throw new Error('Demo guest not found');

  const original = {
    status: guest.status,
    mealPreference: guest.mealPreference,
    rsvp: guest.rsvp
      ? {
          response: guest.rsvp.response,
          attendees: guest.rsvp.attendees,
          mealPreference: guest.rsvp.mealPreference,
          message: guest.rsvp.message
        }
      : null
  };

  const rsvp = await post('/api/rsvp', {
    shareSlug,
    guestToken,
    name: guest.name,
    response: 'MAYBE',
    attendees: 1,
    message: 'QA verification — will restore'
  });
  console.log('RSVP API:', rsvp);

  const afterRsvp = await db.guest.findUnique({
    where: { id: guest.id },
    include: { rsvp: true }
  });
  console.log('RSVP persisted:', {
    status: afterRsvp?.status,
    response: afterRsvp?.rsvp?.response,
    message: afterRsvp?.rsvp?.message
  });

  const wishText = `QA test wish ${Date.now()}`;
  const wish = await post('/api/wishes', {
    shareSlug,
    guestToken,
    guestName: guest.name,
    message: wishText
  });
  console.log('Wish API:', wish);
  const wishRow = wish.payload?.wish?.id
    ? await db.wish.findUnique({ where: { id: wish.payload.wish.id } })
    : null;
  console.log('Wish persisted:', wishRow && {
    guestName: wishRow.guestName,
    approved: wishRow.approved,
    message: wishRow.message
  });

  const gift = await post('/api/gifts/checkout', {
    shareSlug,
    guestName: guest.name,
    amountCents: 2100,
    message: 'QA test gift'
  });
  console.log('Gift API:', gift);
  const giftRow = gift.payload?.giftId
    ? await db.gift.findUnique({ where: { id: gift.payload.giftId } })
    : null;
  console.log('Gift persisted:', giftRow && {
    amountCents: giftRow.amountCents,
    status: giftRow.status,
    provider: giftRow.provider
  });

  const unauthCheckin = await post('/api/checkin', { eventId: guest.eventId, guestId: guest.id });
  console.log('Unauthenticated check-in:', unauthCheckin);

  // Restore demo guest exactly as before.
  await db.$transaction([
    db.guest.update({
      where: { id: guest.id },
      data: { status: original.status, mealPreference: original.mealPreference }
    }),
    original.rsvp
      ? db.rsvp.update({
          where: { guestId: guest.id },
          data: original.rsvp
        })
      : db.rsvp.deleteMany({ where: { guestId: guest.id } })
  ]);
  if (wishRow) await db.wish.delete({ where: { id: wishRow.id } });
  if (giftRow) await db.gift.delete({ where: { id: giftRow.id } });

  const restored = await db.guest.findUnique({ where: { id: guest.id }, include: { rsvp: true } });
  console.log('Restored:', {
    status: restored?.status,
    response: restored?.rsvp?.response,
    attendees: restored?.rsvp?.attendees
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
