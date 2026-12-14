import type { ActiveDialogueView } from '@mud/engine-core';

export interface DialogueBoxProps {
  dialogue: ActiveDialogueView;
  onChoose(choiceId: string): void;
  onClose(): void;
}

export function DialogueBox({
  dialogue,
  onChoose,
  onClose,
}: DialogueBoxProps) {
  return (
    <section className="dialogue-box" aria-label="人物对话">
      <div className="dialogue-head">
        <strong className="dialogue-speaker">
          {dialogue.speaker ?? '江湖人物'}
        </strong>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onClose}
        >
          结束交谈
        </button>
      </div>

      <p className="dialogue-text">{dialogue.text}</p>

      <div className="dialogue-choices">
        {dialogue.choices.length > 0 ? (
          dialogue.choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={
                choice.locked
                  ? 'btn dialogue-choice-btn dialogue-choice-locked'
                  : 'btn dialogue-choice-btn'
              }
              onClick={() => onChoose(choice.id)}
            >
              <span>{choice.text}</span>
              {choice.locked && <span className="choice-lock-tag">未满足</span>}
            </button>
          ))
        ) : (
          <button
            type="button"
            className="btn btn-primary dialogue-choice-btn"
            onClick={onClose}
          >
            告辞离去
          </button>
        )}
      </div>
    </section>
  );
}
