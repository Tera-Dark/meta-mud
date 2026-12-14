import { z } from 'zod';
import '../errors';

export const dialogueChoiceSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  visibleIf: z.unknown().optional(),
  requires: z.unknown().optional(),
  blockedText: z.string().optional(),
  effects: z.array(z.unknown()).optional(),
  next: z.string().min(1).optional(),
});

export const dialogueNodeSchema = z.object({
  id: z.string().min(1),
  speaker: z.string().min(1).optional(),
  text: z.string(),
  effects: z.array(z.unknown()).optional(),
  choices: z.array(dialogueChoiceSchema).default([]),
});

export const dialogueSchema = z.object({
  id: z.string().min(1),
  start: z.string().min(1),
  nodes: z.array(dialogueNodeSchema).min(1),
});

export const dialoguesFileSchema = z.object({
  dialogues: z.array(dialogueSchema),
});

export type AuthorDialogueChoice = z.infer<typeof dialogueChoiceSchema>;
export type AuthorDialogueNode = z.infer<typeof dialogueNodeSchema>;
export type AuthorDialogue = z.infer<typeof dialogueSchema>;
export type AuthorDialoguesFile = z.infer<typeof dialoguesFileSchema>;
