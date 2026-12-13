import type { WorldError } from '@mud/content-schema';

export interface WorldErrorsProps {
  errors: readonly WorldError[];
}

function formatWorldError(err: WorldError): string {
  return err.path
    ? `${err.file} › ${err.path}：${err.message}`
    : `${err.file}：${err.message}`;
}

export function WorldErrors({ errors }: WorldErrorsProps) {
  return (
    <ul className="world-error-list">
      {errors.map((err, index) => (
        <li key={`${err.file}-${err.path}-${index}`} className="world-error-item">
          {formatWorldError(err)}
        </li>
      ))}
    </ul>
  );
}
