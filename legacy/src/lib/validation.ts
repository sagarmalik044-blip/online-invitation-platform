import { z } from 'zod';

// Centralized input validation (XSS/SQLi defense starts here; Prisma parameterizes queries).
export const customizeSchema = z.object({
  groomName: z.string().min(1).max(80),
  brideName: z.string().min(1).max(80),
  date: z.string().min(4).max(40),
  venue: z.string().min(1).max(200),
  message: z.string().max(2000).optional(),
  palette: z.enum(['hindu-maroon-gold', 'nikah-emerald-gold', 'christian-ivory-gold', 'sikh-saffron-navy', 'modern-pastel']).optional(),
  musicUrl: z.string().url().max(500).optional(),
  photos: z.array(z.string().url().max(500)).max(10).optional(),
  rsvpFields: z.array(z.enum(['meal', 'plusOne', 'attendance'])).optional()
});

export const guestBulkSchema = z.object({
  guests: z.array(z.object({
    name: z.string().min(1).max(100),
    email: z.string().email().max(200).optional(),
    phone: z.string().max(20).optional()
  })).min(1).max(2000)
});

export const rsvpSchema = z.object({
  attending: z.enum(['yes', 'no', 'maybe']),
  plusOnes: z.number().int().min(0).max(10).optional(),
  meal: z.string().max(50).optional(),
  note: z.string().max(500).optional()
});

export function sanitizeText(s: string): string {
  return s.replace(/[<>"'`]/g, '').slice(0, 2000);
}
