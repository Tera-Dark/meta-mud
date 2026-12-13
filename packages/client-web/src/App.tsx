import { useMemo, useState } from 'react';
import type { WorldBundle } from '@mud/engine-core';
import type { GameSession } from './game/GameSession';
import { GameScreen } from './screens/GameScreen';
import { SlotSelect } from './screens/SlotSelect';
import { WorldSelect } from './screens/WorldSelect';
import { applyTheme } from './theme/applyTheme';
import { loadBuiltinWorlds, type BuiltinWorld } from './worlds/builtinWorlds';

type AppScreen =
  | { kind: 'world-select' }
  | { kind: 'slot-select'; bundle: WorldBundle }
  | { kind: 'game'; bundle: WorldBundle; session: GameSession };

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

  function handleStartGame(session: GameSession) {
    applyTheme(session.bundle.manifest.theme);
    setScreen({ kind: 'game', bundle: session.bundle, session });
  }

  function handleReplaceSession(nextSession: GameSession) {
    setScreen((prev) => {
      if (prev.kind === 'game' && prev.session !== nextSession) {
        prev.session.stop();
      }
      return { kind: 'game', bundle: nextSession.bundle, session: nextSession };
    });
  }

  function handleBackToWorlds() {
    if (screen.kind === 'game') {
      screen.session.stop();
    }
    applyTheme(undefined);
    setScreen({ kind: 'world-select' });
  }

  return (
    <div className="paper-shell">
      {screen.kind === 'world-select' && (
        <WorldSelect worlds={builtinWorlds} onPick={handlePickWorld} />
      )}

      {screen.kind === 'slot-select' && (
        <SlotSelect
          bundle={screen.bundle}
          onStart={handleStartGame}
          onBack={handleBackToWorlds}
        />
      )}

      {screen.kind === 'game' && (
        <GameScreen
          session={screen.session}
          onReplaceSession={handleReplaceSession}
          onBackToTitle={handleBackToWorlds}
        />
      )}
    </div>
  );
}
