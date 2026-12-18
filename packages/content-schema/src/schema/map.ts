import type { AreaDef } from '@mud/engine-core';
import { z } from 'zod';
import '../errors';
import { backdropKindSchema, backdropSchema, itemStackSchema } from './manifest';

export { backdropKindSchema, backdropSchema };

export const areaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  backdrop: backdropSchema.optional(),
  isDungeon: z.boolean().optional(),
});

const flagValueSchema = z.union([z.boolean(), z.number(), z.string()]);

export const conditionalTextSchema = z.object({
  when: z.unknown().optional(),
  text: z.string(),
});

export const useItemReactionSchema = z.object({
  item: z.string().min(1),
  consume: z.boolean().optional(),
  requires: z.unknown().optional(),
  blockedText: z.string().optional(),
  effects: z.array(z.unknown()),
});

export const propActionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  visibleIf: z.unknown().optional(),
  requires: z.unknown().optional(),
  blockedText: z.string().optional(),
  effects: z.array(z.unknown()),
});

export const propPuzzleSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('sequence'),
    steps: z.array(z.string().min(1)).min(1),
    options: z.array(z.string().min(1)).min(1),
    prompt: z.string().optional(),
    resetOnWrong: z.boolean().optional(),
    wrongEffects: z.array(z.unknown()).optional(),
    solvedFlag: z.string().min(1).optional(),
    solvedEffects: z.array(z.unknown()),
  }),
  z.object({
    kind: z.literal('code'),
    answers: z.array(z.string().min(1)).min(1),
    prompt: z.string().optional(),
    caseSensitive: z.boolean().optional(),
    wrongEffects: z.array(z.unknown()).optional(),
    solvedFlag: z.string().min(1).optional(),
    solvedEffects: z.array(z.unknown()),
  }),
]);

export const propSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  visibleIf: z.unknown().optional(),
  actions: z.array(propActionSchema).default([]),
  useItem: z.array(useItemReactionSchema).optional(),
  puzzle: propPuzzleSchema.optional(),
  initialState: z.record(z.string().min(1), flagValueSchema).optional(),
});

export const authorExitSchema = z.object({
  dir: z.string().min(1),
  to: z.string().min(1),
  visibleIf: z.unknown().optional(),
  requires: z.unknown().optional(),
  blockedText: z.string().optional(),
});

export const authorRoomSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  area: z.string().min(1).optional(),
  pos: z
    .object({
      x: z.number().int(),
      y: z.number().int(),
    })
    .optional(),
  exits: z.array(authorExitSchema).default([]),
  items: z.array(itemStackSchema).default([]),
  npcs: z.array(z.string().min(1)).default([]),
  descriptions: z.array(conditionalTextSchema).optional(),
  props: z.array(propSchema).optional(),
  searchEffects: z.array(z.unknown()).optional(),
  backdrop: backdropSchema.optional(),
  behaviors: z.array(z.string().min(1)).optional(),
});

export const mapFileSchema = z
  .object({
    area: areaSchema,
    rooms: z.array(authorRoomSchema),
  })
  .transform((data) => ({
    area: data.area,
    rooms: data.rooms.map((room) => ({
      ...room,
      area: room.area ?? data.area.id,
    })),
  }));

export type AuthorExit = z.infer<typeof authorExitSchema>;
export type AuthorProp = z.infer<typeof propSchema>;
export type AuthorUseItemReaction = z.infer<typeof useItemReactionSchema>;
export type AuthorMapFile = z.infer<typeof mapFileSchema>;
export type AuthorRoom = AuthorMapFile['rooms'][number];

type AssertAssignable<_Target, _Source extends _Target> = true;
type _AreaMatchesEngine = AssertAssignable<
  AreaDef,
  z.infer<typeof areaSchema>
>;
