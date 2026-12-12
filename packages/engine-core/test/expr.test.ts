import {
  EXPR_FUNCTIONS,
  ExprEvalError,
  ExprSyntaxError,
  compileExpr,
  evalExpr,
} from '../src/expr';
import {
  EXPR_FUNCTIONS as rootExprFunctions,
  compileExpr as rootCompileExpr,
  evalExpr as rootEvalExpr,
} from '../src';

const r = (m: Record<string, number>) => (p: string) => m[p];
const ev = (s: string, m: Record<string, number> = {}) =>
  evalExpr(compileExpr(s), r(m));

test('四则与优先级', () => {
  expect(ev('1 + 2 * 3')).toBe(7);
  expect(ev('(1 + 2) * 3')).toBe(9);
  expect(ev('2 ^ 3 ^ 2')).toBe(512);
  expect(ev('-2 ^ 2')).toBe(-4);
  expect(ev('2 ^ -2')).toBe(0.25);
  expect(ev('7 % 4')).toBe(3);
  expect(ev('--5')).toBe(5);
  expect(ev('-0')).toBe(0);
});

test('中文变量与路径', () => {
  const c = compileExpr('臂力 * 2 + self.根骨');
  expect(c.identifiers).toEqual(['臂力', 'self.根骨']);
  expect(evalExpr(c, r({ 臂力: 5, 'self.根骨': 3 }))).toBe(13);

  const dup = compileExpr('臂力 * 2 + self.根骨 + 臂力');
  expect(dup.identifiers).toEqual(['臂力', 'self.根骨']);
  expect(evalExpr(dup, r({ 臂力: 5, 'self.根骨': 3 }))).toBe(18);

  const c2 = compileExpr('_a1.b_2.甲3');
  expect(c2.identifiers).toEqual(['_a1.b_2.甲3']);
  expect(evalExpr(c2, r({ '_a1.b_2.甲3': 0 }))).toBe(0);
});

test('函数', () => {
  expect(EXPR_FUNCTIONS).toEqual([
    'min',
    'max',
    'floor',
    'ceil',
    'round',
    'abs',
    'sqrt',
    'pow',
    'clamp',
  ]);
  expect(ev('min(4, 1, 9)')).toBe(1);
  expect(ev('max(1, 5, 3)')).toBe(5);
  expect(ev('clamp(15, 0, 10)')).toBe(10);
  expect(ev('clamp(-5, 0, 10)')).toBe(0);
  expect(ev('floor(2.7)')).toBe(2);
  expect(ev('ceil(2.1)')).toBe(3);
  expect(ev('round(2.5)')).toBe(3);
  expect(ev('abs(-7)')).toBe(7);
  expect(ev('sqrt(9)')).toBe(3);
  expect(ev('pow(2, 5)')).toBe(32);
});

test('逻辑、比较与三元', () => {
  expect(ev('3 > 2 && 1 == 1')).toBe(1);
  expect(ev('3 >= 3 && 2 <= 2 && 1 < 2 && 2 != 3')).toBe(1);
  expect(ev('!0')).toBe(1);
  expect(ev('!5')).toBe(0);
  expect(ev('!!5')).toBe(1);
  expect(ev('1 ? 10 : 20')).toBe(10);
  expect(ev('0 ? 10 : 20')).toBe(20);
  expect(ev('0 ? 1 : 0 ? 2 : 3')).toBe(3);
  expect(ev('0 || 0')).toBe(0);
  expect(ev('0 || 5')).toBe(1);
  expect(ev('3 && 2')).toBe(1);
  // 短路求值不触发未执行分支中的未知变量错误
  expect(ev('1 || missingVar')).toBe(1);
  expect(ev('0 && missingVar')).toBe(0);
  expect(ev('1 ? 42 : missingVar')).toBe(42);
});

test('除以零得 0', () => {
  expect(ev('7 / 0')).toBe(0);
  expect(ev('7 % 0')).toBe(0);
});

test('语法错误带位置', () => {
  expect(() => compileExpr('')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('1 +')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('1 2')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('(1 + 2')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('a.')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('a..b')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('a.1')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('a = 1')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('1 & 2')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('1 | 2')).toThrow(ExprSyntaxError);

  expect.assertions(13);
  try {
    compileExpr('1 $ 2');
  } catch (e) {
    expect(e).toBeInstanceOf(ExprSyntaxError);
    expect((e as ExprSyntaxError).pos).toBe(2);
  }
  expect(() => compileExpr('foo(1)')).toThrow(/未知函数 foo/);
});

test('未知函数与参数数量校验在编译期报错', () => {
  expect(() => compileExpr('self.foo(1)')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('self.foo(1)')).toThrow(/未知函数 self\.foo/);
  expect(() => compileExpr('toString()')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('toString()')).toThrow(/未知函数 toString/);
  expect(() => compileExpr('constructor(1)')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('constructor(1)')).toThrow(/未知函数 constructor/);
  expect(() => compileExpr('valueOf()')).toThrow(/未知函数 valueOf/);
  expect(() => compileExpr('__proto__()')).toThrow(/未知函数 __proto__/);
  expect(() =>
    evalExpr(
      { src: 'toString()', ast: { type: 'call', name: 'toString', args: [] }, identifiers: [] },
      () => undefined,
    ),
  ).toThrow(ExprEvalError);
  expect(() => compileExpr('min()')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('floor(1, 2)')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('pow(2)')).toThrow(ExprSyntaxError);
  expect(() => compileExpr('clamp(1, 2)')).toThrow(ExprSyntaxError);
});

test('未知变量', () => {
  expect(() => ev('foo + 1')).toThrow(ExprEvalError);
  expect(() => ev('foo + 1')).toThrow(/未知变量 foo/);
  expect(() => ev('self.missing')).toThrow(/未知变量 self\.missing/);
});

test('包根入口同步导出', () => {
  expect(rootExprFunctions).toEqual(EXPR_FUNCTIONS);
  expect(rootEvalExpr(rootCompileExpr('1 + 2'), () => undefined)).toBe(3);
});
