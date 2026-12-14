import { z } from 'zod';
import '../errors';
import { useItemReactionSchema } from './map';

export const npcScheduleSchema = z.object({
  hours: z.array(z.number().int().min(0)).min(1),
  room: z.string().min(1),
});

export const npcSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  dialogue: z.string().min(1).optional(),
  visibleIf: z.unknown().optional(),
  schedule: z.array(npcScheduleSchema).optional(),
  useItem: z.array(useItemReactionSchema).optional(),
});

export const npcsFileSchema = z.object({
  npcs: z.array(npcSchema),
});

export type AuthorNpc = z.infer<typeof npcSchema>;
export type AuthorNpcsFile = z.infer<typeof npcsFileSchema>;
