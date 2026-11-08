import { serverEnv, whatsappConfigured } from './env';

export function normalizeWhatsAppNumber(phone?: string | null) {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  if (digits.startsWith('91') && digits.length >= 12) return digits;
  return digits;
}

export function whatsappShareUrl(text: string, phone?: string | null) {
  const number = normalizeWhatsAppNumber(phone);
  const encoded = encodeURIComponent(text);
  return number ? `https://wa.me/${number}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function guestWhatsAppMessage(params: {
  guestName: string;
  hosts: string;
  title: string;
  dateLabel: string;
  venue?: string | null;
  link: string;
}) {
  const name = params.guestName.split(' ')[0] || 'there';
  return [
    `Dear ${name},`,
    '',
    `${params.hosts} have a little story to share with you — their ${params.title}.`,
    '',
    `🗓 ${params.dateLabel}${params.venue ? `\n📍 ${params.venue}` : ''}`,
    '',
    `Your personal invitation: ${params.link}`,
    '',
    'With love, Katha'
  ].join('\n');
}

export function publicShareMessage(params: {
  hosts: string;
  title: string;
  dateLabel: string;
  venue?: string | null;
  link: string;
}) {
  return [
    `${params.hosts} invite you to ${params.title}.`,
    `${params.dateLabel}${params.venue ? ` · ${params.venue}` : ''}`,
    '',
    `Open the living invitation: ${params.link}`
  ].join('\n');
}

export type MessageResult = {
  status: 'SENT' | 'DEMO' | 'FAILED';
  providerId?: string;
  error?: string;
  shareUrl: string;
};

/**
 * WhatsApp Cloud API adapter. In demo mode (or without credentials), it
 * returns a ready-to-open wa.me link without sending anything automatically.
 * Production caveat: Meta only allows free-form messages within a 24h service
 * window; outside it, use an approved template and set WHATSAPP_TEMPLATE_NAME.
 */
export async function sendWhatsApp(params: {
  to?: string | null;
  text: string;
  shareUrl: string;
}): Promise<MessageResult> {
  if (!whatsappConfigured() || !params.to) {
    return { status: 'DEMO', shareUrl: params.shareUrl };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v20.0/${serverEnv.whatsappPhoneId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serverEnv.whatsappToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizeWhatsAppNumber(params.to),
          type: 'text',
          text: { preview_url: true, body: params.text }
        }),
        cache: 'no-store'
      }
    );
    const payload = (await response.json()) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      return {
        status: 'FAILED',
        error: payload.error?.message ?? `WhatsApp API ${response.status}`,
        shareUrl: params.shareUrl
      };
    }
    return {
      status: 'SENT',
      providerId: payload.messages?.[0]?.id,
      shareUrl: params.shareUrl
    };
  } catch (error) {
    return {
      status: 'FAILED',
      error: error instanceof Error ? error.message : 'WhatsApp send failed',
      shareUrl: params.shareUrl
    };
  }
}
