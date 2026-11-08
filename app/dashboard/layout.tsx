import { db } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { getTemplate } from '@/lib/templates';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/dashboard');
  const events = await db.event.findMany({
    where: { ownerId: user.id },
    orderBy: [{ updatedAt: 'desc' }],
    take: 8,
    include: { invitation: { select: { templateSlug: true, shareSlug: true } } }
  });

  const eventLinks = events.map((event) => ({
    id: event.id,
    title: event.title,
    status: event.status,
    type: event.type,
    accent: getTemplate(event.invitation?.templateSlug ?? 'gulmohar').palette.accent
  }));

  return (
    <DashboardShell user={{ name: user.name, email: user.email }} events={eventLinks}>
      {children}
    </DashboardShell>
  );
}
