import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  const guests = await db.guest.findMany({
    where: { name: { contains: 'Rohan' } },
    include: { rsvp: true, event: { select: { title: true, slug: true, plan: true } } }
  });
  const wishes = await db.wish.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: { id: true, guestName: true, message: true, approved: true, eventId: true }
  });
  const invites = await db.invitation.findMany({
    select: {
      shareSlug: true,
      published: true,
      templateSlug: true,
      event: { select: { title: true, plan: true } }
    }
  });

  console.log(JSON.stringify({ guests, wishes, invites }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
