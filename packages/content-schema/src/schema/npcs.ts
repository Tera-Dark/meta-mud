import { z } from 'zod';
import '../errors';
import {
  conditionalTextSchema,
  propActionSchema,
  useItemReactionSchema,
} from './map';

export const npcScheduleSchema = z.object({
  hours: z.array(z.number().int().min(0)).min(1),
  room: z.string().min(1),
});

export const npcShopItemSchema = z.object({
  item: z.string().min(1),
  price: z.number().finite().min(0),
  requires: z.unknown().optional(),
  blockedText: z.string().optional(),
});

export const npcShopSchema = z.object({
  sellRate: z.number().finite().min(0).max(2).optional(),
  items: z.array(npcShopItemSchema),
});

export const npcGiftPrefSchema = z.object({
  item: z.string().min(1),
  delta: z.number().finite(),
  response: z.string().optional(),
  effects: z.array(z.unknown()).optional(),
});

export const npcSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  title: z.string().min(1).optional(),
  role: z.string().min(1).optional(),
  greetings: z.array(conditionalTextSchema).optional(),
  dialogue: z.string().min(1).optional(),
  visibleIf: z.unknown().optional(),
  schedule: z.array(npcScheduleSchema).optional(),
  useItem: z.array(useItemReactionSchema).optional(),
  actions: z.array(propActionSchema).optional(),
  shop: npcShopSchema.optional(),
  gifts: z.array(npcGiftPrefSchema).optional(),
  defaultGiftDelta: z.number().finite().optional(),
});

export const npcsFileSchema = z.object({
  npcs: z.array(npcSchema),
});

export type AuthorNpc = z.infer<typeof npcSchema>;
export type AuthorNpcsFile = z.infer<typeof npcsFileSchema>;
