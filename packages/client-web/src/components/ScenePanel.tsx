import type { RoomView } from '@mud/engine-core';

export interface ScenePanelProps {
  room: RoomView;
  onMove(dir: string): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  terms?: Record<string, string>;
}

export function ScenePanel({
  room,
  onMove,
  onExamine,
  onTake,
  terms,
}: ScenePanelProps) {
  const characterLabel = terms?.character ?? '人物';

  return (
    <section className="scene-panel" aria-label="当前场景">
      <div className="scene-title-block">
        <h2 className="scene-title">{room.name}</h2>
        <div className="scene-divider" aria-hidden="true" />
      </div>

      <p className="scene-desc">{room.description}</p>

      <div className="scene-interactions">
        {room.exits.length > 0 && (
          <div className="scene-row">
            <span className="scene-row-label">出口：</span>
            <div className="scene-btn-group">
              {room.exits.map((exit) => (
                <button
                  key={`${exit.dir}-${exit.to}`}
                  type="button"
                  className="btn btn-inline"
                  onClick={() => onMove(exit.dir)}
                >
                  {exit.toName ? `${exit.dir}·${exit.toName}` : exit.dir}
                </button>
              ))}
            </div>
          </div>
        )}

        {room.npcs.length > 0 && (
          <div className="scene-row">
            <span className="scene-row-label">{characterLabel}：</span>
            <div className="scene-btn-group">
              {room.npcs.map((npc) => (
                <button
                  key={npc.id}
                  type="button"
                  className="btn btn-inline"
                  onClick={() => onExamine(npc.id)}
                >
                  {npc.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {room.items.length > 0 && (
          <div className="scene-row">
            <span className="scene-row-label">物品：</span>
            <div className="scene-btn-group">
              {room.items.map((item) => (
                <button
                  key={item.item}
                  type="button"
                  className="btn btn-inline"
                  onClick={() => onTake(item.item)}
                >
                  {item.count > 1 ? `${item.name}×${item.count}` : item.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
