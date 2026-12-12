import { ExprSyntaxError, tokenize, type Token, type TokenType } from './lexer';

export const EXPR_FUNCTIONS: readonly string[] = [
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'abs',
  'sqrt',
  'pow',
  'clamp',
];

const FUNCTION_ARITY = new Map<string, readonly [number, number]>([
  ['min', [1, Infinity]],
  ['max', [1, Infinity]],
  ['floor', [1, 1]],
  ['ceil', [1, 1]],
  ['round', [1, 1]],
  ['abs', [1, 1]],
  ['sqrt', [1, 1]],
  ['pow', [2, 2]],
  ['clamp', [3, 3]],
]);

export type BinaryOp =
  | '+'
  | '-'
  | '*'
  | '/'
  | '%'
  | '^'
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | '&&'
  | '||';

export type UnaryOp = '!' | '-';

export type ExprNode =
  | { type: 'number'; value: number }
  | { type: 'identifier'; path: string }
  | { type: 'unary'; op: UnaryOp; arg: ExprNode }
  | { type: 'binary'; op: BinaryOp; left: ExprNode; right: ExprNode }
  | { type: 'ternary'; test: ExprNode; consequent: ExprNode; alternate: ExprNode }
  | { type: 'call'; name: string; args: ExprNode[] };

export interface CompiledExpr {
  src: string;
  ast: ExprNode;
  identifiers: string[];
}

class Parser {
  private readonly tokens: Token[];
  private readonly eofToken: Token;
  private cursor = 0;
  private readonly identifiers: string[] = [];
  private readonly seenIdentifiers = new Set<string>();

  constructor(tokens: Token[]) {
    this.tokens = tokens;
    this.eofToken = tokens[tokens.length - 1] ?? {
      type: 'eof',
      value: '',
      pos: 0,
      end: 0,
    };
  }

  parse(): { ast: ExprNode; identifiers: string[] } {
    if (this.peek().type === 'eof') {
      throw new ExprSyntaxError('表达式不能为空', 0);
    }

    const ast = this.parseTernary();
    const trailing = this.peek();
    if (trailing.type !== 'eof') {
      throw new ExprSyntaxError(`意外的标记 "${trailing.value}"`, trailing.pos);
    }

    return { ast, identifiers: this.identifiers };
  }

  private peek(): Token {
    return this.tokens[this.cursor] ?? this.eofToken;
  }

  private advance(): Token {
    const tok = this.peek();
    if (tok.type !== 'eof') {
      this.cursor++;
    }
    return tok;
  }

  private expect(type: TokenType, label: string): Token {
    const tok = this.peek();
    if (tok.type !== type) {
      if (tok.type === 'eof') {
        throw new ExprSyntaxError(`期望 "${label}"，但到达表达式结尾`, tok.pos);
      }
      throw new ExprSyntaxError(`期望 "${label}"，实际得到 "${tok.value}"`, tok.pos);
    }
    return this.advance();
  }

  private matchOp(ops: readonly BinaryOp[]): BinaryOp | undefined {
    const tok = this.peek();
    if (tok.type === 'op' && (ops as readonly string[]).includes(tok.value)) {
      this.advance();
      return tok.value as BinaryOp;
    }
    return undefined;
  }

  private parseLeftBinary(
    ops: readonly BinaryOp[],
    next: () => ExprNode,
  ): ExprNode {
    let left = next();
    let op = this.matchOp(ops);
    while (op !== undefined) {
      const right = next();
      left = { type: 'binary', op, left, right };
      op = this.matchOp(ops);
    }
    return left;
  }

  private parseTernary(): ExprNode {
    const test = this.parseOr();
    if (this.peek().type !== 'question') {
      return test;
    }
    this.advance();
    const consequent = this.parseTernary();
    this.expect('colon', ':');
    const alternate = this.parseTernary();
    return { type: 'ternary', test, consequent, alternate };
  }

  private parseOr(): ExprNode {
    return this.parseLeftBinary(['||'], () => this.parseAnd());
  }

