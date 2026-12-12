import { YAMLParseError, parse } from 'yaml';
import type { WorldError } from './errors';

function stripBom(text: string): string {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

function extractYamlReason(message: string): string {
  const firstLine = message.split('\n')[0] ?? message;
  const cleaned = firstLine.replace(/\s+at line \d+, column \d+:?$/, '').trim();
  return cleaned || firstLine;
}

/**
 * 解析单个 YAML 世界文件文本，先去除 UTF-8 BOM 并兼容 CRLF 换行。
 */
export function parseYamlFile(
  file: string,
  text: string,
): { data?: unknown; errors: WorldError[] } {
  const clean = stripBom(text);
  try {
    const data: unknown = parse(clean);
    return { data, errors: [] };
  } catch (err) {
    if (err instanceof YAMLParseError) {
      const line = err.linePos?.[0]?.line ?? 1;
      const reason = extractYamlReason(err.message);
      return {
        errors: [
          {
            file,
            path: '',
            message: `YAML 语法错误（第 ${line} 行）：${reason}`,
            severity: 'error',
          },
        ],
      };
    }
    const reason = err instanceof Error ? err.message : String(err);
    return {
      errors: [
        {
          file,
          path: '',
          message: `YAML 语法错误（第 1 行）：${reason}`,
          severity: 'error',
        },
      ],
    };
  }
}
