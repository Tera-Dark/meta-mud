import type { WorldManifest } from '@mud/engine-core';
import { z } from 'zod';
import '../errors';

export const itemStackSchema = z.object({
  item: z.string().min(1),
  count: z.number().int().min(1).default(1),
});

export const statDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['base', 'derived', 'resource']),
  default: z.number().optional(),
  formula: z.string().optional(),
  max: z.string().optional(),
  hidden: z.boolean().optional(),
});

export const slotDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

export const rarityDefSchema = z.object({
  name: z.string().min(1),
  color: z.string().min(1).optional(),
});

export const themeDefSchema = z.object({
  colors: z
    .object({
      paper: z.string().optional(),
      paperDeep: z.string().optional(),
      ink: z.string().optional(),
      inkLight: z.string().optional(),
      accent: z.string().optional(),
      gold: z.string().optional(),
      line: z.string().optional(),
    })
    .optional(),
  fonts: z
    .object({
      body: z.string().optional(),
      title: z.string().optional(),
    })
    .optional(),
});

export const manifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().optional(),
  engineVersion: z.string().min(1).default('1'),
  start: z.object({
    room: z.string().min(1),
    stats: z.record(z.string().min(1), z.number()).optional(),
    items: z.array(itemStackSchema).optional(),
  }),
  stats: z.array(statDefSchema),
  equipmentSlots: z.array(slotDefSchema).default([]),
  currencyStat: z.string().min(1).optional(),
  time: z.object({
    ticksPerHour: z.number().int().min(1),
    hourNames: z.array(z.string().min(1)),
    startHour: z.number().int().min(0),
  }),
  globalFlags: z.array(z.string().min(1)).default([]),
  idRenames: z.record(z.string().min(1), z.string().min(1)).default({}),
  plugins: z.array(z.string().min(1)).default([]),
  theme: themeDefSchema.optional(),
  terms: z.record(z.string().min(1), z.string()).optional(),
  rarities: z.record(z.string().min(1), rarityDefSchema).optional(),
});

type AssertAssignable<_Target, _Source extends _Target> = true;
type _ManifestMatchesEngine = AssertAssignable<
  WorldManifest,
  z.infer<typeof manifestSchema>
>;
