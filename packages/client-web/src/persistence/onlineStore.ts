export interface OnlineConnectionPrefs {
  serverUrl: string;
  token?: string;
  username?: string;
}

const STORAGE_KEY = 'meta-mud.online.v1';

export function getDefaultServerUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, port, origin } = window.location;
    if (
      (protocol === 'http:' || protocol === 'https:') &&
      port !== '5173' &&
      !hostname.endsWith('github.io')
    ) {
      return origin;
    }
  }
  return 'http://localhost:3001';
}

export function loadOnlinePrefs(): OnlineConnectionPrefs {
  const fallback: OnlineConnectionPrefs = {
    serverUrl: getDefaultServerUrl(),
  };
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<OnlineConnectionPrefs>;
    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }
    return {
      serverUrl:
        typeof parsed.serverUrl === 'string' && parsed.serverUrl.trim().length > 0
          ? parsed.serverUrl.trim()
          : fallback.serverUrl,
      ...(typeof parsed.token === 'string' && parsed.token
        ? { token: parsed.token }
        : {}),
      ...(typeof parsed.username === 'string' && parsed.username
        ? { username: parsed.username }
        : {}),
    };
  } catch {
    return fallback;
  }
}

export function saveOnlinePrefs(prefs: OnlineConnectionPrefs): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // 忽略无 localStorage 或隐私模式写入异常
  }
}

export function normalizeServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}
