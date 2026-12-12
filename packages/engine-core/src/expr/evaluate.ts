import type { BinaryOp, CompiledExpr, ExprNode } from './parser';

/**
 * 表达式求值期错误（例如引用了未提供值的变量路径）。
 */
export class ExprEvalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExprEvalError';
  }
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function isTruthy(value: number): boolean {
  return Boolean(value);
}

const EAGER_BINARY_OPS: Record<
  Exclude<BinaryOp, '&&' | '||'>,
  (left: number, right: number) => number
> = {
  '+': (l, r) => normalizeZero(l + r),
  '-': (l, r) => normalizeZero(l - r),
  '*': (l, r) => normalizeZero(l * r),
  '/': (l, r) => (r === 0 ? 0 : normalizeZero(l / r)),
  '%': (l, r) => (r === 0 ? 0 : normalizeZero(l % r)),
  '^': (l, r) => normalizeZero(Math.pow(l, r)),
  '==': (l, r) => (l === r ? 1 : 0),
  '!=': (l, r) => (l !== r ? 1 : 0),
  '<': (l, r) => (l < r ? 1 : 0),
  '<=': (l, r) => (l <= r ? 1 : 0),
  '>': (l, r) => (l > r ? 1 : 0),
  '>=': (l, r) => (l >= r ? 1 : 0),
};

const FUNCTION_IMPLS = new Map<string, (args: number[]) => number>([
  ['min', (args) => Math.min(...args)],
  ['max', (args) => Math.max(...args)],
  ['floor', (args) => Math.floor(args[0] ?? 0)],
  ['ceil', (args) => Math.ceil(args[0] ?? 0)],
  ['round', (args) => Math.round(args[0] ?? 0)],
  ['abs', (args) => Math.abs(args[0] ?? 0)],
  ['sqrt', (args) => Math.sqrt(args[0] ?? 0)],
  ['pow', (args) => Math.pow(args[0] ?? 0, args[1] ?? 0)],
  ['clamp', (args) => Math.min(Math.max(args[0] ?? 0, args[1] ?? 0), args[2] ?? 0)],
]);

function evalNode(
  node: ExprNode,
  resolve: (path: string) => number | undefined,
): number {
  switch (node.type) {
    case 'number':
      return node.value;

    case 'identifier': {
      const value = resolve(node.path);
      if (value === undefined) {
        throw new ExprEvalError(`未知变量 ${node.path}`);
      }
      return value;
    }

    case 'unary': {
      const arg = evalNode(node.arg, resolve);
      if (node.op === '!') {
        return isTruthy(arg) ? 0 : 1;
      }
      return normalizeZero(-arg);
    }

    case 'ternary': {
      const cond = evalNode(node.test, resolve);
      return isTruthy(cond)
        ? evalNode(node.consequent, resolve)
        : evalNode(node.alternate, resolve);
    }

    case 'binary': {
      if (node.op === '&&') {
        return isTruthy(evalNode(node.left, resolve)) &&
          isTruthy(evalNode(node.right, resolve))
          ? 1
          : 0;
      }
      if (node.op === '||') {
        return isTruthy(evalNode(node.left, resolve)) ||
          isTruthy(evalNode(node.right, resolve))
          ? 1
          : 0;
      }
      const left = evalNode(node.left, resolve);
      const right = evalNode(node.right, resolve);
      return EAGER_BINARY_OPS[node.op](left, right);
    }

    case 'call': {
      const impl = FUNCTION_IMPLS.get(node.name);
      if (!impl) {
        throw new ExprEvalError(`未知函数 ${node.name}`);
      }
      const args = node.args.map((arg) => evalNode(arg, resolve));
      return normalizeZero(impl(args));
    }
  }
}

/**
 * 在给定的变量解析器上求值已编译表达式。
 */
export function evalExpr(
  expr: CompiledExpr,
  resolve: (path: string) => number | undefined,
): number {
  return evalNode(expr.ast, resolve);
}
