import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { type CompileResult, compileWorld } from '@mud/content-schema';
import type { WorldBundle } from '@mud/engine-core';

const projectCompileCache = new WeakMap<
  StoredWorldProject['files'],
  CompileResult
>();

function compileProjectCached(
  files: StoredWorldProject['files'],
): CompileResult {
  const hit = projectCompileCache.get(files);
  if (hit) return hit;
  const result = compileWorld(files);
  projectCompileCache.set(files, result);
  return result;
}
import { OnlineConnectModal } from './components/OnlineConnectModal';
import type { GameSessionLike } from './game/sessionTypes';
import {
  type StoredWorldProject,
  listCustomProjects,
} from './persistence/worldProjectStore';
import { SlotSelect } from './screens/SlotSelect';
import {
  type CustomWorldEntry,
  WorldSelect,
} from './screens/WorldSelect';
import {
  type LayoutPreference,
  loadLayoutPreference,
  saveLayoutPreference,
  useIsDesktop,
} from './game/useViewportMode';
import { applyTheme } from './theme/applyTheme';
import { loadBuiltinWorlds, type BuiltinWorld } from './worlds/builtinWorlds';

const GameScreen = lazy(() =>
  import('./screens/GameScreen').then((m) => ({ default: m.GameScreen })),
);
const WorldStudioScreen = lazy(() =>
  import('./studio/WorldStudioScreen').then((m) => ({
    default: m.WorldStudioScreen,
  })),
);

type AppScreen =
  | { kind: 'world-select' }
  | { kind: 'studio'; initialProjectId?: string }
  | { kind: 'slot-select'; bundle: WorldBundle }
  | { kind: 'game'; bundle: WorldBundle; session: GameSessionLike };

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
  const [layoutPref, setLayoutPref] = useState<LayoutPreference>(
    loadLayoutPreference,
  );
  const isDesktop = useIsDesktop(layoutPref);
  const [screen, setScreen] = useState<AppScreen>({ kind: 'world-select' });
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);

  function toggleLayoutPref() {
    const next: LayoutPreference = isDesktop ? 'mobile' : 'desktop';
    saveLayoutPreference(next);
    setLayoutPref(next);
  }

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
    if (screen.kind !== 'world-select') {
      return [];
    }
    const entries: CustomWorldEntry[] = [];
    for (const proj of customProjects) {
      const compiled = compileProjectCached(proj.files);
      if (compiled.ok) {
        entries.push({
          projectId: proj.projectId,
          bundle: compiled.bundle,
        });
      }
    }
    return entries;
  }, [customProjects, screen.kind]);

  function handlePickWorld(bundle: WorldBundle) {
    applyTheme(bundle.manifest.theme);
    setScreen({ kind: 'slot-select', bundle });
  }

  function handleStartGame(session: GameSessionLike) {
    setOnlineModalOpen(false);
    applyTheme(session.bundle.manifest.theme);
    setScreen({ kind: 'game', bundle: session.bundle, session });
  }

  function handleReplaceSession(nextSession: GameSessionLike) {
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

  const shellClass =
    screen.kind === 'studio'
      ? 'paper-shell studio-shell'
      : layoutPref === 'mobile'
        ? 'paper-shell force-mobile-shell'
        : layoutPref === 'desktop'
          ? 'paper-shell force-desktop-shell'
          : 'paper-shell';

  return (
    <div className={shellClass}>
      {screen.kind === 'world-select' && (
        <WorldSelect
          worlds={builtinWorlds}
          customWorlds={customWorlds}
          onPick={handlePickWorld}
          layoutPref={layoutPref}
          onToggleLayoutPref={toggleLayoutPref}
          onOpenOnline={() => setOnlineModalOpen(true)}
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
        <Suspense
          fallback={
            <div className="screen-loading" role="status">
              正在载入界域…
            </div>
          }
        >
          <WorldStudioScreen
            projects={customProjects}
            {...(screen.initialProjectId
              ? { initialProjectId: screen.initialProjectId }
              : {})}
            onProjectsChange={setCustomProjects}
            onPlayBundle={handlePickWorld}
            onBack={handleBackToWorlds}
          />
        </Suspense>
      )}

      {screen.kind === 'slot-select' && (
        <SlotSelect
          bundle={screen.bundle}
          onStart={handleStartGame}
          onBack={handleBackToWorlds}
          layoutPref={layoutPref}
          onToggleLayoutPref={toggleLayoutPref}
        />
      )}

      {screen.kind === 'game' && (
        <Suspense
          fallback={
            <div className="screen-loading" role="status">
              正在载入界域…
            </div>
          }
        >
          <GameScreen
            session={screen.session}
            onReplaceSession={handleReplaceSession}
            onBackToTitle={handleBackToWorlds}
            layoutPref={layoutPref}
            onToggleLayoutPref={toggleLayoutPref}
          />
        </Suspense>
      )}

      {onlineModalOpen && (
        <OnlineConnectModal
          onConnected={handleStartGame}
          onClose={() => setOnlineModalOpen(false)}
        />
      )}
    </div>
  );
}
