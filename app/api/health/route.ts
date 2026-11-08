import { db } from '@/lib/db';
import { aiConfigured, emailConfigured, razorpayConfigured, whatsappConfigured } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  const started = Date.now();
  let database = 'ok';
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = 'unavailable';
  }

  const healthy = database === 'ok';
  return Response.json(
    {
      status: healthy ? 'ok' : 'degraded',
      service: 'katha',
      version: '1.0.0',
      time: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      latencyMs: Date.now() - started,
      database,
      integrations: {
        razorpay: razorpayConfigured() ? 'live' : 'demo',
        whatsapp: whatsappConfigured() ? 'live' : 'demo',
        email: emailConfigured() ? 'live' : 'demo',
        ai: aiConfigured() ? 'live' : 'demo'
      }
    },
    {
      status: healthy ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' }
    }
  );
}
