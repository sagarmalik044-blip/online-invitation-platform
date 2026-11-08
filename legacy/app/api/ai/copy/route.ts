import { NextRequest, NextResponse } from 'next/server';
import { getAdapter, suggestStyle, moderateText, fraudScore } from '@/src/ai/engine';
import { requireFlag } from '@/src/plugins/flags';

// POST /api/ai/copy — generate invitation wording from inputs
export async function POST(req: NextRequest) {
  try { requireFlag('ai.enabled'); } catch { return NextResponse.json({ error: 'AI disabled' }, { status: 503 }); }
  const { names, occasion, tradition, tone } = await req.json();
  const mod = moderateText(`${names} ${tone}`);
  if (!mod.ok) return NextResponse.json({ error: 'Blocked by moderation', reasons: mod.reasons }, { status: 400 });
  const style = suggestStyle(occasion, tradition);
  const adapter = getAdapter();
  const text = await adapter.complete([
    { role: 'system', content: 'Write respectful 60-word invitation wording.' },
    { role: 'user', content: `${names}, ${occasion}, ${tradition}, tone ${tone}` }
  ]);
  return NextResponse.json({ text, suggestedStyle: style });
}
