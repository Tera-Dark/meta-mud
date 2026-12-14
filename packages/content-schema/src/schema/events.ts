import { z } from 'zod';
import '../errors';

export const eventTriggerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('enterRoom'),
    room: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('takeItem'),
    item: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('flagChanged'),
    flag: z.string().min(1),
  }),
  z.object({
    type: z.literal('talk'),
    npc: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('search'),
    room: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('timeHour'),
    hours: z.array(z.number().int().min(0)).min(1),
  }),
]);

export const worldEventSchema = z.object({
  id: z.string().min(1),
  trigger: eventTriggerSchema,
  once: z.boolean().optional(),
  cond: z.unknown().optional(),
  effects: z.array(z.unknown()),
});

export const eventsFileSchema = z.object({
  events: z.array(worldEventSchema),
});

export type AuthorEventTrigger = z.infer<typeof eventTriggerSchema>;
export type AuthorWorldEvent = z.infer<typeof worldEventSchema>;
export type AuthorEventsFile = z.infer<typeof eventsFileSchema>;
