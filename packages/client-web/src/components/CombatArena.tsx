import { useEffect, useRef, useState } from 'react';
import type {
  CombatChargeState,
  CombatExchangeStep,
  CombatView,
} from '@mud/engine-core';
import { StickFighterSvg, type StickPose } from './StickFighterSvg';

export interface CombatArenaProps {
  combat: CombatView;
  hasAfterlife?: boolean;
  onAttack(): void;
  onUseMove(moveId: string): void;
  onDefend(): void;
  onUseItem(itemId: string): void;
  onFlee(): void;
  onClose(): void;
}

function resolveFighterPose(
  side: 'player' | 'enemy',
  combat: CombatView,
): StickPose {
  if (side === 'player' && combat.outcome === 'defeat') return 'defeated';
  if (side === 'enemy' && combat.outcome === 'victory') return 'defeated';

  const latest = combat.lastExchange;
  const selfStep = latest.find((step) => step.side === side);
  const otherStep = latest.find((step) => step.side !== side);

  if (side === 'player' && combat.playerCharge) {
    return 'charge';
  }
  if (side === 'enemy' && combat.enemyCharge) {
    return 'charge';
  }

  if (selfStep) {
    if (selfStep.dodged) return 'dodge';
    if (selfStep.charging) return 'charge';
    if (selfStep.anim === 'heal') return 'heal';
    if (selfStep.anim === 'guard') return 'defend';
    return selfStep.anim;
  }

  if (otherStep && otherStep.hit && otherStep.damage > 0) {
    return 'hit';
  }

  if (side === 'player' && combat.playerDefending) {
    return 'defend';
  }

  return 'idle';
}

function formatCallout(
  side: 'player' | 'enemy',
  steps: CombatExchangeStep[],
): { text: string; kind: 'damage' | 'crit' | 'dodge' | 'heal' } | null {
  const incoming = steps.find((step) => step.side !== side);
  const outgoing = steps.find((step) => step.side === side);

  if (outgoing && outgoing.healed > 0) {
    return { text: `回气 +${outgoing.healed}`, kind: 'heal' };
  }
  if (incoming) {
    if (incoming.dodged) {
      return { text: '闪避', kind: 'dodge' };
    }
    if (incoming.interrupted) {
      return {
        text: `破招打断！${incoming.damage > 0 ? `-${incoming.damage}` : ''}`,
        kind: 'crit',
      };
    }
    if (incoming.hit && incoming.damage > 0) {
      return {
        text: incoming.crit ? `暴击 -${incoming.damage}` : `-${incoming.damage}`,
        kind: incoming.crit ? 'crit' : 'damage',
      };
    }
  }
  if (outgoing?.charging) {
    return { text: '蓄势聚气…', kind: 'heal' };
  }
  return null;
}

function ChargeMeter({ charge }: { charge: CombatChargeState }) {
  const breakRatio = Math.min(
    100,
    Math.round((charge.damageTaken / Math.max(1, charge.interruptThreshold)) * 100),
  );
  return (
    <div className="combat-charge-pill" aria-label={`蓄力 ${charge.moveName}`}>
      <div className="combat-charge-head">
        <span>
          蓄力「{charge.moveName}」（余 {charge.turnsLeft} 回合）
        </span>
        <span>
          破招 {charge.damageTaken}/{charge.interruptThreshold}
        </span>
      </div>
      <div className="combat-charge-track">
        <div
          className="combat-charge-fill"
          style={{ width: `${breakRatio}%` }}
        />
      </div>
    </div>
  );
}

function StatBar({
  label,
  current,
  max,
  variant,
}: {
  label: string;
  current: number;
  max: number;
  variant: 'hp' | 'energy';
}) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(100, Math.max(0, (Math.max(0, current) / safeMax) * 100));

  return (
    <div className="combat-stat-row">
      <span className="combat-stat-label">{label}</span>
      <div className="combat-stat-track" aria-label={`${label} ${Math.floor(current)}/${Math.floor(max)}`}>
        <div
          className={`combat-stat-fill combat-stat-fill-${variant}`}
          style={{ width: `${ratio}%` }}
        />
      </div>
      <span className="combat-stat-val">
        {Math.floor(Math.max(0, current))}/{Math.floor(max)}
      </span>
    </div>
  );
}