  private parseAnd(): ExprNode {
    return this.parseLeftBinary(['&&'], () => this.parseEquality());
  }

  private parseEquality(): ExprNode {
    return this.parseLeftBinary(['==', '!='], () => this.parseRelational());
  }

  private parseRelational(): ExprNode {
    return this.parseLeftBinary(['<', '<=', '>', '>='], () =>
      this.parseAdditive(),
    );
  }

  private parseAdditive(): ExprNode {
    return this.parseLeftBinary(['+', '-'], () => this.parseMultiplicative());
  }

  private parseMultiplicative(): ExprNode {
    return this.parseLeftBinary(['*', '/', '%'], () => this.parseUnary());
  }

  private parseUnary(): ExprNode {
    const tok = this.peek();
    if (tok.type === 'op' && (tok.value === '!' || tok.value === '-')) {
      this.advance();
      return {
        type: 'unary',
        op: tok.value as UnaryOp,
        arg: this.parseUnary(),
      };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode {
    const left = this.parsePrimary();
    if (this.peek().type === 'op' && this.peek().value === '^') {
      this.advance();
      // 右结合且允许指数位置出现一元运算符（如 2 ^ -2）
      const right = this.parseUnary();
      return { type: 'binary', op: '^', left, right };
    }
    return left;
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.advance();
      return { type: 'number', value: Number(tok.value) };
    }

    if (tok.type === 'lparen') {
      this.advance();
      const inner = this.parseTernary();
      this.expect('rparen', ')');
      return inner;
    }

    if (tok.type === 'ident') {
      return this.parseIdentOrCall();
    }

    if (tok.type === 'eof') {
      throw new ExprSyntaxError('意外的表达式结尾', tok.pos);
    }
    throw new ExprSyntaxError(`意外的标记 "${tok.value}"`, tok.pos);
  }

  private parseIdentOrCall(): ExprNode {
    const first = this.advance();
    const startPos = first.pos;
    let path = first.value;
    let lastEnd = first.end;

    while (this.peek().type === 'dot') {
      const dotTok = this.advance();
      if (dotTok.pos !== lastEnd) {
        throw new ExprSyntaxError('属性路径中的 "." 前不能有空白', dotTok.pos);
      }
      const segTok = this.peek();
      if (segTok.type !== 'ident') {
        throw new ExprSyntaxError('属性路径 "." 后期望标识符', segTok.pos);
      }
      if (segTok.pos !== dotTok.end) {
        throw new ExprSyntaxError('属性路径中的 "." 后不能有空白', segTok.pos);
      }
      this.advance();
      path += `.${segTok.value}`;
      lastEnd = segTok.end;
    }

    if (this.peek().type === 'lparen') {
      const arity = FUNCTION_ARITY.get(path);
      if (!arity) {
        throw new ExprSyntaxError(`未知函数 ${path}`, startPos);
      }
      this.advance();
      const args: ExprNode[] = [];
      if (this.peek().type !== 'rparen') {
        args.push(this.parseTernary());
        while (this.peek().type === 'comma') {
          this.advance();
          args.push(this.parseTernary());
        }
      }
      this.expect('rparen', ')');

      const [minArgs, maxArgs] = arity;
      if (args.length < minArgs || args.length > maxArgs) {
        const expected =
          minArgs === maxArgs ? `${minArgs}` : `至少 ${minArgs}`;
        throw new ExprSyntaxError(
          `函数 ${path} 参数数量错误：期望 ${expected} 个，实际 ${args.length} 个`,
          startPos,
        );
      }

      return { type: 'call', name: path, args };
    }

    if (!this.seenIdentifiers.has(path)) {
      this.seenIdentifiers.add(path);
      this.identifiers.push(path);
    }
    return { type: 'identifier', path };
  }
}

/**
 * 编译表达式源码为 AST，并收集去重后的变量路径列表。语法错误或未知函数时抛出 `ExprSyntaxError`。
 */
export function compileExpr(src: string): CompiledExpr {
  const tokens = tokenize(src);
  const { ast, identifiers } = new Parser(tokens).parse();
  return { src, ast, identifiers };
}
