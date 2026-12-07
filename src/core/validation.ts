import { z } from 'zod/mini';

export const StringArraySchema = z.array(z.string());
export const KeyMapSchema = z.record(z.string(), z.array(z.string()));
export const ProgressSchema = z.object({
  id: z.string(),
  growth: z.number(),
  growthLevel: z.number(),
  xp: z.number(),
  updated: z.number(),
});
export const ProfileSchema = z.object({
  id: z.string(),
  xp: z.number(),
  updated: z.number(),
});
export const JournalSchema = z.object({
  meals: z.number(),
  bonds: z.number(),
  photographs: z.number(),
  deepest: z.number(),
  minutes: z.number(),
});
