import { useEffect, useRef, useState } from 'react';
import type { LogEntry } from '@mud/engine-core';
import type { ChatChannel, OnlineStatusInfo } from '../game/sessionTypes';

export interface MessageLogProps {
  entries: readonly LogEntry[];
  onlineStatus?: OnlineStatusInfo;
  onSendChat?(channel: ChatChannel, text: string): { ok: boolean; error?: string };
}

const entryKeyMap = new WeakMap<LogEntry, number>();
let nextEntryId = 1;

function getEntryKey(entry: LogEntry): number {
  let key = entryKeyMap.get(entry);
  if (key === undefined) {
    key = nextEntryId++;
    entryKeyMap.set(entry, key);
  }
  return key;
}

/**
 * M6 三段式下段：独立滚动卡片包裹江湖见闻日志流（联机模式附带同房/全服发言条）。
 */
export function MessageLog({
  entries,
  onlineStatus,
  onSendChat,
}: MessageLogProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [initialHistory] = useState<WeakSet<LogEntry>>(
    () => new WeakSet(entries),
  );
  const [chatChannel, setChatChannel] = useState<ChatChannel>('room');
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries]);

  const isRemote = Boolean(onlineStatus && onlineStatus.connectionState !== 'local');

  function handleSubmitChat(e: React.FormEvent) {
    e.preventDefault();
    if (!onSendChat) return;
    const text = chatInput.trim();
    if (!text) return;
    const res = onSendChat(chatChannel, text);
    if (!res.ok) {
      setChatError(res.error ?? '发送失败');
      return;
    }
    setChatError(null);
    setChatInput('');
  }

  return (
    <div className="scene-tier-log">
      <div className="scene-tier-log-head">
        <span className="scene-tier-kicker">江湖见闻</span>
        <div className="scene-log-head-meta">
          {isRemote && onlineStatus && (
            <span
              className={
                onlineStatus.connectionState === 'connected'
                  ? 'online-presence-badge online-presence-ok'
                  : 'online-presence-badge online-presence-warn'
              }
            >
              {onlineStatus.connectionState === 'connected'
                ? `● 联机 · ${onlineStatus.onlineCount}人`
                : '○ 重连中…'}
            </span>
          )}
          <span className="scene-log-count">{entries.length} 条</span>
        </div>
      </div>
      <section
        ref={containerRef}
        className="message-log"
        aria-label="消息日志"
        aria-live="polite"
      >
        {entries.length === 0 ? (
          <p className="log-empty">风止林静，尚无动静。</p>
        ) : (
          entries.map((entry) => {
            const isNew = !initialHistory.has(entry);
            return (
              <p
                key={getEntryKey(entry)}
                className={
                  isNew
                    ? `log-entry log-${entry.style} log-entry-new`
                    : `log-entry log-${entry.style}`
                }
              >
                {entry.text}
              </p>
            );
          })
        )}
      </section>

      {isRemote && onSendChat && (
        <form className="online-chat-bar" onSubmit={handleSubmitChat}>
          <div className="online-chat-channels" role="group" aria-label="聊天频道">
            <button
              type="button"
              className={
                chatChannel === 'room' ? 'btn btn-xs btn-primary' : 'btn btn-xs'
              }
              aria-pressed={chatChannel === 'room'}
              onClick={() => setChatChannel('room')}
            >
              同房
            </button>
            <button
              type="button"
              className={
                chatChannel === 'world' ? 'btn btn-xs btn-primary' : 'btn btn-xs'
              }
              aria-pressed={chatChannel === 'world'}
              onClick={() => setChatChannel('world')}
            >
              江湖
            </button>
          </div>
          <input
            type="text"
            className="text-input online-chat-input"
            aria-label="联机发言输入"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={
              chatChannel === 'world'
                ? '江湖传音（全服可见）…'
                : '向同地侠客说话…'
            }
          />
          <button type="submit" className="btn btn-xs btn-primary">
            发送
          </button>
          {chatError && (
            <span className="online-chat-error" role="alert">
              {chatError}
            </span>
          )}
        </form>
      )}
    </div>
  );
}
