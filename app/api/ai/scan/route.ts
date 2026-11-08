import { NextRequest } from 'next/server';
import { apiError, enforceRateLimit, isSameOrigin, json, readJson, requireSession } from '@/lib/api';
import { scanInvitation } from '@/lib/ai';
import { aiScanSchema } from '@/lib/validation';
import { serverEnv, aiConfigured } from '@/lib/env';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return apiError('Invalid request origin', 403);
  const session = await requireSession();
  if (!session) return apiError('Sign in to use AI Atelier', 401);
  const limited = enforceRateLimit(req, `ai-scan:${session.id}`, 25, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = aiScanSchema.safeParse(body);
  if (!parsed.success) return apiError('Paste some invitation text or upload an image.', 422, parsed.error.flatten().fieldErrors);
  if (!parsed.data.text && !parsed.data.image) {
    return apiError('Paste some invitation text or upload an image.', 422);
  }

  const result = await scanInvitation({
    text: parsed.data.text,
    image: parsed.data.image
  });

  return json({
    result,
    provider: aiConfigured() ? serverEnv.openaiModel : 'Katha offline parser',
    demo: !aiConfigured()
  });
}
