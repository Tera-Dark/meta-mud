import type { WorldBundle } from '@mud/engine-core';
import { WorldErrors } from '../components/WorldErrors';
import type { BuiltinWorld } from '../worlds/builtinWorlds';

export interface WorldSelectProps {
  worlds: BuiltinWorld[];
  onPick(bundle: WorldBundle): void;
}

export function WorldSelect({ worlds, onPick }: WorldSelectProps) {
  return (
    <main className="screen" aria-label="世界选择">
      <header className="screen-header">
        <div className="screen-header-accent">
          <span className="seal-mark">元MUD</span>
          <h1 className="screen-title">择界而入</h1>
        </div>
        <p className="screen-subtitle">择一方文字天地，启一卷江湖行迹。</p>
      </header>

      {worlds.length === 0 ? (
        <p className="empty-notice">暂无可用世界包</p>
      ) : (
        <section className="world-list" aria-label="内置世界列表">
          {worlds.map((world) => {
            if (!world.result.ok) {
              return (
                <article
                  key={world.folder}
                  className="world-card world-card-error"
                >
                  <div className="world-error-head">
                    <span className="world-folder-name">{world.folder}</span>
                    <span className="world-error-badge">世界包有错误</span>
                  </div>
                  <WorldErrors errors={world.result.errors} />
                </article>
              );
            }

            const { bundle } = world.result;
            const roomCount = Object.keys(bundle.rooms).length;

            return (
              <article key={world.folder} className="world-card">
                <button
                  type="button"
                  className="btn btn-primary world-enter-btn"
                  onClick={() => onPick(bundle)}
                >
                  <span>{bundle.manifest.name}</span>
                  <span className="world-enter-badge" aria-hidden="true">
                    入界
                  </span>
                </button>
                {bundle.manifest.description && (
                  <p className="world-card-desc">{bundle.manifest.description}</p>
                )}
                <div className="world-card-meta">
                  <span>版本 {bundle.manifest.version}</span>
                  <span>{roomCount} 处场景</span>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
