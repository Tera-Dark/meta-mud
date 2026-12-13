import type { AreaMapView, LogEntry, RoomView } from '@mud/engine-core';
import { MessageLog } from '../components/MessageLog';
import { ScenePanel } from '../components/ScenePanel';

export interface ScenePageProps {
  room: RoomView;
  map: AreaMapView;
  log: readonly LogEntry[];
  terms?: Record<string, string>;
  onMove(dir: string): void;
  onLook(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onOpenFullMap(): void;
}

export function ScenePage({
  room,
  map,
  log,
  terms,
  onMove,
  onLook,
  onExamine,
  onTake,
  onOpenFullMap,
}: ScenePageProps) {
  return (
    <div className="scene-view">
      <ScenePanel
        room={room}
        map={map}
        terms={terms}
        onMove={onMove}
        onLook={onLook}
        onExamine={onExamine}
        onTake={onTake}
        onOpenFullMap={onOpenFullMap}
      />
      <MessageLog entries={log} />
    </div>
  );
}
