import { useEffect, useRef, useState } from 'react';
import type {
  CombatChargeState,
  CombatExchangeStep,
  CombatView,
  PvpReplayFrame,
} from '@mud/engine-core';
import { StickFighterSvg, type StickPose } from './StickFighterSvg';

export interface CombatArenaPvpMeta {
  waitingForOpponent: boolean;
  replay?: PvpReplayFrame[];
  outcomeText?: string;
}

export interface CombatArenaProps {
  combat: CombatView;
  hasAfterlife?: boolean;
  autoFightDefault?: boolean;
  pvpMeta?: CombatArenaPvpMeta;
  onAttack(): void;
  onUseMove(moveId: string): void;
  onDefend(): void;
  onUseItem(itemId: string): void;
  onFlee(): void;
  onClose(): void;
}

const AUTO_FIRST_DELAY_MS = 320;
const AUTO_BEAT_INTERVAL_MS = 1050;

function isAttackPose(step: CombatExchangeStep | undefined): boolean {
  if (!step) return false;
  return (
    !step.charging &&
    step.anim !== 'heal' &&
    step.anim !== 'guard' &&
    step.anim !== 'dodge' &&
    step.anim !== 'charge'
  );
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
): { text: string; kind: 'damage' | 'crit' | 'dodge' | 'heal' | 'interrupt' } | null {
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
        kind: 'interrupt',
      };
    }
    if (incoming.hit && incoming.damage > 0) {
      return {
        text: incoming.crit ? `会心 -${incoming.damage}` : `-${incoming.damage}`,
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
  const safeCur = Math.max(0, current);
  const ratio =
    safeCur <= 0 ? 0 : Math.min(100, Math.max(0, (safeCur / safeMax) * 100));

  return (
    <div className="combat-stat-row">
      <span className="combat-stat-label">{label}</span>
      <div
        className="combat-stat-track"
        aria-label={`${label} ${Math.floor(safeCur)}/${Math.floor(max)}`}
      >
        <div
          className={`combat-stat-fill combat-stat-fill-${variant}`}
          style={{ width: `${ratio}%`, opacity: safeCur <= 0 ? 0 : 1 }}
        />
      </div>
      <span className="combat-stat-val">
        {Math.floor(safeCur)}/{Math.floor(max)}
      </span>
    </div>
  );
}

export function CombatArena({
  combat,
  hasAfterlife = false,
  autoFightDefault,
  pvpMeta,
  onAttack,
  onUseMove,
  onDefend,
  onUseItem,
  onFlee,
  onClose,
}: CombatArenaProps) {
  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  const [autoFight, setAutoFight] = useState(
    () => (pvpMeta ? false : (autoFightDefault ?? !isJsdom)),
  );
  const [beatVersion, setBeatVersion] = useState(0);
  const [replayOpen, setReplayOpen] = useState(false);
  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const onAttackRef = useRef(onAttack);
  useEffect(() => {
    onAttackRef.current = onAttack;
  }, [onAttack]);

  useEffect(() => {
    const el = logBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [combat.log.length]);

  const isOngoing = combat.outcome === 'ongoing';
  const waitingForPvp = Boolean(pvpMeta?.waitingForOpponent);

  useEffect(() => {
    if (!autoFight || !isOngoing || pvpMeta) return;
    let intervalId: number | undefined;
    const firstTimer = window.setTimeout(() => {
      onAttackRef.current();
      intervalId = window.setInterval(() => {
        onAttackRef.current();
      }, AUTO_BEAT_INTERVAL_MS);
    }, AUTO_FIRST_DELAY_MS);
    return () => {
      window.clearTimeout(firstTimer);
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };
  }, [autoFight, isOngoing, beatVersion]);

  function handleManualAttack() {
    setBeatVersion((v) => v + 1);
    onAttack();
  }

  function handleInterceptMove(moveId: string) {
    setBeatVersion((v) => v + 1);
    onUseMove(moveId);
  }

  function handleInterceptDefend() {
    setBeatVersion((v) => v + 1);
    onDefend();
  }

  function handleInterceptItem(itemId: string) {
    setBeatVersion((v) => v + 1);
    onUseItem(itemId);
  }

  const playerPose = resolveFighterPose('player', combat);
  const enemyPose = resolveFighterPose('enemy', combat);
  const playerCallout = formatCallout('player', combat.lastExchange);
  const enemyCallout = formatCallout('enemy', combat.lastExchange);

  const playerStep = combat.lastExchange.find((s) => s.side === 'player');
  const enemyStep = combat.lastExchange.find((s) => s.side === 'enemy');
  const playerAttacked = isAttackPose(playerStep);
  const enemyAttacked = isAttackPose(enemyStep);
  const playerHitEnemy = Boolean(playerStep?.hit && playerStep.damage > 0);
  const enemyHitPlayer = Boolean(enemyStep?.hit && enemyStep.damage > 0);
  const hasInterrupt = combat.lastExchange.some((s) => s.interrupted);
  const hasCrit = combat.lastExchange.some((s) => s.crit);
  const hasClash = playerHitEnemy || enemyHitPlayer || hasInterrupt;

  const modeBadge = combat.mode === 'spar' ? '切磋点到即止' : '生死实战';
  const latestBanner =
    combat.lastExchange.length > 0
      ? combat.lastExchange
          .map((step) => `${step.actorName}·${step.moveName}`)
          .join('  ×  ')
      : autoFight
        ? `${combat.player.name} 与 ${combat.enemy.name} 正在自动交手，可随时插招施放绝学或破招！`
        : `${combat.player.name} 与 ${combat.enemy.name} 摆开架势，一触即发！`;

  const outcomeTitle = !isOngoing && pvpMeta?.outcomeText
    ? pvpMeta.outcomeText
    : combat.outcome === 'victory'
      ? combat.mode === 'real'
        ? `激战告捷！你击败了${combat.enemy.name}`
        : `比试胜出！${combat.enemy.name}抱拳认输`
      : combat.outcome === 'defeat'
        ? `不敌落败，只得暂且调息重振`
        : combat.outcome === 'fled'
          ? `抽身退步，脱离战团`
          : null;

  const stageClasses = [
    'combat-stage',
    hasInterrupt
      ? 'combat-stage-shake-interrupt'
      : hasCrit
        ? 'combat-stage-shake'
        : '',
  ]
    .filter(Boolean)
    .join(' ');

  const leftSlotClasses = [
    'combat-stage-slot',
    'combat-stage-left',
    isOngoing && combat.turn === 0 ? 'slot-idle-breathe' : '',
    playerAttacked ? 'slot-attack-right' : '',
    enemyHitPlayer ? 'slot-recoil-left' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const rightSlotClasses = [
    'combat-stage-slot',
    'combat-stage-right',
    isOngoing && combat.turn === 0 ? 'slot-idle-breathe' : '',
    enemyAttacked
      ? playerAttacked
        ? 'slot-attack-left-delayed'
        : 'slot-attack-left'
      : '',
    playerHitEnemy ? 'slot-recoil-right' : '',
  ]
    .filter(Boolean)
    .join(' ');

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
              pvpMeta ? (
                <span className="combat-turn-badge">
                  {waitingForPvp ? '等待对手' : '请你出招'}
                </span>
              ) : (
                <button
                  type="button"
                  className={autoFight ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
                  onClick={() => setAutoFight((v) => !v)}
                >
                  {autoFight ? '暂停自动' : '自动交手'}
                </button>
              )
            ) : (
              <span className="combat-turn-badge">战局已定</span>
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
              label={combat.player.hpLabel}
              current={combat.player.hp}
              max={combat.player.maxHp}
              variant="hp"
            />
            {combat.player.maxEnergy > 0 && (
              <StatBar
                label={combat.player.energyLabel ?? '内力'}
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
              label={combat.enemy.hpLabel}
              current={combat.enemy.hp}
              max={combat.enemy.maxHp}
              variant="hp"
            />
            {combat.enemy.maxEnergy > 0 && (
              <StatBar
                label={combat.enemy.energyLabel ?? '内力'}
                current={combat.enemy.energy}
                max={combat.enemy.maxEnergy}
                variant="energy"
              />
            )}
            {combat.enemyCharge && <ChargeMeter charge={combat.enemyCharge} />}
          </div>
        </div>

        {/* 破招打断紧急提示 */}
        {isOngoing && combat.enemyCharge && (
          <div className="combat-break-alert" role="status">
            破招时机！{combat.enemy.name}正蓄力「{combat.enemyCharge.moveName}
            」，快施展绝招震碎破招！
          </div>
        )}

        {/* 水墨圆体小人比武舞台 */}
        <div
          key={`arena-fx-${combat.turn}`}
          className={stageClasses}
          aria-label="水墨小人交手画面"
        >
          <div className="combat-stage-horizon" aria-hidden="true" />
          <div className="combat-stage-duel">
            <div className={leftSlotClasses}>
              {playerCallout && (
                <span className={`combat-callout combat-callout-${playerCallout.kind}`}>
                  {playerCallout.text}
                </span>
              )}
              <StickFighterSvg
                weaponType={combat.player.weaponType}
                pose={playerPose}
                facing="right"
                accentColor="var(--accent, #a8322d)"
                label={`${combat.player.name} 武器 ${combat.player.weaponName ?? '空手'}`}
                interrupted={Boolean(playerStep?.interrupted)}
                isCrit={Boolean(playerStep?.crit)}
              />
            </div>

            <div className="combat-stage-center" aria-hidden="true">
              {hasClash && combat.turn > 0 ? (
                <div
                  className={
                    hasInterrupt
                      ? 'combat-clash-fx combat-clash-interrupt'
                      : 'combat-clash-fx'
                  }
                >
                  <svg viewBox="0 0 64 64" className="combat-clash-svg">
                    <path
                      d="M 10 54 L 54 10"
                      stroke={hasInterrupt ? '#d97706' : '#a8322d'}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 12 12 L 52 52"
                      stroke="#1f1a17"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={hasInterrupt ? 20 : 14}
                      fill="none"
                      stroke={hasInterrupt ? '#d97706' : '#9c7a3c'}
                      strokeWidth="2"
                      strokeDasharray="6 4"
                    />
                  </svg>
                  <span className="combat-clash-word">
                    {hasInterrupt ? '破！' : hasCrit ? '暴！' : '击'}
                  </span>
                </div>
              ) : (
                <div className="combat-stage-center-mark">招</div>
              )}
            </div>

            <div className={rightSlotClasses}>
              {enemyCallout && (
                <span className={`combat-callout combat-callout-${enemyCallout.kind}`}>
                  {enemyCallout.text}
                </span>
              )}
              <StickFighterSvg
                weaponType={combat.enemy.weaponType}
                pose={enemyPose}
                facing="left"
                accentColor="var(--ink-light, #6b6157)"
                label={`${combat.enemy.name} 武器 ${combat.enemy.weaponName ?? '空手'}`}
                interrupted={Boolean(enemyStep?.interrupted)}
                isCrit={Boolean(enemyStep?.crit)}
              />
            </div>
          </div>

          <div className="combat-move-banner">{latestBanner}</div>

          {autoFight && isOngoing && (
            <div
              key={`beat-${combat.turn}-${beatVersion}`}
              className="combat-beat-wrap"
              aria-label="自动交手节拍"
            >
              <div
                className="combat-beat-fill"
                style={{ animationDuration: `${AUTO_BEAT_INTERVAL_MS}ms` }}
              />
            </div>
          )}
        </div>

        {/* 战况记叙 */}
        <div ref={logBoxRef} className="combat-log-box" aria-label="交手战报">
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
              {waitingForPvp && (
                <div className="pvp-waiting-hint" role="status">
                  已递招静候对手出招，待双方定招后同步结算…
                </div>
              )}
              <div className="combat-primary-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={waitingForPvp}
                  onClick={handleManualAttack}
                >
                  {combat.playerCharge ? '释放蓄力招式' : '出招过手'}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={waitingForPvp}
                  onClick={handleInterceptDefend}
                >
                  {combat.playerCharge ? '散势守御' : '调息防御'}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={waitingForPvp}
                  onClick={onFlee}
                >
                  抽身撤退
                </button>
              </div>

              {combat.activeMoves.length > 0 && (
                <div className="combat-moves-row">
                  <span className="combat-sub-label">绝招（可随时插招）：</span>
                  {combat.activeMoves.map((move) => {
                    const disabled =
                      waitingForPvp ||
                      Boolean(combat.playerCharge) ||
                      !move.unlocked ||
                      move.cooldownLeft > 0 ||
                      !move.affordable;
                    const isBreakReady =
                      !disabled &&
                      Boolean(combat.enemyCharge) &&
                      (move.interruptBonus ?? 1) >= 1.2;
                    return (
                      <button
                        key={move.id}
                        type="button"
                        className={`btn btn-sm combat-move-btn${
                          isBreakReady ? ' combat-move-btn-break-ready' : ''
                        }`}
                        disabled={disabled}
                        title={
                          combat.playerCharge
                            ? '蓄力中，请点击上方释放蓄力招式或散势守御'
                            : !move.unlocked
                              ? `需修习至 ${move.minLevel} 重`
                              : move.cooldownLeft > 0
                                ? `尚需调息 ${move.cooldownLeft} 回合`
                                : !move.affordable
                                  ? `需要${combat.player.energyLabel ?? '内力'} ${move.cost}`
                                  : `消耗 ${move.cost}${move.interruptBonus && move.interruptBonus > 1 ? ` · 破招效率×${move.interruptBonus}` : ''}`
                        }
                        onClick={() => handleInterceptMove(move.id)}
                      >
                        <span>{move.name}</span>
                        <span className="combat-move-meta">
                          {!move.unlocked
                            ? `${move.minLevel}重解锁`
                            : move.cooldownLeft > 0
                              ? `冷却 ${move.cooldownLeft}`
                              : move.chargeTurns
                                ? `蓄${move.chargeTurns}回·耗${move.cost}`
                                : move.interruptBonus && move.interruptBonus > 1
                                  ? `破招×${move.interruptBonus}·耗${move.cost}`
                                  : move.cost > 0
                                    ? `${combat.player.energyLabel ?? '内力'} ${move.cost}`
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
                      disabled={waitingForPvp}
                      onClick={() => handleInterceptItem(item.item)}
                    >
                      服 {item.name} ×{item.count}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="combat-outcome-wrap">
              <div className="combat-outcome-bar">
                <strong className="combat-outcome-text">{outcomeTitle}</strong>
                <div className="combat-outcome-actions">
                  {pvpMeta?.replay && pvpMeta.replay.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setReplayOpen((open) => !open)}
                    >
                      {replayOpen ? '收起回放' : `战报回放 (${pvpMeta.replay.length}回)`}
                    </button>
                  )}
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
              </div>
              {replayOpen && pvpMeta?.replay && (
                <div className="pvp-replay-panel" aria-label="对决战报回放">
                  {pvpMeta.replay.map((frame) => (
                    <div key={frame.turn} className="pvp-replay-frame">
                      <div className="pvp-replay-turn">
                        第 {frame.turn} 回合 · 剩余 {Object.values(frame.hpAfter).join(' / ')}
                      </div>
                      <div className="pvp-replay-steps">
                        {frame.steps.map((step, sIdx) => (
                          <div key={sIdx} className="pvp-replay-line">
                            {step.actorName}·{step.moveName}
                            {step.damage > 0 ? `（伤 ${step.damage}）` : ''}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
