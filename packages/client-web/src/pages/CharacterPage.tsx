import type { PlayerView } from '@mud/engine-core';
import { CharacterPanel } from '../components/CharacterPanel';

export interface CharacterPageProps {
  player: PlayerView;
  title?: string;
  onUnequip(slot: string): void;
  onBreakthrough?(): void;
  onOpenAppearance?(): void;
}

export function CharacterPage({
  player,
  title = '人物',
  onUnequip,
  onBreakthrough,
  onOpenAppearance,
}: CharacterPageProps) {
  return (
    <CharacterPanel
      player={player}
      title={title}
      onUnequip={onUnequip}
      onBreakthrough={onBreakthrough}
      onOpenAppearance={onOpenAppearance}
    />
  );
}
