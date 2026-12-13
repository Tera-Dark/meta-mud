import type { AreaDef } from '@mud/engine-core';
import { z } from 'zod';
import '../errors';
import { itemStackSchema } from './manifest';

export const areaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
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
export type AuthorMapFile = z.infer<typeof mapFileSchema>;
export type AuthorRoom = AuthorMapFile['rooms'][number];

type AssertAssignable<_Target, _Source extends _Target> = true;
type _AreaMatchesEngine = AssertAssignable<
  AreaDef,
  z.infer<typeof areaSchema>
>;
