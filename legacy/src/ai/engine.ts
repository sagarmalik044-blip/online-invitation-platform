// Pluggable LLM adapter: Claude / OpenAI / local model all implement this interface.
export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export interface LLMAdapter {
  id: string;
  complete(messages: ChatMessage[]): Promise<string>;
}

export class HeuristicAdapter implements LLMAdapter {
  id = 'heuristic-local';
  async complete(messages: ChatMessage[]): Promise<string> {
    const last = messages[messages.length - 1]?.content ?? '';
    // Respectful, tradition-aware fallback when no API key is configured.
    return `Based on your note ("${last.slice(0, 120)}"), here is a suggested wording:\n\n"With the blessings of our families, we joyfully invite you to celebrate with us. Your presence is the greatest gift."`;
  }
}

export function getAdapter(): LLMAdapter {
  // In production, return Claude/OpenAI adapter when keys exist; heuristic otherwise.
  return new HeuristicAdapter();
}

// AI: auto-suggest palette + music from occasion + tradition
export function suggestStyle(occasion: string, tradition: string) {
  const map: Record<string, { palette: string; music: string }> = {
    'WEDDING:HINDU': { palette: 'hindu-maroon-gold', music: 'shehnai-auspicious' },
    'WEDDING:MUSLIM_NIKAH': { palette: 'nikah-emerald-gold', music: 'qawwali-soft-instrumental' },
    'WEDDING:CHRISTIAN': { palette: 'christian-ivory-gold', music: 'organ-processional' },
    'WEDDING:SIKH_ANAND_KARAJ': { palette: 'sikh-saffron-navy', music: 'shabad-kirtan-instrumental' }
  };
  return map[`${occasion}:${tradition}`] ?? { palette: 'modern-pastel', music: 'ambient-celebration' };
}

// AI: lightweight fraud/anomaly check (coupon abuse, velocity)
export function fraudScore({ ordersLastHour, couponUses, amountCents }: { ordersLastHour: number; couponUses: number; amountCents: number }) {
  let score = 0;
  if (ordersLastHour > 10) score += 40;
  if (couponUses > 5) score += 35;
  if (amountCents <= 0) score += 25;
  return { score, flag: score >= 50 };
}

// AI: basic content moderation (blocklist + caps/personal-data heuristics)
export function moderateText(text: string): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const banned = ['hate', 'spam-link', 'explicit'];
  for (const b of banned) if (text.toLowerCase().includes(b)) reasons.push(`contains blocked term: ${b}`);
  if (/\d{10,}/.test(text)) reasons.push('possible phone/personal id — review privacy');
  return { ok: reasons.length === 0, reasons };
}
