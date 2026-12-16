import type { ModifierDef } from '@mud/engine-core';
import { z } from 'zod';
import '../errors';

export const modifierSchema = z.object({
  stat: z.string().min(1),
  add: z.number().optional(),
  mul: z.number().optional(),
});

export const authorItemSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string(),
    stackable: z.boolean().default(false),
    maxStack: z.number().int().min(1).optional(),
    slot: z.string().min(1).optional(),
    modifiers: z.array(modifierSchema).default([]),
    use: z.array(z.unknown()).optional(),
    consumable: z.boolean().default(false),
    value: z.number().min(0).default(0),
    tags: z.array(z.string().min(1)).default([]),
    rarity: z.string().min(1).optional(),
    category: z.enum(['equipment', 'consumable', 'misc']).optional(),
    weaponType: z.string().min(1).optional(),
    castMs: z.number().int().min(0).optional(),
  })
  .transform((item) => ({
    ...item,
    maxStack: item.maxStack ?? (item.stackable ? 99 : 1),
  }));

export const itemsFileSchema = z.object({
  items: z.array(authorItemSchema),
});

export type AuthorItem = z.infer<typeof authorItemSchema>;
export type AuthorItemsFile = z.infer<typeof itemsFileSchema>;

type AssertAssignable<_Target, _Source extends _Target> = true;
type _ModifierMatchesEngine = AssertAssignable<
  ModifierDef,
  z.infer<typeof modifierSchema>
>;
