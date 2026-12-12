import type {
  CommandHandler,
  ConditionHandler,
  EffectHandler,
} from './context';

export interface EnginePlugin {
  name: string;
  conditions?: Record<string, ConditionHandler>;
  effects?: Record<string, EffectHandler>;
  commands?: Record<string, CommandHandler>;
}
