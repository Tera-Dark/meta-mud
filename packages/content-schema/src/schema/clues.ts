import type { ClueDef } from '@mud/engine-core';
import { z } from 'zod';
import '../errors';

export const clueSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  content: z.string(),
  category: z.string().min(1).optional(),
});

export const cluesFileSchema = z.object({
  clues: z.array(clueSchema),
});

export type AuthorClue = z.infer<typeof clueSchema>;
export type AuthorCluesFile = z.infer<typeof cluesFileSchema>;

type AssertAssignable<_Target, _Source extends _Target> = true;
type _ClueMatchesEngine = AssertAssignable<ClueDef, z.infer<typeof clueSchema>>;
