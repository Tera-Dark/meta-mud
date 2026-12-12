import { z } from 'zod';

z.config(z.locales.zhCN());

/**
 * 世界包解析或校验产生的一条诊断信息。
 */
export interface WorldError {
  file: string;
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

/**
 * 可被转换为 `WorldError` 的校验问题最小结构（兼容 Zod Issue）。
 */
export interface ZodIssueLike {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

/**
 * 将路径段数组拼接为点号与下标形式（如 `rooms[0].exits[1].to`）。
 */
export function formatPath(
  segments: readonly PropertyKey[],
  basePath = '',
): string {
  let out = basePath;
  for (const seg of segments) {
    if (typeof seg === 'number') {
      out += `[${seg}]`;
    } else {
      const key = String(seg);
      out = out ? `${out}.${key}` : key;
    }
  }
  return out;
}

/**
 * 将 Zod 错误对象或 issue 列表转换为带文件名的 `WorldError[]`。
 */
export function zodIssuesToErrors(
  file: string,
  errorOrIssues:
    | { readonly issues: readonly ZodIssueLike[] }
    | readonly ZodIssueLike[],
  basePath = '',
): WorldError[] {
  const issues = Array.isArray(errorOrIssues)
    ? errorOrIssues
    : (errorOrIssues as { readonly issues: readonly ZodIssueLike[] }).issues;
  return issues.map((issue) => ({
    file,
    path: formatPath(issue.path, basePath),
    message: issue.message,
    severity: 'error',
  }));
}

/**
 * 将多条世界校验错误格式化为逐行可读文本：`{file} › {path}：{message}`。
 */
export function formatErrors(errs: readonly WorldError[]): string {
  return errs
    .map((err) =>
      err.path
        ? `${err.file} › ${err.path}：${err.message}`
        : `${err.file}：${err.message}`,
    )
    .join('\n');
}
