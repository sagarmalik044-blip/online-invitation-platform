import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from './auth';
import { db } from './db';

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  image?: string | null;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    name: session.user.name ?? 'Host',
    email: session.user.email ?? '',
    role: session.user.role ?? 'HOST',
    image: session.user.image
  };
}

export async function requireUser(callbackPath = '/dashboard'): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackPath)}`);
  }
  return user;
}

export async function getOwnedEvent(eventId: string, userId: string) {
  const event = await db.event.findFirst({
    where: { id: eventId, ownerId: userId },
    include: { invitation: true }
  });
  if (event) return event;
  const profile = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (profile?.role === 'ADMIN') {
    return db.event.findUnique({ where: { id: eventId }, include: { invitation: true } });
  }
  return null;
}

export async function requireEvent(eventId: string, callbackPath = '/dashboard') {
  const user = await requireUser(callbackPath);
  const event = await getOwnedEvent(eventId, user.id);
  if (!event) redirect('/dashboard?notFound=1');
  return { user, event };
}
