import type { Id, OnboardingHighlight, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { createReadonlyChecker } from './helpers';

export interface OnboardingStepView {
  id: Id;
  title: string;
  hint: string;
  highlight?: OnboardingHighlight;
  done: boolean;
}

export interface OnboardingView {
  enabled: boolean;
  totalSteps: number;
  completedCount: number;
  steps: OnboardingStepView[];
  currentStep?: OnboardingStepView;
  allDone: boolean;
  completionText?: string;
}

/**
 * 构建指定玩家当前的新手引导进度视图（无副作用）。
 */
export function getOnboardingView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
  manualCompletedIds?: ReadonlySet<Id>,
): OnboardingView {
  requirePlayer(src.state, playerId);
  const onboarding = src.bundle.manifest.onboarding;
  if (!onboarding || onboarding.steps.length === 0) {
    return {
      enabled: false,
      totalSteps: 0,
      completedCount: 0,
      steps: [],
      allDone: true,
    };
  }

  const check = createReadonlyChecker(src, playerId);
  const steps: OnboardingStepView[] = onboarding.steps.map((step) => {
    const manualDone = manualCompletedIds?.has(step.id) ?? false;
    const condDone = step.doneIf ? check(step.doneIf) : false;
    const done = manualDone || condDone;
    const view: OnboardingStepView = {
      id: step.id,
      title: step.title,
      hint: step.hint,
      done,
    };
    if (step.highlight !== undefined) {
      view.highlight = step.highlight;
    }
    return view;
  });

  const completedCount = steps.filter((s) => s.done).length;
  const currentStep = steps.find((s) => !s.done);
  const allDone = completedCount === steps.length;

  const result: OnboardingView = {
    enabled: true,
    totalSteps: steps.length,
    completedCount,
    steps,
    allDone,
  };
  if (currentStep !== undefined) {
    result.currentStep = currentStep;
  }
  if (onboarding.completionText !== undefined) {
    result.completionText = onboarding.completionText;
  }
  return result;
}
