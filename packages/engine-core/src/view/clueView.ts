import type { Id, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { renderTemplate } from '../systems/template';

export interface ClueItemView {
  id: Id;
  title: string;
  content: string;
  category?: string;
  discoveredAt: number;
}

export interface ClueView {
  clues: ClueItemView[];
}

/**
 * 构建指定玩家的线索本只读视图（按发现时间倒序，无副作用）。
 */
export function getClueView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): ClueView {
  const player = requirePlayer(src.state, playerId);
  const templateCtx = { bundle: src.bundle, state: src.state, playerId };
  const clueDefs = src.bundle.clues ?? {};

  const clues: ClueItemView[] = [];
  for (const [clueId, rec] of Object.entries(player.clues)) {
    const def = Object.hasOwn(clueDefs, clueId)
      ? clueDefs[clueId]
      : undefined;
    if (!def) {
      continue;
    }
    const view: ClueItemView = {
      id: def.id,
      title: def.title,
      content: renderTemplate(def.content, templateCtx),
      discoveredAt: rec.discoveredAt,
    };
    if (def.category !== undefined) {
      view.category = def.category;
    }
    clues.push(view);
  }

  clues.sort((a, b) => b.discoveredAt - a.discoveredAt);
  return { clues };
}
