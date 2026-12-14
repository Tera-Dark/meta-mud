import { parse, stringify } from 'yaml';

function stripUndefinedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .map((entry) => stripUndefinedDeep(entry))
      .filter((entry) => entry !== undefined);
  }
  if (value !== null && typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val === undefined) {
        continue;
      }
      const cleaned = stripUndefinedDeep(val);
      if (cleaned !== undefined) {
        next[key] = cleaned;
      }
    }
    return next;
  }
  return value;
}

/**
 * 浏览器端安全解析 YAML 文本。
 */
export function parseYamlText<T = unknown>(text: string): T {
  return parse(text) as T;
}

/**
 * 将结构化世界对象序列化为可读 YAML 字符串（自动剔除 undefined 字段）。
 */
export function stringifyYamlData(data: unknown): string {
  const cleaned = stripUndefinedDeep(data);
  return stringify(cleaned, { lineWidth: 100 });
}
