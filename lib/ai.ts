import type { ScanResult } from './validation';
import { serverEnv, isDummyKey } from './env';
import { eventTypeLabel } from './templates';

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11
};

const CITIES = [
  'Mumbai',
  'Delhi',
  'New Delhi',
  'Bengaluru',
  'Bangalore',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Jaipur',
  'Udaipur',
  'Jodhpur',
  'Lucknow',
  'Ahmedabad',
  'Pune',
  'Goa',
  'Kochi',
  'Chandigarh',
  'Indore',
  'Bhopal',
  'Surat',
  'Nagpur',
  'Vadodara',
  'Coimbatore',
  'Noida',
  'Gurugram',
  'Gurgaon'
];

const TYPE_HINTS: Array<{ type: string; words: RegExp }> = [
  { type: 'WEDDING', words: /\b(wedding|shaadi|shadi|vivah|marriage|weds|baraat|mehndi|sangeet|vidaai)\b/i },
  { type: 'NIKAH', words: /\b(nikah|nikkah|walima|bismillah|noor)\b/i },
  { type: 'ENGAGEMENT', words: /\b(engagement|ring ceremony|rokka|sagai|sagaai)\b/i },
  { type: 'BIRTHDAY', words: /\b(birthday|bday|turns? \d+)\b/i },
  { type: 'ANNIVERSARY', words: /\b(anniversary|years? of|silver jubilee|golden jubilee)\b/i },
  { type: 'BABY_SHOWER', words: /\b(baby shower|godh bharai|godh bharai|namkaran|naming ceremony)\b/i },
  { type: 'HOUSEWARMING', words: /\b(housewarming|griha pravesh|grihapravesh|new home|new house)\b/i },
  {
    type: 'CORPORATE',
    words:
      /\b(conference|summit|product launch|launch event|annual day|offsite|founder dinner|company (?:event|offsite|retreat|anniversary|dinner)|corporate|keynote)\b/i
  }
];

