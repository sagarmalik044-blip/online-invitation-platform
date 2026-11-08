import { emailConfigured, serverEnv } from './env';

type EmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type EmailResult = { status: 'SENT' | 'DEMO' | 'FAILED'; error?: string };

export async function sendEmail(input: EmailInput): Promise<EmailResult> {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV === 'development') {
      console.info(`[katha:email:demo] ${input.subject} → ${input.to}`);
    }
    return { status: 'DEMO' };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serverEnv.resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: serverEnv.emailFrom,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text
      }),
      cache: 'no-store'
    });
    if (!response.ok) {
      return { status: 'FAILED', error: `Resend ${response.status}` };
    }
    return { status: 'SENT' };
  } catch (error) {
    return {
      status: 'FAILED',
      error: error instanceof Error ? error.message : 'Email send failed'
    };
  }
}

export function hostRsvpEmail(params: {
  hostName: string;
  guestName: string;
  response: string;
  eventTitle: string;
  attendees: number;
  dashboardUrl: string;
}) {
  const verb =
    params.response === 'ATTENDING'
      ? 'is coming'
      : params.response === 'DECLINED'
        ? 'sends regrets'
        : 'might make it';
  return `
  <div style="font-family:Georgia,serif;background:#F6F0E4;padding:40px;color:#1D1812">
    <div style="max-width:520px;margin:auto;background:#FBF7EF;border:1px solid #D9CCB8;padding:36px">
      <p style="font-family:monospace;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#C7462D;margin:0 0 24px">Katha · RSVP</p>
      <h1 style="font-size:32px;line-height:1.05;margin:0 0 16px">${escapeHtml(params.guestName)} ${verb}.</h1>
      <p style="font-size:16px;line-height:1.6;color:#4C4338">A new RSVP arrived for <strong>${escapeHtml(params.eventTitle)}</strong>. Party of ${params.attendees}.</p>
      <a href="${params.dashboardUrl}" style="display:inline-block;margin-top:20px;background:#C7462D;color:#FBF7EF;text-decoration:none;padding:12px 18px;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase">Open guest list</a>
      <p style="font-size:12px;color:#7A6E5F;margin-top:32px">Katha · Every celebration has a story.</p>
    </div>
  </div>`;
}

export function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
