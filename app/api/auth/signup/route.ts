import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { hashPassword } from '@/lib/crypto';
import { signupSchema } from '@/lib/validation';
import { normalizePhone } from '@/lib/slug';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const limited = enforceRateLimit(req, 'signup', 6, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError('Please check the form', 422, parsed.error.flatten().fieldErrors);
  }

  const { name, email, password, phone } = parsed.data;
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return apiError('An account with this email already exists. Try signing in.', 409);
  }

  const user = await db.user.create({
    data: {
      name,
      email,
      passwordHash: hashPassword(password),
      phone: phone ? normalizePhone(phone) : null
    },
    select: { id: true, email: true, name: true }
  });

  return json({ user }, { status: 201 });
}
