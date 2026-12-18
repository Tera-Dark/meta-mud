import { useEffect, useRef, useState } from 'react';
import type { WorldBundle } from '@mud/engine-core';
import {
  RemoteGameSession,
  type RemoteWelcomePayload,
  buildWsUrl,
} from '../game/RemoteGameSession';
import {
  loadOnlinePrefs,
  normalizeServerUrl,
  saveOnlinePrefs,
} from '../persistence/onlineStore';
import { ModalSheet } from './ModalSheet';
import {
  OriginCreationForm,
  type OriginCreationResult,
} from './OriginCreationForm';

export interface OnlineWorldSummary {
  id: string;
  name: string;
  version: string;
  description: string;
  onlineCount: number;
}

export interface OnlineConnectModalProps {
  onConnected(session: RemoteGameSession): void;
  onClose(): void;
}

interface PendingCharacterSetup {
  bundle: WorldBundle;
  serverUrl: string;
  token: string;
  username: string;
  socket: WebSocket;
  seed: number;
}

/**
 * 联机大厅弹窗：检测服务器、登录/注册账号、选世界并直接完成云端建角（单层弹窗，无叠窗）。
 */
export function OnlineConnectModal({
  onConnected,
  onClose,
}: OnlineConnectModalProps) {
  const initialPrefs = loadOnlinePrefs();
  const [serverUrl, setServerUrl] = useState(initialPrefs.serverUrl);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [usernameInput, setUsernameInput] = useState(
    initialPrefs.username ?? '',
  );
  const [passwordInput, setPasswordInput] = useState('');
  const [token, setToken] = useState<string | undefined>(initialPrefs.token);
  const [authedUser, setAuthedUser] = useState<string | undefined>(
    initialPrefs.username,
  );
  const [worlds, setWorlds] = useState<OnlineWorldSummary[]>([]);
  const [serverStatusText, setServerStatusText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingCreate, setPendingCreate] =
    useState<PendingCharacterSetup | null>(null);

  const pendingSocketRef = useRef<WebSocket | null>(null);

  function closePendingSocket() {
    if (pendingSocketRef.current) {
      try {
        pendingSocketRef.current.close(1000, 'Cancelled');
      } catch {
        // 忽略关闭异常
      }
      pendingSocketRef.current = null;
    }
  }

  useEffect(() => {
    void checkServerHealth(initialPrefs.serverUrl);
    return () => {
      closePendingSocket();
    };
    // 仅首次挂载检测上次保存的服务器地址
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function checkServerHealth(rawUrl = serverUrl) {
    const base = normalizeServerUrl(rawUrl);
    if (!base) {
      setError('请输入联机服务器地址（例如 http://localhost:3001）。');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const resp = await fetch(`${base}/api/health`);
      const data = (await resp.json()) as {
        ok?: boolean;
        worlds?: OnlineWorldSummary[];
      };
      if (!resp.ok || !data.ok) {
        throw new Error('服务器健康检查未通过。');
      }
      const list = data.worlds ?? [];
      setWorlds(list);
      setServerStatusText(`已连接服务器（共 ${list.length} 个开放世界）`);
      saveOnlinePrefs({
        serverUrl: base,
        ...(token ? { token } : {}),
        ...(authedUser ? { username: authedUser } : {}),
      });
    } catch (err) {
      setWorlds([]);
      setServerStatusText(null);
      setError(
        err instanceof Error
          ? `无法连接服务器：${err.message}`
          : '无法连接联机服务器，请确认服务端已启动。',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    const base = normalizeServerUrl(serverUrl);
    if (!base) {
      setError('请先填写服务器地址。');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const endpoint =
        authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const resp = await fetch(`${base}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput,
          password: passwordInput,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        token?: string;
        username?: string;
      };
      if (!resp.ok || !data.ok || !data.token || !data.username) {
        throw new Error(data.error ?? '登录失败');
      }
      setToken(data.token);
      setAuthedUser(data.username);
      setPasswordInput('');
      saveOnlinePrefs({
        serverUrl: base,
        token: data.token,
        username: data.username,
      });
      if (worlds.length === 0) {
        await checkServerHealth(base);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '账号验证失败');
    } finally {
      setBusy(false);
    }
  }

  function handleLogout() {
    closePendingSocket();
    setPendingCreate(null);
    setToken(undefined);
    setAuthedUser(undefined);
    saveOnlinePrefs({ serverUrl: normalizeServerUrl(serverUrl) });
  }

  async function handleJoinWorld(worldId: string) {
    if (!token || !authedUser) {
      setError('请先登录或注册一个联机账号。');
      return;
    }
    const base = normalizeServerUrl(serverUrl);
    setError(null);
    setBusy(true);
    closePendingSocket();

    try {
      const bundleResp = await fetch(
        `${base}/api/worlds/${encodeURIComponent(worldId)}/bundle`,
      );
      const bundleData = (await bundleResp.json()) as {
        ok?: boolean;
        bundle?: WorldBundle;
        error?: string;
      };
      if (!bundleResp.ok || !bundleData.ok || !bundleData.bundle) {
        throw new Error(bundleData.error ?? '拉取世界包配置失败');
      }
      const bundle = bundleData.bundle;
      const ws = new WebSocket(buildWsUrl(base, token, worldId));
      pendingSocketRef.current = ws;

      await new Promise<void>((resolve, reject) => {
        let settled = false;

        ws.onerror = () => {
          if (settled) return;
          settled = true;
          reject(new Error('WebSocket 连接失败，请检查服务器或端口。'));
        };

        ws.onclose = (ev) => {
          if (settled) return;
          settled = true;
          if (ev.code === 4001) {
            handleLogout();
            reject(new Error('登录凭证已过期，请重新登录。'));
          } else {
            reject(new Error(ev.reason || '服务器断开了连接。'));
          }
        };

        ws.onmessage = (ev) => {
          if (settled) return;
          let msg: {
            type?: string;
            error?: string;
          } & Partial<RemoteWelcomePayload>;
          try {
            msg = JSON.parse(String(ev.data)) as typeof msg;
          } catch {
            return;
          }

          if (msg.type === 'welcome' && msg.playerId && msg.snapshot) {
            settled = true;
            pendingSocketRef.current = null;
            const session = new RemoteGameSession({
              bundle,
              serverUrl: base,
              token,
              username: authedUser,
              welcome: msg as RemoteWelcomePayload,
              socket: ws,
            });
            onConnected(session);
            resolve();
            return;
          }

          if (msg.type === 'needCharacter') {
            settled = true;
            setPendingCreate({
              bundle,
              serverUrl: base,
              token,
              username: authedUser,
              socket: ws,
              seed: Date.now() >>> 0,
            });
            resolve();
            return;
          }

          if (msg.type === 'commandError') {
            settled = true;
            reject(new Error(msg.error ?? '接入世界失败'));
          }
        };
      });
    } catch (err) {
      closePendingSocket();
      setError(err instanceof Error ? err.message : '接入联机世界失败');
    } finally {
      setBusy(false);
    }
  }

  function handleConfirmCloudCharacter(result: OriginCreationResult) {
    if (!pendingCreate || busy) {
      return;
    }
    const { socket, bundle, serverUrl: base, token: t, username } = pendingCreate;
    if (socket.readyState !== WebSocket.OPEN) {
      setError('连接已断开，请重新选择世界接入。');
      setPendingCreate(null);
      return;
    }

    setBusy(true);
    setError(null);

    socket.onmessage = (ev) => {
      let msg: { type?: string; error?: string } & Partial<RemoteWelcomePayload>;
      try {
        msg = JSON.parse(String(ev.data)) as typeof msg;
      } catch {
        return;
      }
      if (msg.type === 'welcome' && msg.playerId && msg.snapshot) {
        pendingSocketRef.current = null;
        setBusy(false);
        const session = new RemoteGameSession({
          bundle,
          serverUrl: base,
          token: t,
          username,
          welcome: msg as RemoteWelcomePayload,
          socket,
        });
        onConnected(session);
        return;
      }
      if (msg.type === 'commandError') {
        setBusy(false);
        setError(msg.error ?? '云端创角失败');
      }
    };

    socket.send(
      JSON.stringify({
        type: 'createCharacter',
        payload: {
          playerName: result.playerName,
          ...(result.identity !== undefined ? { identity: result.identity } : {}),
          ...(result.originId !== undefined ? { originId: result.originId } : {}),
          ...(result.appearanceId !== undefined
            ? { appearanceId: result.appearanceId }
            : {}),
          talentIds: result.talentIds,
          rolledStats: result.rolledStats,
        },
      }),
    );
  }

  return (
    <ModalSheet
      ariaLabel="联机江湖大厅"
      title={pendingCreate ? `云端创角 · ${pendingCreate.bundle.manifest.name}` : '联机江湖'}
      badge={authedUser ? `已登录 · ${authedUser}` : '多人服'}
      className="online-modal"
      onClose={() => {
        closePendingSocket();
        onClose();
      }}
    >
      {pendingCreate ? (
        <div className="online-create-wrap">
          <p className="online-create-hint">
            账号「{pendingCreate.username}」首次踏入「{pendingCreate.bundle.manifest.name}」，请凝聚侠客身世后入界：
          </p>
          {error && (
            <p className="menu-error" role="alert">
              {error}
            </p>
          )}
          <OriginCreationForm
            bundle={pendingCreate.bundle}
            initialSeed={pendingCreate.seed}
            initialName={pendingCreate.username}
            busy={busy}
            submitLabel="入界启程"
            onSubmit={handleConfirmCloudCharacter}
            onCancel={() => {
              closePendingSocket();
              setPendingCreate(null);
            }}
          />
        </div>
      ) : (
        <div className="online-lobby-body">
          <div className="online-section">
            <label className="online-field-label" htmlFor="online-server-url">
              联机服务器地址
            </label>
            <div className="online-server-row">
              <input
                id="online-server-url"
                type="text"
                className="text-input"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="http://localhost:3001"
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                onClick={() => void checkServerHealth(serverUrl)}
              >
                检测连接
              </button>
            </div>
            {serverStatusText && (
              <p className="online-status-ok">{serverStatusText}</p>
            )}
          </div>

          <div className="online-section">
            {authedUser && token ? (
              <div className="online-account-bar">
                <span>
                  当前江湖账号：<strong>{authedUser}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={handleLogout}
                >
                  切换 / 退出账号
                </button>
              </div>
            ) : (
              <form className="online-auth-form" onSubmit={handleAuthSubmit}>
                <div className="online-auth-tabs" role="tablist" aria-label="账号操作模式">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'login'}
                    className={
                      authMode === 'login' ? 'btn btn-xs btn-primary' : 'btn btn-xs'
                    }
                    onClick={() => setAuthMode('login')}
                  >
                    账号登录
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'register'}
                    className={
                      authMode === 'register' ? 'btn btn-xs btn-primary' : 'btn btn-xs'
                    }
                    onClick={() => setAuthMode('register')}
                  >
                    注册新号
                  </button>
                </div>

                <div className="online-auth-inputs">
                  <input
                    type="text"
                    className="text-input"
                    aria-label="联机账号"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="账号（2-24位中英文或数字）"
                    required
                  />
                  <input
                    type="password"
                    className="text-input"
                    aria-label="联机密码"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="密码（至少4位）"
                    required
                  />
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary"
                    disabled={busy}
                  >
                    {authMode === 'register' ? '注册并登录' : '登录'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {error && (
            <p className="menu-error" role="alert">
              {error}
            </p>
          )}

          <div className="online-section">
            <h3 className="online-section-title">开放联机世界</h3>
            {worlds.length === 0 ? (
              <p className="empty-notice">
                暂未获取到服务器世界列表，请确认后端已执行 <code>pnpm dev:server</code>。
              </p>
            ) : (
              <div className="online-world-list">
                {worlds.map((w) => (
                  <div key={w.id} className="online-world-item">
                    <div className="online-world-info">
                      <div className="online-world-head">
                        <strong>{w.name}</strong>
                        <span className="online-world-ver">v{w.version}</span>
                        <span className="online-count-badge">
                          {w.onlineCount} 人在线
                        </span>
                      </div>
                      {w.description && (
                        <p className="online-world-desc">{w.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={busy || !token}
                      onClick={() => void handleJoinWorld(w.id)}
                    >
                      接入江湖
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalSheet>
  );
}
