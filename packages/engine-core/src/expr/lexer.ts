/**
 * 表达式编译期语法错误，携带出错字符在原字符串中的 0-based 索引 `pos`。
 */
export class ExprSyntaxError extends Error {
  readonly pos: number;

  constructor(message: string, pos: number) {
    super(message);
    this.name = 'ExprSyntaxError';
    this.pos = pos;
  }
}

export type TokenType =
  | 'number'
  | 'ident'
  | 'dot'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'question'
  | 'colon'
  | 'op'
  | 'eof';

export interface Token {
  type: TokenType;
  value: string;
  pos: number;
  end: number;
}

const IDENT_START_RE = /[A-Za-z_\u4e00-\u9fff]/;
const IDENT_CONT_RE = /[A-Za-z0-9_\u4e00-\u9fff]/;
const DIGIT_RE = /[0-9]/;
const WHITESPACE_RE = /\s/;

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '^', '<', '>', '!']);
const PUNCT_MAP: Record<string, TokenType> = {
  '.': 'dot',
  '(': 'lparen',
  ')': 'rparen',
  ',': 'comma',
  '?': 'question',
  ':': 'colon',
};

/**
 * 将表达式源码切分为词法标记序列，末尾附加 `eof` 标记。
 */
export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i] ?? '';

    if (WHITESPACE_RE.test(ch)) {
      i++;
      continue;
    }

    const nextCh = src[i + 1] ?? '';

    // 数字字面量：支持 `123`、`12.34` 以及前导点小数 `.5`
    if (DIGIT_RE.test(ch) || (ch === '.' && DIGIT_RE.test(nextCh))) {
      const start = i;
      while (i < src.length && DIGIT_RE.test(src[i] ?? '')) {
        i++;
      }
      if (src[i] === '.' && DIGIT_RE.test(src[i + 1] ?? '')) {
        i++;
        while (i < src.length && DIGIT_RE.test(src[i] ?? '')) {
          i++;
        }
      }
      tokens.push({
        type: 'number',
        value: src.slice(start, i),
        pos: start,
        end: i,
      });
      continue;
    }

    // 标识符片段：首字符 [A-Za-z_\u4e00-\u9fff]，后续可含数字
    if (IDENT_START_RE.test(ch)) {
      const start = i;
      i++;
      while (i < src.length && IDENT_CONT_RE.test(src[i] ?? '')) {
        i++;
      }
      tokens.push({
        type: 'ident',
        value: src.slice(start, i),
        pos: start,
        end: i,
      });
      continue;
    }

    const two = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'op', value: two, pos: i, end: i + 2 });
      i += 2;
      continue;
    }

    if (ONE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'op', value: ch, pos: i, end: i + 1 });
      i++;
      continue;
    }

    const punctType = PUNCT_MAP[ch];
    if (punctType) {
      tokens.push({ type: punctType, value: ch, pos: i, end: i + 1 });
      i++;
      continue;
    }

    throw new ExprSyntaxError(`非法的字符 "${ch}"（位置 ${i}）`, i);
  }

  tokens.push({ type: 'eof', value: '', pos: src.length, end: src.length });
  return tokens;
}
