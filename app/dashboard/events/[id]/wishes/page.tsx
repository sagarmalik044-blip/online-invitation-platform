import { db } from '@/lib/db';
import { requireEvent } from '@/lib/session';
import { WishesModeration } from '@/components/dashboard/wishes-moderation';

export const dynamic = 'force-dynamic';

export default async function WishesPage({ params }: { params: { id: string } }) {
  const { event } = await requireEvent(params.id, `/dashboard/events/${params.id}/wishes`);
  const wishes = await db.wish.findMany({
    where: { eventId: event.id },
    orderBy: { createdAt: 'desc' }
  });

  return (
    <WishesModeration
      eventId={event.id}
      eventTitle={event.title}
      shareSlug={event.invitation?.shareSlug ?? ''}
      wishes={wishes.map((wish) => ({
        id: wish.id,
        guestName: wish.guestName,
        message: wish.message,
        mediaUrl: wish.mediaUrl,
        approved: wish.approved,
        createdAt: wish.createdAt.toISOString()
      }))}
      allowWishes={event.invitation?.allowWishes ?? true}
    />
  );
}
