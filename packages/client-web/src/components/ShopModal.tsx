import { useState } from 'react';
import type { PlayerInventoryView, RoomNpcView } from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { ItemTitle } from './ItemTitle';

export interface ShopModalProps {
  npc: RoomNpcView;
  inventory: readonly PlayerInventoryView[];
  money: number;
  currencyLabel?: string;
  onBuy(npcId: string, itemId: string): string | null;
  onSell(npcId: string, itemId: string): string | null;
  onClose(): void;
}

type ShopTab = 'buy' | 'sell';

export function ShopModal({
  npc,
  inventory,
  money,
  currencyLabel = '银两',
  onBuy,
  onSell,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>('buy');
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const sellRate = npc.sellRate ?? 0.5;
  const sellableItems = inventory.filter((item) => item.value > 0);

  function handleBuy(itemId: string, itemName: string) {
    const err = onBuy(npc.id, itemId);
    if (err) {
      setFeedback({ ok: false, message: err });
      return;
    }
    setFeedback({ ok: true, message: `已购入「${itemName}」。` });
  }

  function handleSell(itemId: string, itemName: string, unitPrice: number) {
    const err = onSell(npc.id, itemId);
    if (err) {
      setFeedback({ ok: false, message: err });
      return;
    }
    setFeedback({
      ok: true,
      message: `已售出「${itemName}」，获得 ${unitPrice} ${currencyLabel}。`,
    });
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`${npc.name}商铺`}
    >
      <div className="modal-sheet shop-modal">
        <div className="modal-header">
          <div className="entity-card-title">
            <strong className="modal-title">{npc.name}商铺</strong>
            <span className="shop-balance">
              {currencyLabel} {Math.floor(money)}
            </span>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="drawer-subtabs" role="tablist" aria-label="交易模式">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'buy'}
            className={tab === 'buy' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
            onClick={() => {
              setTab('buy');
              setFeedback(null);
            }}
          >
            购入（{npc.shopItems.length}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sell'}
            className={tab === 'sell' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
            onClick={() => {
              setTab('sell');
              setFeedback(null);
            }}
          >
            出售（{sellableItems.length}）
          </button>
        </div>

        <div className="modal-body">
          {tab === 'buy' && (
            <ul className="shop-list">
              {npc.shopItems.map((entry) => {
                const modTags = formatModifierTags(entry.modifiers);
                const cannotAfford = money < entry.price;
                const disabled = Boolean(entry.locked) || cannotAfford;
                return (
                  <li key={entry.item} className="shop-item-row">
                    <div className="shop-item-head">
                      <div className="entity-card-title">
                        <ItemTitle
                          name={entry.name}
                          rarity={entry.rarity}
                          rarityName={entry.rarityName}
                          rarityColor={entry.rarityColor}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={disabled}
                        aria-label={`购买 ${entry.name}`}
                        onClick={() => handleBuy(entry.item, entry.name)}
                      >
                        {entry.price} {currencyLabel}购买
                      </button>
                    </div>
                    <p className="entity-card-desc">{entry.description}</p>
                    {modTags.length > 0 && (
                      <div className="modifier-tag-row">
                        {modTags.map((tag) => (
                          <span key={tag} className="modifier-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {entry.locked && entry.blockedText && (
                      <p className="command-error">{entry.blockedText}</p>
                    )}
                    {!entry.locked && cannotAfford && (
                      <p className="entity-card-hint">
                        {currencyLabel}不足（需 {entry.price}）
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'sell' && (
            <>
              {sellableItems.length === 0 ? (
                <p className="empty-hint">
                  行囊中暂无可出售的物品（关键信物或无标价物不可变卖）。
                </p>
              ) : (
                <ul className="shop-list">
                  {sellableItems.map((item) => {
                    const unitPrice = Math.max(
                      1,
                      Math.floor(item.value * sellRate),
                    );
                    return (
                      <li key={item.item} className="shop-item-row">
                        <div className="shop-item-head">
                          <div className="entity-card-title">
                            <ItemTitle
                              name={item.name}
                              rarity={item.rarity}
                              rarityName={item.rarityName}
                              rarityColor={item.rarityColor}
                            />
                            <span className="entity-card-count">
                              ×{item.count}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm"
                            aria-label={`出售 ${item.name}`}
                            onClick={() =>
                              handleSell(item.item, item.name, unitPrice)
                            }
                          >
                            +{unitPrice} {currencyLabel}出售
                          </button>
                        </div>
                        <p className="entity-card-desc">{item.description}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {feedback && (
            <p
              className={feedback.ok ? 'system-notice' : 'command-error'}
              role="status"
            >
              {feedback.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
