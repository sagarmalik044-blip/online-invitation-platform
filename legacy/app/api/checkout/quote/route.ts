import { NextRequest, NextResponse } from 'next/server';
import { computeGiftCut, computeTemplateSale } from '@/src/payments/commission';

// POST /api/checkout/quote — transparent quote showing ledger routing (no payment captured here)
export async function POST(req: NextRequest) {
  const { type, grossCents, influencerPct } = await req.json();
  if (type === 'TEMPLATE') {
    return NextResponse.json(computeTemplateSale({ grossCents, influencerCommissionPct: influencerPct ?? 0 }));
  }
  if (type === 'GIFT') {
    return NextResponse.json(computeGiftCut(grossCents));
  }
  return NextResponse.json({ error: 'Unknown type' }, { status: 400 });
}
