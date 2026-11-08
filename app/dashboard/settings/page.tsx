import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { AccountSettings } from '@/components/dashboard/account-settings';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Account settings'
};

export default async function AccountSettingsPage() {
  const session = await requireUser('/dashboard/settings');
  const user = await db.user.findUnique({
    where: { id: session.id },
    select: {
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true
    }
  });

  if (!user) redirect('/login');

  const [events, guests, wishes, paidEvents] = await Promise.all([
    db.event.count({ where: { ownerId: session.id } }),
    db.guest.count({ where: { event: { ownerId: session.id } } }),
    db.wish.count({ where: { event: { ownerId: session.id } } }),
    db.event.count({ where: { ownerId: session.id, plan: { not: 'FREE' } } })
  ]);

  return (
    <AccountSettings
      user={{
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        createdAt: user.createdAt.toISOString()
      }}
      stats={{ events, guests, wishes, paidEvents }}
    />
  );
}
