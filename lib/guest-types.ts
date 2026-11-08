export type GuestRsvp = {
  response: string;
  attendees: number;
  mealPreference: string | null;
  message: string | null;
};

export type GuestRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  groupName: string | null;
  side: string | null;
  status: string;
  plusOnesAllowed: number;
  mealPreference: string | null;
  notes: string | null;
  createdAt: string;
  lastOpenedAt: string | null;
  rsvp: GuestRsvp | null;
  checkedInAt: string | null;
  guestUrl: string | null;
  passUrl: string | null;
};

export const GUEST_SIDES = [
  { value: 'FAMILY', label: 'Family' },
  { value: 'FRIENDS', label: 'Friends' },
  { value: 'BRIDE', label: 'Bride’s side' },
  { value: 'GROOM', label: 'Groom’s side' },
  { value: 'WORK', label: 'Work' },
  { value: 'OTHER', label: 'Other' }
] as const;

export const GUEST_STATUSES = [
  { value: 'PENDING', label: 'Invited' },
  { value: 'OPENED', label: 'Opened' },
  { value: 'ATTENDING', label: 'Attending' },
  { value: 'MAYBE', label: 'Maybe' },
  { value: 'DECLINED', label: 'Declined' }
] as const;

export const GUEST_SIDE_LABELS: Record<string, string> = Object.fromEntries(
  GUEST_SIDES.map((side) => [side.value, side.label])
);

export function guestStatusLabel(status: string) {
  return GUEST_STATUSES.find((item) => item.value === status)?.label ?? status;
}

export function formatPhone(phone?: string | null) {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}