export function CombatArena({
  combat,
  hasAfterlife = false,
  onAttack,
  onUseMove,
  onDefend,
  onUseItem,
  onFlee,
  onClose,
}: CombatArenaProps) {
  const [autoFight, setAutoFight] = useState(false);
  const onAttackRef = useRef(onAttack);
  useEffect(() => {
    onAttackRef.current = onAttack;
  }, [onAttack]);

  const isOngoing = combat.outcome === 'ongoing';

  useEffect(() => {
    if (!autoFight || !isOngoing) return;
    const firstTimer = window.setTimeout(() => {
      onAttackRef.current();
    }, 250);
    const interval = window.setInterval(() => {
      onAttackRef.current();
    }, 900);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(interval);
    };
  }, [autoFight, isOngoing]);

  const playerPose = resolveFighterPose('player', combat);
  const enemyPose = resolveFighterPose('enemy', combat);
  const playerCallout = formatCallout('player', combat.lastExchange);
  const enemyCallout = formatCallout('enemy', combat.lastExchange);

  const modeBadge = combat.mode === 'spar' ? '切磋点到即止' : '生死实战';
  const latestBanner =
    combat.lastExchange.length > 0
      ? combat.lastExchange.map((step) => `${step.actorName}·${step.moveName}`).join('  ×  ')
      : `${combat.player.name} 与 ${combat.enemy.name} 摆开架势，一触即发！`;

  const outcomeTitle =
    combat.outcome === 'victory'
      ? `比试胜出！${combat.enemy.name}抱拳认输`
      : combat.outcome === 'defeat'
        ? `不敌落败，只得暂且调息重振`
        : combat.outcome === 'fled'
          ? `抽身退步，脱离战团`
          : null;

  return (
    <div
      className="modal-overlay combat-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="比武交手舞台"
    >
      <div className="modal-sheet combat-modal">
        <div className="modal-header combat-header">
          <div className="combat-title-group">
            <strong className="modal-title">
              {combat.player.name} VS {combat.enemy.name}
            </strong>
            <span className="combat-mode-badge">{modeBadge}</span>
            <span className="combat-turn-badge">第 {combat.turn} 回合</span>
          </div>

          <div className="combat-header-actions">
            {isOngoing ? (
              <button
                type="button"
                className={autoFight ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
                onClick={() => setAutoFight((v) => !v)}
              >
                {autoFight ? '暂停自动' : '自动交手'}
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                收剑离场
              </button>
            )}
          </div>
        </div>

        {/* 双方气血内力面板 */}
        <div className="combat-fighters-hud">
          <div className="combat-fighter-card">
            <div className="combat-fighter-head">
              <strong>{combat.player.name}</strong>
              <span className="combat-tag-pill">
                {combat.player.weaponName ?? '空手'}
              </span>
              {combat.player.skillName && (
                <span className="combat-skill-pill">{combat.player.skillName}</span>
              )}
            </div>
            <StatBar
              label="气血"
              current={combat.player.hp}
              max={combat.player.maxHp}
              variant="hp"
            />
            {combat.player.maxEnergy > 0 && (
              <StatBar
                label="内力"
                current={combat.player.energy}
                max={combat.player.maxEnergy}
                variant="energy"
              />
            )}
            {combat.playerCharge && <ChargeMeter charge={combat.playerCharge} />}
          </div>

          <div className="combat-fighter-card combat-fighter-card-enemy">
            <div className="combat-fighter-head">
              <strong>{combat.enemy.name}</strong>
              <span className="combat-tag-pill">
                {combat.enemy.weaponName ?? '空手'}
              </span>
              {combat.enemy.skillName && (
                <span className="combat-skill-pill">{combat.enemy.skillName}</span>
              )}
            </div>
            <StatBar
              label="气血"
              current={combat.enemy.hp}
              max={combat.enemy.maxHp}
              variant="hp"
            />
            {combat.enemy.maxEnergy > 0 && (
              <StatBar
                label="内力"
                current={combat.enemy.energy}
                max={combat.enemy.maxEnergy}
                variant="energy"
              />
            )}
            {combat.enemyCharge && <ChargeMeter charge={combat.enemyCharge} />}
          </div>
        </div>

        {/* 水墨黑色小人比武舞台 */}
        <div className="combat-stage" aria-label="水墨小人交手画面">
          <div className="combat-stage-horizon" aria-hidden="true" />
          <div key={`stage-${combat.turn}`} className="combat-stage-duel">
            <div className="combat-stage-slot combat-stage-left">
              {playerCallout && (
                <span className={`combat-callout combat-callout-${playerCallout.kind}`}>
                  {playerCallout.text}
                </span>
              )}
              <StickFighterSvg
                weaponType={combat.player.weaponType}
                pose={playerPose}
                facing="right"
                accentColor="#a8322d"
                label={`${combat.player.name} 武器 ${combat.player.weaponName ?? '空手'}`}
              />
            </div>

            <div className="combat-stage-center-mark" aria-hidden="true">
              招
            </div>

            <div className="combat-stage-slot combat-stage-right">
              {enemyCallout && (
                <span className={`combat-callout combat-callout-${enemyCallout.kind}`}>
                  {enemyCallout.text}
                </span>
              )}
              <StickFighterSvg
                weaponType={combat.enemy.weaponType}
                pose={enemyPose}
                facing="left"
                accentColor="#3d352e"
                label={`${combat.enemy.name} 武器 ${combat.enemy.weaponName ?? '空手'}`}
              />
            </div>
          </div>

          <div className="combat-move-banner">{latestBanner}</div>
        </div>

        {/* 战况记叙 */}
        <div className="combat-log-box" aria-label="交手战报">
          {combat.log.slice(-8).map((entry, idx) => (
            <div key={`${entry.turn}-${idx}`} className="combat-log-line">
              {entry.text}
            </div>
          ))}
        </div>

        {/* 底部操作面板 */}
        <div className="combat-controls">
          {isOngoing ? (
            <>
              <div className="combat-primary-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onAttack}
                >
                  {combat.playerCharge ? '释放蓄力招式' : '出招过手'}
                </button>
                <button type="button" className="btn" onClick={onDefend}>
                  调息防御
                </button>
                <button type="button" className="btn" onClick={onFlee}>
                  抽身撤退
                </button>
              </div>

              {combat.activeMoves.length > 0 && (
                <div className="combat-moves-row">
                  <span className="combat-sub-label">绝招：</span>
                  {combat.activeMoves.map((move) => {
                    const disabled =
                      Boolean(combat.playerCharge) ||
                      !move.unlocked ||
                      move.cooldownLeft > 0 ||
                      !move.affordable;
                    return (
                      <button
                        key={move.id}
                        type="button"
                        className="btn btn-sm combat-move-btn"
                        disabled={disabled}
                        title={
                          combat.playerCharge
                            ? '蓄力中，请点击上方释放蓄力招式'
                            : !move.unlocked
                              ? `需修习至 ${move.minLevel} 重`
                              : move.cooldownLeft > 0
                                ? `尚需调息 ${move.cooldownLeft} 回合`
                                : !move.affordable
                                  ? `需要内力 ${move.cost}`
                                  : `消耗内力 ${move.cost}`
                        }
                        onClick={() => onUseMove(move.id)}
                      >
                        <span>{move.name}</span>
                        <span className="combat-move-meta">
                          {!move.unlocked
                            ? `${move.minLevel}重解锁`
                            : move.cooldownLeft > 0
                              ? `冷却 ${move.cooldownLeft}`
                              : move.chargeTurns
                                ? `蓄${move.chargeTurns}回·耗${move.cost}`
                                : move.cost > 0
                                  ? `内力 ${move.cost}`
                                  : '可用'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {combat.usableItems.length > 0 && (
                <div className="combat-items-row">
                  <span className="combat-sub-label">伤药：</span>
                  {combat.usableItems.map((item) => (
                    <button
                      key={item.item}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onUseItem(item.item)}
                    >
                      服 {item.name} ×{item.count}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="combat-outcome-bar">
              <strong className="combat-outcome-text">{outcomeTitle}</strong>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onClose}
              >
                {combat.outcome === 'defeat' &&
                combat.mode === 'real' &&
                hasAfterlife
                  ? '前往阴司'
                  : '收剑离场'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
