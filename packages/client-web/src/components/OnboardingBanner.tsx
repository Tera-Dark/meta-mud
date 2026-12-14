import { useState } from 'react';
import type { OnboardingView } from '@mud/engine-core';

export interface OnboardingBannerProps {
  view: OnboardingView;
  onDismiss(): void;
}

export function OnboardingBanner({ view, onDismiss }: OnboardingBannerProps) {
  const [showDetail, setShowDetail] = useState(false);

  if (!view.enabled) {
    return null;
  }

  if (view.allDone) {
    return (
      <section
        className="onboarding-banner onboarding-banner-done"
        aria-label="新手引导"
      >
        <div className="onboarding-banner-head">
          <div className="onboarding-line-left">
            <span className="onboarding-badge onboarding-badge-done">
              指引完成 {view.completedCount}/{view.totalSteps}
            </span>
            <span className="onboarding-inline-hint">
              {view.completionText ?? '你已熟悉基本操作，祝江湖顺风！'}
            </span>
          </div>
          <button type="button" className="btn btn-xs" onClick={onDismiss}>
            收起
          </button>
        </div>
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
        <div className="onboarding-line-left">
          <span className="onboarding-badge">
            初入江湖 {view.completedCount + 1}/{view.totalSteps}
          </span>
          <strong className="onboarding-title">{current.title}</strong>
          {!showDetail && (
            <span className="onboarding-inline-hint">{current.hint}</span>
          )}
        </div>
        <div className="onboarding-actions">
          <button
            type="button"
            className="btn btn-xs"
            aria-expanded={showDetail}
            onClick={() => setShowDetail((v) => !v)}
          >
            {showDetail ? '收起说明' : '指引'}
          </button>
          <button type="button" className="btn btn-xs" onClick={onDismiss}>
            跳过引导
          </button>
        </div>
      </div>
      {showDetail && <p className="onboarding-hint">{current.hint}</p>}
    </section>
  );
}
