import { useMemo, useState } from 'react';
import type { WorldBundle } from '@mud/engine-core';
import { WorldSelect } from './screens/WorldSelect';
import { applyTheme } from './theme/applyTheme';
import { loadBuiltinWorlds, type BuiltinWorld } from './worlds/builtinWorlds';

type AppScreen =
  | { kind: 'world-select' }
  | { kind: 'slot-select'; bundle: WorldBundle }
  | { kind: 'game'; bundle: WorldBundle };

export interface AppProps {
  worlds?: BuiltinWorld[];
}

export function App({ worlds }: AppProps) {
  const builtinWorlds = useMemo(
    () => worlds ?? loadBuiltinWorlds(),
    [worlds],
  );
  const [screen, setScreen] = useState<AppScreen>({ kind: 'world-select' });

  function handlePickWorld(bundle: WorldBundle) {
    applyTheme(bundle.manifest.theme);
    setScreen({ kind: 'slot-select', bundle });
  }

  function handleBackToWorlds() {
    applyTheme(undefined);
    setScreen({ kind: 'world-select' });
  }

  return (
    <div className="paper-shell">
      {screen.kind === 'world-select' && (
        <WorldSelect worlds={builtinWorlds} onPick={handlePickWorld} />
      )}

      {screen.kind === 'slot-select' && (
        <main className="screen" aria-label="存档选择">
          <header className="screen-header">
            <h1 className="screen-title">{screen.bundle.manifest.name}</h1>
            <p className="screen-subtitle">存档选择（待接入）</p>
          </header>
          <div className="placeholder-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setScreen({ kind: 'game', bundle: screen.bundle })}
            >
              进入游戏
            </button>
            <button
              type="button"
              className="btn"
              onClick={handleBackToWorlds}
            >
              返回
            </button>
          </div>
        </main>
      )}

      {screen.kind === 'game' && (
        <main className="screen" aria-label="游戏界面">
          <header className="screen-header">
            <h1 className="screen-title">{screen.bundle.manifest.name}</h1>
            <p className="screen-subtitle">游戏界面（待接入）</p>
          </header>
          <div className="placeholder-actions">
            <button
              type="button"
              className="btn"
              onClick={() =>
                setScreen({ kind: 'slot-select', bundle: screen.bundle })
              }
            >
              返回
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
