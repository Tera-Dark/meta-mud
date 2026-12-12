import {
  ExprSyntaxError,
  compileExpr,
  type StatDef,
} from '@mud/engine-core';
import { formatPath, type WorldError } from '../errors';
import type { ExprCheck } from '../schema/rules';

export interface FileExprCheck extends ExprCheck {
  file: string;
}

function resolveFormulaStatIdent(ident: string): {
  statId: string;
  displayName: string;
  validShape: boolean;
} {
  if (ident.startsWith('self.')) {
    const rest = ident.slice(5);
    const validShape = rest.length > 0 && !rest.includes('.');
    return {
      statId: rest,
      displayName: validShape ? rest : ident,
      validShape,
    };
  }
  return {
    statId: ident,
    displayName: ident,
    validShape: !ident.includes('.'),
  };
}

function isValidConditionExprIdent(
  ident: string,
  statIds: ReadonlySet<string>,
): boolean {
  if (ident === 'time.hour' || ident === 'time.day') {
    return true;
  }
  if (ident.startsWith('flag.')) {
    return ident.length > 5;
  }
  if (ident.startsWith('player.')) {
    const statId = ident.slice(7);
    return statId.length > 0 && !statId.includes('.') && statIds.has(statId);
  }
  if (!ident.includes('.')) {
    return statIds.has(ident);
  }
  return false;
}

function detectFormulaCycles(
  file: string,
  deps: ReadonlyMap<string, readonly string[]>,
  formulaPaths: ReadonlyMap<string, string>,
): WorldError[] {
  const errors: WorldError[] = [];
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];

  const dfs = (node: string): void => {
    state.set(node, 1);
    stack.push(node);

    for (const next of deps.get(node) ?? []) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        const startIdx = stack.indexOf(next);
        const cycle = [...stack.slice(startIdx), next];
        errors.push({
          file,
          path: formulaPaths.get(next) ?? formulaPaths.get(node) ?? 'stats',
          message: `属性公式循环引用：${cycle.join(' → ')}`,
          severity: 'error',
        });
      } else if (nextState === 0) {
        dfs(next);
      }
    }

    stack.pop();
    state.set(node, 2);
  };

  for (const node of deps.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      dfs(node);
    }
  }

  return errors;
}

/**
 * 校验属性定义中的 `formula` / `max` 必填性、语法、变量合法性与循环依赖。
 */
export function checkStatFormulas(
  file: string,
  stats: readonly StatDef[],
  statIds: ReadonlySet<string>,
): WorldError[] {
  const errors: WorldError[] = [];
  const deps = new Map<string, string[]>();
  const formulaPaths = new Map<string, string>();
  const processedStatIds = new Set<string>();

  stats.forEach((stat, idx) => {
    const isDuplicate = processedStatIds.has(stat.id);
    if (!isDuplicate) {
      processedStatIds.add(stat.id);
    }

    let fieldName: 'formula' | 'max' | undefined;
    let src: string | undefined;

    if (stat.kind === 'derived') {
      fieldName = 'formula';
      src = stat.formula;
      if (src === undefined) {
        errors.push({
          file,
          path: formatPath([idx, 'formula'], 'stats'),
          message: 'derived属性必须填写 formula',
          severity: 'error',
        });
        return;
      }
    } else if (stat.kind === 'resource') {
      fieldName = 'max';
      src = stat.max;
      if (src === undefined) {
        errors.push({
          file,
          path: formatPath([idx, 'max'], 'stats'),
          message: 'resource属性必须填写 max',
          severity: 'error',
        });
        return;
      }
    } else {
      return;
    }

    const fieldPath = formatPath([idx, fieldName], 'stats');
    let identifiers: string[];
    try {
      identifiers = compileExpr(src).identifiers;
    } catch (err) {
      const reason =
        err instanceof ExprSyntaxError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      errors.push({
        file,
        path: fieldPath,
        message: `公式语法错误：${reason}`,
        severity: 'error',
      });
      return;
    }

    const edgeList: string[] = [];
    const seenEdges = new Set<string>();
    for (const ident of identifiers) {
      const { statId, displayName, validShape } =
        resolveFormulaStatIdent(ident);
      if (!validShape || !statIds.has(statId)) {
        errors.push({
          file,
          path: fieldPath,
          message: `属性公式里的「${displayName}」不是已定义的属性`,
          severity: 'error',
        });
      } else if (!seenEdges.has(statId)) {
        seenEdges.add(statId);
        edgeList.push(statId);
      }
    }

    if (!isDuplicate) {
      formulaPaths.set(stat.id, fieldPath);
      deps.set(stat.id, edgeList);
    }
  });

  errors.push(...detectFormulaCycles(file, deps, formulaPaths));
  return errors;
}

/**
 * 校验条件规则中收集到的 `expr` 表达式语法与变量作用域合法性。
 */
export function checkRuleExprs(
  exprs: readonly FileExprCheck[],
  statIds?: ReadonlySet<string>,
): WorldError[] {
  const errors: WorldError[] = [];

  for (const entry of exprs) {
    let identifiers: string[];
    try {
      identifiers = compileExpr(entry.src).identifiers;
    } catch (err) {
      const reason =
        err instanceof ExprSyntaxError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      errors.push({
        file: entry.file,
        path: entry.path,
        message: `公式语法错误：${reason}`,
        severity: 'error',
      });
      continue;
    }

    if (!statIds) {
      continue;
    }

    for (const ident of identifiers) {
      if (!isValidConditionExprIdent(ident, statIds)) {
        errors.push({
          file: entry.file,
          path: entry.path,
          message: `表达式里的「${ident}」无法识别`,
          severity: 'error',
        });
      }
    }
  }

  return errors;
}
