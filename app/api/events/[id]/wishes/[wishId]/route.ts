import { NextRequest } from 'next/server';
import { apiError, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';

type Params = { params: { id: string; wishId: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to moderate wishes', 401);
  const wish = await db.wish.findFirst({
    where: { id: params.wishId, eventId: params.id, event: { ownerId: session.id } }
  });
  if (!wish) return apiError('Wish not found', 404);
  const body = await readJson(req);
  if (typeof body?.approved !== 'boolean') return apiError('approved must be true or false', 422);
  const updated = await db.wish.update({
    where: { id: wish.id },
    data: { approved: body.approved }
  });
  return json({ wish: updated });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to moderate wishes', 401);
  const wish = await db.wish.findFirst({
    where: { id: params.wishId, eventId: params.id, event: { ownerId: session.id } }
  });
  if (!wish) return apiError('Wish not found', 404);
  await db.wish.delete({ where: { id: wish.id } });
  return json({ deleted: true });
}
