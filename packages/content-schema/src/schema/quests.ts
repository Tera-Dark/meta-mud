import { z } from 'zod';
import '../errors';

export const questObjectiveSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  doneIf: z.unknown(),
});

export const questStageSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  objectives: z.array(questObjectiveSchema).optional(),
  next: z.string().min(1).optional(),
  onComplete: z.array(z.unknown()).optional(),
});

export const questSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  stages: z.array(questStageSchema).min(1),
  onComplete: z.array(z.unknown()).optional(),
});

export const questsFileSchema = z.object({
  quests: z.array(questSchema),
});

export type AuthorQuestObjective = z.infer<typeof questObjectiveSchema>;
export type AuthorQuestStage = z.infer<typeof questStageSchema>;
export type AuthorQuest = z.infer<typeof questSchema>;
export type AuthorQuestsFile = z.infer<typeof questsFileSchema>;
