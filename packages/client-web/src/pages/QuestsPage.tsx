import type { QuestItemView, QuestView } from '@mud/engine-core';

export interface QuestsPageProps {
  quests: QuestView;
  title?: string;
}

function QuestCard({ quest }: { quest: QuestItemView }) {
  const isCompleted = quest.status === 'completed';

  return (
    <article className="quest-card" aria-label={quest.title}>
      <div className="quest-card-head">
        <h3 className="quest-card-title">{quest.title}</h3>
        <span
          className={
            isCompleted ? 'quest-badge quest-badge-done' : 'quest-badge'
          }
        >
          {isCompleted ? '已完成' : quest.stageTitle}
        </span>
      </div>

      <p className="entity-card-desc">{quest.description}</p>

      <div className="quest-stage-box">
        <p className="quest-stage-desc">{quest.stageDescription}</p>
        {quest.objectives.length > 0 && (
          <ul className="quest-objective-list">
            {quest.objectives.map((obj) => (
              <li
                key={obj.id}
                className={
                  obj.done
                    ? 'quest-objective quest-objective-done'
                    : 'quest-objective'
                }
              >
                <span className="quest-check" aria-hidden="true">
                  {obj.done ? '✓' : '○'}
                </span>
                <span>{obj.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export function QuestsPage({ quests, title = '任务' }: QuestsPageProps) {
  const hasAny = quests.active.length > 0 || quests.completed.length > 0;

  return (
    <section className="panel-scroll" aria-label={title}>
      {!hasAny && (
        <div className="panel-section">
          <h2 className="panel-heading">{title}卷宗</h2>
          <p className="empty-hint">
            尚未接取任何任务，不妨在镇中四处走动、与江湖中人交谈打听。
          </p>
        </div>
      )}

      {quests.active.length > 0 && (
        <div className="panel-section">
          <h2 className="panel-heading">进行中（{quests.active.length}）</h2>
          <div className="quest-card-list">
            {quests.active.map((q) => (
              <QuestCard key={q.id} quest={q} />
            ))}
          </div>
        </div>
      )}

      {quests.completed.length > 0 && (
        <div className="panel-section">
          <h2 className="panel-heading">已完成（{quests.completed.length}）</h2>
          <div className="quest-card-list">
            {quests.completed.map((q) => (
              <QuestCard key={q.id} quest={q} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
