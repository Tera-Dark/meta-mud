export interface OnboardingProgress {
  dismissed: boolean;
  manualDone: string[];
}

const STORAGE_PREFIX = 'mud:onboarding:';

function makeKey(worldId: string, slot: number): string {
  return `${STORAGE_PREFIX}${worldId}:slot${slot}`;
}

export function loadOnboardingProgress(
  worldId: string,
  slot: number,
): OnboardingProgress {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { dismissed: false, manualDone: [] };
  }
  try {
    const raw = window.localStorage.getItem(makeKey(worldId, slot));
    if (!raw) {
      return { dismissed: false, manualDone: [] };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      return { dismissed: false, manualDone: [] };
    }
    const obj = parsed as Record<string, unknown>;
    return {
      dismissed: obj.dismissed === true,
      manualDone: Array.isArray(obj.manualDone)
        ? obj.manualDone.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { dismissed: false, manualDone: [] };
  }
}

export function saveOnboardingProgress(
  worldId: string,
  slot: number,
  progress: OnboardingProgress,
): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(makeKey(worldId, slot), JSON.stringify(progress));
  } catch {
    // 忽略异常
  }
}

export function clearOnboardingProgress(worldId: string, slot: number): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.removeItem(makeKey(worldId, slot));
  } catch {
    // 忽略异常
  }
}
