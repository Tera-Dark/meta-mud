import type { OnboardingView } from '@mud/engine-core';

export interface OnboardingBannerProps {
  view: OnboardingView;
  onDismiss(): void;
}

export function OnboardingBanner({ view, onDismiss }: OnboardingBannerProps) {
  if (!view.enabled) {
    return null;
  }

  if (view.allDone) {
    return (
      <section className="onboarding-banner onboarding-banner-done" aria-label="新手引导">
        <div className="onboarding-banner-head">
          <span className="onboarding-badge onboarding-badge-done">
            指引完成 {view.completedCount}/{view.totalSteps}
          </span>
          <button type="button" className="btn btn-xs" onClick={onDismiss}>
            收起
          </button>
        </div>
        <p className="onboarding-hint">
          {view.completionText ?? '你已熟悉基本操作，祝江湖顺风！'}
        </p>
      </section>
    );
  }

  const current = view.currentStep;
  if (!current) {
    return null;
  }

  return (
    <section className="onboarding-banner" aria-label="新手引导">
      <div className="onboarding-banner-head">
        <div className="entity-card-title">
          <span className="onboarding-badge">
            初入江湖 {view.completedCount + 1}/{view.totalSteps}
          </span>
          <strong className="onboarding-title">{current.title}</strong>
        </div>
        <button type="button" className="btn btn-xs" onClick={onDismiss}>
          跳过引导
        </button>
      </div>
      <p className="onboarding-hint">{current.hint}</p>
    </section>
  );
}
