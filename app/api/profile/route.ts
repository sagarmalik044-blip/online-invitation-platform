import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { db } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/crypto';
import { passwordChangeSchema, profileUpdateSchema } from '@/lib/validation';

export async function GET() {
  const session = await requireSession();
  if (!session) return apiError('Sign in to continue', 401);

  const user = await db.user.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true
    }
  });
  if (!user) return apiError('Account not found', 404);
  return json({ user });
}

export async function PATCH(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to update your account', 401);

  const limited = enforceRateLimit(req, `profile:${session.id}`, 30, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check your details', 422, parsed.error.flatten().fieldErrors);
  }

  const phone = parsed.data.phone ? parsed.data.phone : null;
  const user = await db.user.update({
    where: { id: session.id },
    data: { name: parsed.data.name, phone },
    select: { id: true, name: true, email: true, phone: true }
  });

  return json({ user, saved: true });
}

export async function PUT(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to change your password', 401);

  const limited = enforceRateLimit(req, `password:${session.id}`, 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = passwordChangeSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check your passwords', 422, parsed.error.flatten().fieldErrors);
  }

  const user = await db.user.findUnique({
    where: { id: session.id },
    select: { passwordHash: true }
  });
  if (!user) return apiError('Account not found', 404);

  if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
    return apiError('Your current password does not match.', 422, {
      currentPassword: ['Your current password does not match.']
    });
  }

  await db.user.update({
    where: { id: session.id },
    data: { passwordHash: hashPassword(parsed.data.newPassword) }
  });

  return json({ updated: true });
}
