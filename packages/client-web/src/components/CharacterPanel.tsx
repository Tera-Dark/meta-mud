import type { PlayerView } from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { ItemTitle } from './ItemTitle';

export interface CharacterPanelProps {
  player: PlayerView;
  title?: string;
  onUnequip(slot: string): void;
}

function formatStatValue(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return String(Number(value.toFixed(2)));
}

export function CharacterPanel({
  player,
  title = '人物',
  onUnequip,
}: CharacterPanelProps) {
  return (
    <section className="panel-scroll" aria-label={title}>
      <div className="panel-section">
        <h2 className="panel-heading">属性</h2>
        <dl className="stat-list">
          {player.stats.map((stat) => (
            <div key={stat.id} className="stat-row">
              <dt className="stat-name">{stat.name}</dt>
              <dd className="stat-val">
                {stat.kind === 'resource'
                  ? `${Math.floor(Math.max(0, stat.value))} / ${Math.floor(Math.max(0, stat.max ?? 0))}`
                  : formatStatValue(stat.value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="panel-section">
        <h2 className="panel-heading">装备</h2>
        {player.equipment.length === 0 ? (
          <p className="empty-notice">此世界暂无装备栏位</p>
        ) : (
          <ul className="equipment-list">
            {player.equipment.map((eq) => {
              const modTags = eq.item
                ? formatModifierTags(eq.item.modifiers)
                : [];
              return (
                <li key={eq.slot} className="equipment-row">
                  <div className="equipment-main">
                    <div className="equipment-head">
                      <div className="equipment-info">
                        <span className="equipment-slot-name">{eq.slotName}</span>
                        {eq.item ? (
                          <ItemTitle
                            name={eq.item.name}
                            rarity={eq.item.rarity}
                            rarityName={eq.item.rarityName}
                            rarityColor={eq.item.rarityColor}
                            className="equipment-item-name"
                          />
                        ) : (
                          <span className="equipment-item-empty">空</span>
                        )}
                      </div>
                      {eq.item && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onUnequip(eq.slot)}
                        >
                          卸下
                        </button>
                      )}
                    </div>
                    {eq.item && (
                      <>
                        <p className="entity-card-desc">{eq.item.description}</p>
                        {modTags.length > 0 && (
                          <div className="modifier-tag-row">
                            {modTags.map((tag) => (
                              <span key={tag} className="modifier-tag">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
