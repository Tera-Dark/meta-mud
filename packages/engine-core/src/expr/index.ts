export { ExprSyntaxError } from './lexer';
export { EXPR_FUNCTIONS, compileExpr } from './parser';
export type { BinaryOp, CompiledExpr, ExprNode, UnaryOp } from './parser';
export { ExprEvalError, evalExpr } from './evaluate';
