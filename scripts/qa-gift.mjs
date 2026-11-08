import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const base = 'http://localhost:3000';

async function main() {
  const res = await fetch(`${base}/api/gifts/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({
      shareSlug: 'aarav-weds-meher-demo',
      guestName: 'Rohan Mehta',
      amountCents: 210_000,
      message: 'QA test gift'
    })
  });
  const payload = await res.json();
  console.log('Gift API:', res.status, payload);

  if (payload.giftId) {
    const gift = await db.gift.findUnique({ where: { id: payload.giftId } });
    console.log('Gift persisted:', gift && {
      id: gift.id,
      amountCents: gift.amountCents,
      status: gift.status,
      provider: gift.provider,
      providerOrderId: gift.providerOrderId
    });
    await db.gift.delete({ where: { id: gift.id } });
    console.log('Test gift removed.');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
