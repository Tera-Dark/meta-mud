import { useState } from 'react';

export interface CommandBarProps {
  debug?: boolean;
  onExecute(input: string): string | null;
}

export function CommandBar({ debug = false, onExecute }: CommandBarProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    const err = onExecute(trimmed);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setText('');
  }

  return (
    <div className="command-bar-wrap">
      <form className="command-bar" onSubmit={handleSubmit}>
        <input
          type="text"
          className="command-input"
          aria-label="文字命令行"
          placeholder={
            debug
              ? '输入命令（看/搜寻/东/谈 店小二/对 古井 用 麻绳井绳 或 goto/give/setflag）'
              : '输入经典指令（如：看、搜寻、北、谈 店小二、对 古井 用 麻绳井绳）'
          }
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
        />
        <button type="submit" className="btn btn-sm btn-primary">
          执行
        </button>
      </form>
      {error && (
        <p className="command-error" role="status">
          {error}
        </p>
      )}
    </div>
  );
}