function titleCase(input: string) {
  return input
    .trim()
    .split(/\s+/)
    .map((word) => (word.length > 2 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

function findDate(text: string): string | null {
  const monthNames = Object.keys(MONTHS).join('|');
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})\\b(?:,?\\s+(\\d{4}))?`, 'i');
  const monthFirst = new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'i');
  const numeric = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/;

  let day: number | null = null;
  let month: number | null = null;
  let year: number | null = null;

  const dayMatch = text.match(dayFirst);
  if (dayMatch) {
    day = Number(dayMatch[1]);
    month = MONTHS[dayMatch[2].toLowerCase()];
    year = dayMatch[3] ? Number(dayMatch[3]) : null;
  } else {
    const monthMatch = text.match(monthFirst);
    if (monthMatch) {
      month = MONTHS[monthMatch[1].toLowerCase()];
      day = Number(monthMatch[2]);
      year = monthMatch[3] ? Number(monthMatch[3]) : null;
    } else {
      const numericMatch = text.match(numeric);
      if (numericMatch) {
        day = Number(numericMatch[1]);
        month = Number(numericMatch[2]) - 1;
        year = Number(numericMatch[3]);
        if (year < 100) year += 2000;
      }
    }
  }

  if (day == null || month == null || day < 1 || day > 31) return null;
  const now = new Date();
  if (!year) {
    year = now.getFullYear();
    const candidate = new Date(Date.UTC(year, month, day));
    if (candidate.getTime() < now.getTime() - 7 * 86_400_000) year += 1;
  }

  let hour = 19;
  let minute = 0;
  const timeMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (timeMatch) {
    hour = Number(timeMatch[1]) % 12;
    minute = Number(timeMatch[2] ?? 0);
    if (timeMatch[3].toLowerCase() === 'pm') hour += 12;
  }
  const date = new Date(Date.UTC(year, month, day, hour - 5, minute - 30));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function cleanVenue(value: string) {
  return value
    .replace(
      /\s+(?:on\s+)?\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b.*$/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .replace(/[,.]$/, '')
    .trim();
}

function findVenue(text: string) {
  const lines = text
    .split(/\n|\.|;/)
    .map((line) => line.trim())
    .filter(Boolean);

  // Prefer an explicit "Venue:" line over an incidental "at" in a date line.
  for (const line of lines) {
    const explicit = line.match(/^(?:venue|location|place)\s*[:\-]\s*(.+)$/i);
    if (explicit) {
      const venue = cleanVenue(explicit[1]);
      if (venue.length > 2 && venue.length < 120) return venue;
    }
  }

  for (const line of lines) {
    if (/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(line) && !/\b(?:venue|location|place)\b/i.test(line)) {
      continue;
    }
    const match = line.match(/\b(?:at|venue|location|place)\s*[:\-]?\s*(.+)$/i);
    if (match) {
      const venue = cleanVenue(match[1]);
      if (venue.length > 2 && venue.length < 120) return venue;
    }
  }
  return '';
}

function findCity(text: string) {
  const found = CITIES.find((city) => new RegExp(`\\b${city}\\b`, 'i').test(text));
  return found ?? '';
}

function findHosts(text: string): string[] {
  const withMatch = text.match(
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s*(?:&|and|weds|weds\.|marries)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/
  );
  if (withMatch) return [withMatch[1], withMatch[2]];
  return [];
}

function detectType(text: string) {
  for (const hint of TYPE_HINTS) {
    if (hint.words.test(text)) return hint.type;
  }
  return 'WEDDING';
}

export function demoScan(text: string): ScanResult {
  const clean = text.replace(/\r/g, '');
  const type = detectType(clean);
  const hosts = findHosts(clean);
  const venueName = findVenue(clean);
  const city = findCity(clean);
  const startsAt = findDate(clean);
  const notes: string[] = [];

  let title = '';
  if (hosts.length === 2) {
    title = `${hosts[0]} & ${hosts[1]}`;
  } else {
    const birthday = clean.match(/([A-Z][a-zA-Z]+)\s+turns?\s+(\d{1,3})/);
    if (birthday) title = `${birthday[1]} turns ${birthday[2]}`;
  }
  if (!title) {
    const firstLine = clean
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length >= 4 && line.length <= 80 && !/^(dear|hi|hello|you are invited)/i.test(line));
    title = firstLine ? titleCase(firstLine.replace(/^(you are invited to|join us for)\s+/i, '')) : '';
  }

  if (!startsAt) notes.push('We could not find a date. Add it in the next step.');
  if (!venueName) notes.push('Add the venue and address manually.');
  if (!hosts.length) notes.push('Add the hosts’ names so we can personalise the invite.');

  return {
    title: title || `${eventTypeLabel(type)} invitation`,
    type,
    hosts,
    startsAt,
    venueName,
    city,
    address: venueName && city ? `${venueName}, ${city}` : venueName || city,
    tagline: '',
    message: '',
    confidence: startsAt && venueName && hosts.length ? 'high' : startsAt || venueName ? 'medium' : 'low',
    source: 'demo',
    notes
  };
}

function coerceScan(raw: Record<string, unknown>, fallback: ScanResult): ScanResult {
  const pick = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '');
  const hosts = Array.isArray(raw.hosts) ? raw.hosts.filter((h): h is string => typeof h === 'string').slice(0, 6) : fallback.hosts;
  const type = pick('type').toUpperCase().replace(/[\s-]/g, '_');
  const validType = ['WEDDING', 'NIKAH', 'ENGAGEMENT', 'BIRTHDAY', 'ANNIVERSARY', 'BABY_SHOWER', 'HOUSEWARMING', 'CORPORATE', 'OTHER'];
  return {
    title: pick('title') || fallback.title,
    type: validType.includes(type) ? type : fallback.type,
    hosts,
    startsAt: pick('startsAt') || fallback.startsAt,
    venueName: pick('venueName') || fallback.venueName,
    city: pick('city') || fallback.city,
    address: pick('address') || fallback.address,
    tagline: pick('tagline'),
    message: pick('message'),
    confidence: 'high',
    source: 'openai',
    notes: ['Reviewed by AI Atelier. Check every field before publishing.']
  };
}

export async function scanInvitation(input: { text?: string; image?: string }): Promise<ScanResult> {
  const text = input.text ?? '';
  const fallback = demoScan(text || 'A celebration invitation');

  if (serverEnv.demoMode || isDummyKey(serverEnv.openaiKey)) {
    return {
      ...fallback,
      notes: [
        ...fallback.notes,
        'Demo mode: set DEMO_MODE=false and connect an OpenAI key to read images and messier invitations automatically.'
      ]
    };
  }

  try {
    const prompt = `You extract event details from an Indian invitation.
Return ONLY a JSON object with these keys:
title, type (WEDDING|NIKAH|ENGAGEMENT|BIRTHDAY|ANNIVERSARY|BABY_SHOWER|HOUSEWARMING|CORPORATE|OTHER),
hosts (array of names), startsAt (ISO 8601 with +05:30 offset, or null),
venueName, city, address, tagline (max 120 chars), message (a warm 2-sentence invite message).
Do not invent facts. If a field is absent, use an empty string (or null for startsAt).
Invitation text:
${text || '(read the attached image)'}`;

    const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
    if (input.image) content.push({ type: 'image_url', image_url: { url: input.image } });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serverEnv.openaiKey}`
      },
      body: JSON.stringify({
        model: serverEnv.openaiModel,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'You are a meticulous event-details extractor. You never invent information.'
          },
          { role: 'user', content }
        ]
      }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`OpenAI responded ${response.status}`);
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = payload.choices?.[0]?.message?.content;
    if (!raw) throw new Error('Empty AI response');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return coerceScan(parsed, fallback);
  } catch (error) {
    return {
      ...fallback,
      notes: [
        ...fallback.notes,
        `AI reading failed (${error instanceof Error ? error.message : 'unknown error'}). We used the offline parser instead.`
      ]
    };
  }
}
