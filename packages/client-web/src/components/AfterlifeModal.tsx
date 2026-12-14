import { useState } from 'react';
import type {
  AfterlifeState,
  PlayerOriginProfile,
  WorldBundle,
} from '@mud/engine-core';
import {
  OriginCreationForm,
  type OriginCreationResult,
} from './OriginCreationForm';

export interface AfterlifeModalProps {
  bundle: WorldBundle;
  playerName: string;
  afterlife: AfterlifeState;
  profile?: PlayerOriginProfile;
  seedBase: number;
  onResolve(
    optionId: string,
    rebirth?: OriginCreationResult,
  ): void;
}

/**
 * 幽冥地府 / 往生境弹窗：角色实战陨落后必须择一往生去向（还魂重返 或 转世重修）。
 */
export function AfterlifeModal({
  bundle,
  playerName,
  afterlife,
  profile,
  seedBase,
  onResolve,
}: AfterlifeModalProps) {
  const cfg = bundle.manifest.lifecycle?.afterlife;
  const [reincarnatingOptionId, setReincarnatingOptionId] = useState<
    string | null
  >(null);

  if (!cfg) {
    return null;
  }

  const currentLife = profile?.reincarnationCount ?? 1;

  return (
    <div
      className="modal-overlay modal-overlay-underworld"
      role="dialog"
      aria-modal="true"
      aria-label={cfg.realmName}
    >
      <div className="modal-sheet afterlife-modal">
        <header className="modal-header modal-header-underworld">
          <div className="modal-title-wrap">
            <span className="modal-kind-badge modal-badge-underworld">
              往生抉择
            </span>
            <strong className="modal-title">{cfg.realmName}</strong>
          </div>
          <span className="underworld-life-badge">第 {currentLife} 世</span>
        </header>

        <div className="modal-body">
          {!reincarnatingOptionId ? (
            <>
              <div className="underworld-dossier">
                <p className="underworld-dossier-row">
                  <span>亡魂名录：</span>
                  <strong>{playerName}</strong>
                  {profile?.originName && (
                    <span className="clue-category-tag">
                      {profile.originName}
                    </span>
                  )}
                </p>
                <p className="underworld-dossier-row">
                  <span>陨落因由：</span>
                  <strong className="underworld-cause">{afterlife.cause}</strong>
                </p>
                <p className="underworld-dossier-row">
                  <span>魂散之地：</span>
                  <span>{afterlife.diedAtRoomName}</span>
                </p>
              </div>

              <p className="underworld-intro">{cfg.realmIntro}</p>
              {cfg.guideLine && (
                <p className="underworld-quote">
                  {cfg.guideName ? `「${cfg.guideName}」：` : ''}
                  {cfg.guideLine}
                </p>
              )}

              <div className="afterlife-options">
                {cfg.reviveOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={
                      opt.mode === 'revive'
                        ? 'afterlife-option-btn afterlife-option-revive'
                        : 'afterlife-option-btn afterlife-option-reincarnate'
                    }
                    onClick={() => {
                      if (opt.mode === 'reincarnate') {
                        setReincarnatingOptionId(opt.id);
                      } else {
                        onResolve(opt.id);
                      }
                    }}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.description}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <OriginCreationForm
              bundle={bundle}
              initialSeed={seedBase + currentLife * 997}
              reincarnationCount={currentLife + 1}
              initialName={playerName}
              submitLabel="确认转世，开启新世"
              onCancel={() => setReincarnatingOptionId(null)}
              onSubmit={(res) => onResolve(reincarnatingOptionId, res)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
