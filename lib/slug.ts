const RESERVED = new Set([
  'admin',
  'api',
  'dashboard',
  'studio',
  'login',
  'signup',
  'pricing',
  'templates',
  'occasions',
  'about',
  'faq',
  'legal',
  'i',
  'checkin',
  'invite',
  'host',
  'help'
]);

export function slugify(input: string) {
  const slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (!slug || RESERVED.has(slug)) return 'celebration';
  return slug;
}

export function randomSuffix(length = 6) {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

export function buildEventSlug(title: string) {
  return `${slugify(title)}-${randomSuffix(5)}`;
}

export function buildShareSlug(title: string) {
  return `${slugify(title)}-${randomSuffix(6)}`;
}

export function normalizePhone(input: string) {
  const digits = input.replace(/[^\d]/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+91${digits.slice(1)}`;
  return digits ? `+${digits}` : '';
}

export function isReservedSlug(input: string) {
  return RESERVED.has(input);
}
