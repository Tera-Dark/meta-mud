import type { NpcDef } from '@mud/engine-core';
import { z } from 'zod';
import '../errors';

export const npcSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
});

export const npcsFileSchema = z.object({
  npcs: z.array(npcSchema),
});

export type AuthorNpcsFile = z.infer<typeof npcsFileSchema>;

type AssertAssignable<_Target, _Source extends _Target> = true;
type _NpcMatchesEngine = AssertAssignable<NpcDef, z.infer<typeof npcSchema>>;
