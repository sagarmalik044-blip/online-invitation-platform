import { z } from 'zod';

const phone = z
  .string()
  .trim()
  .min(8, 'Enter a valid phone number')
  .max(18, 'Phone number is too long')
  .regex(/^[+\d][\d\s-]{6,17}$/, 'Enter a valid phone number');

const optionalPhone = z
  .string()
  .trim()
  .max(18)
  .optional()
  .transform((value) => (value ? value : undefined));

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Tell us your name').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .max(72, 'Password is too long')
    .regex(/[a-zA-Z]/, 'Include at least one letter')
    .regex(/[0-9]/, 'Include at least one number'),
  phone: optionalPhone
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72)
});

export const eventTypeEnum = z.enum([
  'WEDDING',
  'NIKAH',
  'ENGAGEMENT',
  'BIRTHDAY',
  'ANNIVERSARY',
  'BABY_SHOWER',
  'HOUSEWARMING',
  'CORPORATE',
  'OTHER'
]);

export const planEnum = z.enum(['FREE', 'UTSAV', 'ATELIER']);

export const eventCreateSchema = z.object({
  title: z.string().trim().min(2, 'Give your event a name').max(100),
  type: eventTypeEnum.default('WEDDING'),
  startsAt: z.string().min(4, 'Choose a date and time'),
  endsAt: z.string().optional().nullable(),
  timezone: z.string().default('Asia/Kolkata'),
  tagline: z.string().trim().max(140).optional().or(z.literal('')),
  hosts: z.array(z.string().trim().min(1).max(60)).max(6).default([]),
  venueName: z.string().trim().max(120).optional().or(z.literal('')),
  address: z.string().trim().max(240).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  story: z.string().trim().max(2000).optional().or(z.literal('')),
  templateSlug: z.string().trim().min(2).max(40).default('gulmohar')
});

export const eventUpdateSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  type: eventTypeEnum.optional(),
  tagline: z.string().trim().max(140).nullable().optional(),
  hosts: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
  story: z.string().trim().max(4000).nullable().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().nullable().optional(),
  timezone: z.string().max(60).optional(),
  venueName: z.string().trim().max(140).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  mapUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal('')),
  language: z.enum(['en', 'hi']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  invitation: z
    .object({
      templateSlug: z.string().trim().min(2).max(40).optional(),
      message: z.string().trim().max(2000).nullable().optional(),
      allowRsvp: z.boolean().optional(),
      allowWishes: z.boolean().optional(),
      allowGifts: z.boolean().optional(),
      rsvpDeadline: z.string().nullable().optional(),
      design: z.record(z.unknown()).optional()
    })
    .optional()
});

export const guestSideEnum = z.enum(['BRIDE', 'GROOM', 'FAMILY', 'FRIENDS', 'WORK', 'OTHER']);

export const guestCreateSchema = z.object({
  name: z.string().trim().min(2, 'Guest name is required').max(80),
  phone: optionalPhone,
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  groupName: z.string().trim().max(60).optional().or(z.literal('')),
  side: guestSideEnum.default('FAMILY'),
  plusOnesAllowed: z.coerce.number().int().min(0).max(8).default(0),
  invitedEvents: z.array(z.string().max(40)).max(12).default([]),
  language: z.enum(['en', 'hi']).default('en')
});

export const guestImportSchema = z.object({
  guests: z.array(guestCreateSchema).min(1, 'Add at least one guest').max(300)
});

export const guestUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: optionalPhone.nullable().optional(),
  email: z.string().trim().toLowerCase().email().nullable().optional().or(z.literal('')),
  groupName: z.string().trim().max(60).nullable().optional(),
  side: guestSideEnum.optional(),
  status: z.enum(['PENDING', 'OPENED', 'ATTENDING', 'DECLINED', 'MAYBE']).optional(),
  plusOnesAllowed: z.coerce.number().int().min(0).max(8).optional(),
  mealPreference: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional()
});

export const rsvpSchema = z.object({
  shareSlug: z.string().trim().min(2).max(80),
  guestToken: z.string().trim().max(200).optional(),
  name: z.string().trim().min(2, 'Please share your name').max(80),
  phone: z.string().trim().min(8, 'Please share a phone number').max(18).optional().or(z.literal('')),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  response: z.enum(['ATTENDING', 'DECLINED', 'MAYBE']),
  attendees: z.coerce.number().int().min(1).max(10).default(1),
  mealPreference: z.string().trim().max(80).optional().or(z.literal('')),
  message: z.string().trim().max(600).optional().or(z.literal(''))
});

export const wishSchema = z.object({
  shareSlug: z.string().trim().min(2).max(80),
  guestToken: z.string().trim().max(200).optional(),
  guestName: z.string().trim().min(2, 'Please add your name').max(80),
  message: z.string().trim().min(2, 'Write a little something').max(600),
  mediaUrl: z.string().trim().url().max(500).optional().or(z.literal(''))
});

export const checkinSchema = z.object({
  eventId: z.string().min(4),
  guestId: z.string().optional(),
  guestToken: z.string().optional(),
  note: z.string().trim().max(200).optional()
});

export const aiScanSchema = z.object({
  text: z.string().trim().max(6000).optional().or(z.literal('')),
  image: z
    .string()
    .max(7_000_000)
    .regex(/^data:image\/(png|jpe?g|webp);base64,/, 'Upload a PNG, JPG or WebP image')
    .optional()
});

export const checkoutSchema = z.object({
  eventId: z.string().min(4),
  plan: z.enum(['UTSAV', 'ATELIER'])
});

export const paymentVerifySchema = z.object({
  orderId: z.string().min(4),
  paymentId: z.string().min(4),
  signature: z.string().min(8)
});

export const giftCheckoutSchema = z.object({
  shareSlug: z.string().min(2),
  guestName: z.string().trim().min(2).max(80),
  amountCents: z.coerce.number().int().min(10_000).max(50_000_000),
  message: z.string().trim().max(300).optional().or(z.literal(''))
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Tell us your name').max(60),
  phone: z
    .string()
    .trim()
    .max(18)
    .regex(/^[+\d][\d\s-]{6,17}$/, 'Enter a valid phone number')
    .nullable()
    .optional()
    .or(z.literal('')),
  image: z.string().url().max(500).optional().or(z.literal(''))
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(72),
  newPassword: z
    .string()
    .min(8, 'Use at least 8 characters')
    .max(72, 'Password is too long')
    .regex(/[a-zA-Z]/, 'Include at least one letter')
    .regex(/[0-9]/, 'Include at least one number')
});

export type EventCreateInput = z.infer<typeof eventCreateSchema>;
export type GuestCreateInput = z.infer<typeof guestCreateSchema>;
export type ScanResult = {
  title: string;
  type: string;
  hosts: string[];
  startsAt: string | null;
  venueName: string;
  city: string;
  address: string;
  tagline: string;
  message: string;
  confidence: 'high' | 'medium' | 'low';
  source: 'openai' | 'demo';
  notes: string[];
};
