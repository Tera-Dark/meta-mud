import type { SkillView } from '@mud/engine-core';
import { ItemTitle } from '../components/ItemTitle';

export interface SkillsPageProps {
  skills: SkillView;
  title?: string;
  onEquip(skillId: string): void;
  onUnequip(slotId: string): void;
  onPractice(skillId: string): void;
  onComprehend?(skillId: string): void;
}

const WEAPON_LABEL_MAP: Record<string, string> = {
  unarmed: '拳脚空手',
  sword: '剑法兵器',
  blade: '单刀兵器',
  staff: '棍锤长兵',
  spear: '长枪兵器',
};

function formatWeaponRequirement(weaponTypes: readonly string[]): string {
  if (weaponTypes.length === 0) return '不限兵刃';
  return weaponTypes.map((w) => WEAPON_LABEL_MAP[w] ?? w).join(' / ');
}

export function SkillsPage({
  skills,
  title = '武学',
  onEquip,
  onUnequip,
  onPractice,
  onComprehend,
}: SkillsPageProps) {
  return (
    <section className="panel-card skills-page" aria-label={title}>
      <div className="panel-head-row">
        <h2 className="panel-title">{title}</h2>
        <span className="panel-subtitle">无每日次数限制 · 演练与参悟双轨精进</span>
      </div>

      {/* 当前兵刃、实战主武学与潜能横幅 */}
      <div className="skills-banner">
        <div className="skills-banner-item">
          <span className="skills-banner-label">当前兵器</span>
          <strong>
            {skills.currentWeaponName ?? '空手'}（
            {WEAPON_LABEL_MAP[skills.currentWeaponType] ?? skills.currentWeaponType}）
          </strong>
        </div>
        <div className="skills-banner-item">
          <span className="skills-banner-label">临敌施展</span>
          <strong>{skills.activeCombatSkillName ?? '基础拳脚'}</strong>
        </div>
        {skills.comprehendResource && (
          <div className="skills-banner-item">
            <span className="skills-banner-label">
              可用{skills.comprehendResource.statName}
            </span>
            <strong className="skills-banner-potential">
              {skills.comprehendResource.value}
            </strong>
          </div>
        )}
      </div>

      {/* 已激发武学槽位 */}
      <div className="skills-section">
        <h3 className="skills-section-title">已装配武学槽（激发）</h3>
        {skills.slots.length === 0 ? (
          <p className="empty-hint">当前世界尚未开启武学槽位配置。</p>
        ) : (
          <div className="skill-slots-grid">
            {skills.slots.map((slot) => (
              <div key={slot.slot} className="skill-slot-card">
                <div className="skill-slot-head">
                  <span className="skill-slot-name">{slot.slotName}</span>
                  {slot.skill ? (
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() => onUnequip(slot.slot)}
                    >
                      卸下
                    </button>
                  ) : null}
                </div>
                {slot.skill ? (
                  <div className="skill-slot-body">
                    <strong className="skill-equipped-name">{slot.skill.name}</strong>
                    <div className="skill-slot-pills">
                      {slot.skill.tierName && (
                        <span
                          className="skill-tier-badge"
                          style={
                            slot.skill.tierColor
                              ? {
                                  color: slot.skill.tierColor,
                                  borderColor: slot.skill.tierColor,
                                }
                              : undefined
                          }
                        >
                          {slot.skill.tierName}
                        </span>
                      )}
                      <span className="skill-level-pill">第 {slot.skill.level} 重</span>
                    </div>
                  </div>
                ) : (
                  <span className="empty-hint">暂未激发</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 已习武学总览 */}
      <div className="skills-section">
        <h3 className="skills-section-title">已习武学（{skills.learned.length}）</h3>
        {skills.learned.length === 0 ? (
          <p className="empty-hint">尚未习得任何武学，可在镇上说书先生处购得拳谱刀谱研习。</p>
        ) : (
          <ul className="skill-learned-list">
            {skills.learned.map((skill) => {
              const effectiveMax = skill.effectiveMaxLevel ?? skill.maxLevel;
              const atCap = skill.level >= effectiveMax;
              const atAbsoluteMax = skill.level >= skill.maxLevel;
              const xpRatio =
                atCap
                  ? 100
                  : skill.nextXp > 0
                    ? Math.min(100, Math.max(0, (skill.xp / skill.nextXp) * 100))
                    : 100;

              return (
                <li
                  key={skill.id}
                  className={
                    skill.equipped
                      ? 'skill-card skill-card-equipped'
                      : 'skill-card'
                  }
                >
                  <div className="skill-card-head">
                    <div className="skill-card-title-row">
                      <ItemTitle
                        name={skill.name}
                        rarity={skill.rarity}
                        rarityName={skill.rarityName}
                        rarityColor={skill.rarityColor}
                      />
                      {skill.tierName && (
                        <span
                          className="skill-tier-badge"
                          style={
                            skill.tierColor
                              ? {
                                  color: skill.tierColor,
                                  borderColor: skill.tierColor,
                                }
                              : undefined
                          }
                        >
                          {skill.tierName}
                        </span>
                      )}
                      <span className="skill-slot-tag">{skill.slotName}</span>
                      <span className="skill-level-pill">
                        Lv.{skill.level}/{effectiveMax}
                        {effectiveMax < skill.maxLevel ? `（满${skill.maxLevel}）` : ''}
                      </span>
                      {skill.equipped && (
                        <span
                          className={
                            skill.matchesCurrentWeapon
                              ? 'skill-active-badge'
                              : 'skill-active-badge skill-active-standby'
                          }
                        >
                          {skill.matchesCurrentWeapon
                            ? '已装配 · 趁手'
                            : '已装配 · 需对应兵刃'}
                        </span>
                      )}
                    </div>

                    <div className="skill-card-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={atCap}
                        onClick={() => onPractice(skill.id)}
                      >
                        {atAbsoluteMax ? '已臻圆满' : atCap ? '境界已满' : '演练修习'}
                      </button>
                      {skill.comprehend && onComprehend && (
                        <button
                          type="button"
                          className="btn btn-sm btn-gold"
                          disabled={atCap || !skill.comprehend.affordable}
                          title={
                            atCap
                              ? '当前境界已修至上限'
                              : !skill.comprehend.affordable
                                ? `${skill.comprehend.statName}不足（需 ${skill.comprehend.cost}）`
                                : `消耗 ${skill.comprehend.cost} 点${skill.comprehend.statName}，熟练度 +${skill.comprehend.xpGain}`
                          }
                          onClick={() => onComprehend(skill.id)}
                        >
                          {skill.comprehend.label}（-{skill.comprehend.cost}
                          {skill.comprehend.statName}）
                        </button>
                      )}
                      {!skill.equipped ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => onEquip(skill.id)}
                        >
                          激发装配
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onUnequip(skill.slot)}
                        >
                          卸下
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="skill-card-desc">{skill.description}</p>

                  <div className="skill-tier-progress">
                    <span className="skill-tier-bonus">
                      当前造诣：{skill.tierName}
                      {skill.tierPowerBonus > 0
                        ? ` · 招式威力 +${Math.round(skill.tierPowerBonus * 100)}%`
                        : ''}
                    </span>
                    {skill.nextTierName && skill.nextTierLevel && (
                      <span className="skill-tier-next">
                        第 {skill.nextTierLevel} 重晋升「{skill.nextTierName}」
                      </span>
                    )}
                  </div>

                  {skill.cappedByRealm && atCap && (
                    <div className="skill-cap-notice">
                      已达当前境界修习上限（{effectiveMax} 重），请前往人物页突破至「
                      {skill.nextRealmName ?? '更高境界'}」后再行精进。
                    </div>
                  )}

                  <div className="skill-meta-row">
                    <span className="skill-req-tag">
                      适手兵器：{formatWeaponRequirement(skill.weaponTypes)}
                    </span>
                    <div className="skill-xp-wrap">
                      <div className="skill-xp-bar" aria-label={`${skill.name} 修为进度`}>
                        <div className="skill-xp-fill" style={{ width: `${xpRatio}%` }} />
                      </div>
                      <span className="skill-xp-text">
                        {atCap ? '已达上限' : `修为 ${skill.xp}/${skill.nextXp}`}
                      </span>
                    </div>
                  </div>

                  {skill.activeModifiers.length > 0 && (
                    <div className="modifier-tag-row">
                      {skill.activeModifiers.map((mod) => (
                        <span key={mod.statName} className="modifier-tag">
                          已生效 {mod.statName}
                          {mod.add ? ` +${mod.add}` : ''}
                          {mod.mul ? ` +${Math.round(mod.mul * 100)}%` : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  {skill.moves.length > 0 && (
                    <div className="skill-moves-list">
                      {skill.moves.map((move) => (
                        <span
                          key={move.id}
                          className={
                            move.unlocked
                              ? move.type === 'active'
                                ? 'skill-move-chip skill-move-active'
                                : 'skill-move-chip'
                              : 'skill-move-chip skill-move-locked'
                          }
                          title={
                            move.type === 'active'
                              ? `主动绝招 · 冷却 ${move.cooldown} 回合`
                              : '常规招式'
                          }
                        >
                          {move.name}
                          {move.type === 'active' && move.cost > 0 ? `（内力${move.cost}）` : ''}
                          {!move.unlocked ? ` · 需${move.minLevel}重` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
