import { useEffect, useMemo, useState } from 'react';
import { compileWorld } from '@mud/content-schema';
import type { WorldBundle } from '@mud/engine-core';
import type { GameSession } from './game/GameSession';
import {
  type StoredWorldProject,
  listCustomProjects,
} from './persistence/worldProjectStore';
import { GameScreen } from './screens/GameScreen';
import { SlotSelect } from './screens/SlotSelect';
import {
  type CustomWorldEntry,
  WorldSelect,
} from './screens/WorldSelect';
import { WorldStudioScreen } from './studio/WorldStudioScreen';
import { applyTheme } from './theme/applyTheme';
import { loadBuiltinWorlds, type BuiltinWorld } from './worlds/builtinWorlds';

type AppScreen =
  | { kind: 'world-select' }
  | { kind: 'studio'; initialProjectId?: string }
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
  const [customProjects, setCustomProjects] = useState<StoredWorldProject[]>(
    [],
  );
  const [screen, setScreen] = useState<AppScreen>({ kind: 'world-select' });

  useEffect(() => {
    let active = true;
    void listCustomProjects()
      .then((list) => {
        if (active) {
          setCustomProjects(list);
        }
      })
      .catch(() => {
        // 忽略本地测试环境无 IndexedDB 的初始读取异常
      });
    return () => {
      active = false;
    };
  }, []);

  const customWorlds = useMemo<CustomWorldEntry[]>(() => {
    const entries: CustomWorldEntry[] = [];
    for (const proj of customProjects) {
      const compiled = compileWorld(proj.files);
      if (compiled.ok) {
        entries.push({
          projectId: proj.projectId,
          bundle: compiled.bundle,
        });
      }
    }
    return entries;
  }, [customProjects]);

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
    <div
      className={
        screen.kind === 'studio' ? 'paper-shell studio-shell' : 'paper-shell'
      }
    >
      {screen.kind === 'world-select' && (
        <WorldSelect
          worlds={builtinWorlds}
          customWorlds={customWorlds}
          onPick={handlePickWorld}
          onOpenStudio={(projectId) => {
            applyTheme(undefined);
            setScreen({
              kind: 'studio',
              ...(projectId ? { initialProjectId: projectId } : {}),
            });
          }}
        />
      )}

      {screen.kind === 'studio' && (
        <WorldStudioScreen
          projects={customProjects}
          {...(screen.initialProjectId
            ? { initialProjectId: screen.initialProjectId }
            : {})}
          onProjectsChange={setCustomProjects}
          onPlayBundle={handlePickWorld}
          onBack={handleBackToWorlds}
        />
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
