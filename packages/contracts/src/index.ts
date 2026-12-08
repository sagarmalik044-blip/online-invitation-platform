import { z } from 'zod';

// One example contract: the /healthz response. Real API contracts land with
// P5-06 (Bible §9, "contracts first"); this only proves the zod toolchain.
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  commit: z.string().min(1),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
