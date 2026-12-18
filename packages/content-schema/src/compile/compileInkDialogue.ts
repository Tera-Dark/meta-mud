import type {
  DialogueChoiceDef,
  DialogueDef,
  DialogueNodeDef,
} from '@mud/engine-core';
import { formatPath } from '../errors';
import {
  type CompileContext,
  type RuleCollector,
  createRuleCollector,
  normCond,
  normEffects,
  registerUnique,
} from './helpers';

interface InkDraftChoice {
  id: string;
  text: string;
  once: boolean;
  lineNo: number;
  visibleIfSrc?: string;
  requiresSrc?: string;
  blockedText?: string;
  rawEffects: unknown[];
  next?: string;
}

interface InkDraftKnot {
  id: string;
  lineNo: number;
  speaker?: string;
  lines: string[];
  rawEffects: unknown[];
  choices: InkDraftChoice[];
  bareRedirect?: string;
}

function parseScalarValue(raw: string): boolean | number | string {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseInkConditionAtom(
  atom: string,
  file: string,
  lineNo: number,
  ctx: CompileContext,
): unknown | undefined {
  const expr = atom.trim();
  if (!expr) {
    return undefined;
  }

  if (expr.startsWith('!flag:')) {
    const flag = expr.slice('!flag:'.length).trim();
    return { not: { flag } };
  }
  if (expr.startsWith('flag:')) {
    const flag = expr.slice('flag:'.length).trim();
    return { flag };
  }
  if (expr.startsWith('hasItem:')) {
    const item = expr.slice('hasItem:'.length).trim();
    return { hasItem: item };
  }
  if (expr.startsWith('hasClue:')) {
    const clue = expr.slice('hasClue:'.length).trim();
    return { hasClue: clue };
  }
  if (expr.startsWith('hasStatus:')) {
    const status = expr.slice('hasStatus:'.length).trim();
    return { hasStatus: status };
  }
  if (expr.startsWith('stat:')) {
    const body = expr.slice('stat:'.length).trim();
    const gteMatch = /^([^<>=\s]+)\s*>=\s*(-?\d+(?:\.\d+)?)$/.exec(body);
    if (gteMatch) {
      return { stat: { stat: gteMatch[1]!, gte: Number(gteMatch[2]) } };
    }
    const lteMatch = /^([^<>=\s]+)\s*<=\s*(-?\d+(?:\.\d+)?)$/.exec(body);
    if (lteMatch) {
      return { stat: { stat: lteMatch[1]!, lte: Number(lteMatch[2]) } };
    }
  }

  ctx.errors.push({
    file,
    path: `line ${lineNo}`,
    message: `无法解析的 Ink 条件表达式「${expr}」`,
    severity: 'error',
  });
  return undefined;
}

function parseInkConditionExpr(
  rawExpr: string,
  file: string,
  lineNo: number,
  ctx: CompileContext,
): unknown | undefined {
  const orParts = rawExpr.split(/\s+or\s+/i).map((s) => s.trim()).filter(Boolean);
  if (orParts.length === 0) {
    return undefined;
  }

  const orConds: unknown[] = [];
  for (const group of orParts) {
    const andParts = group.split(/\s+and\s+/i).map((s) => s.trim()).filter(Boolean);
    const andConds: unknown[] = [];
    for (const atom of andParts) {
      const parsed = parseInkConditionAtom(atom, file, lineNo, ctx);
      if (parsed !== undefined) {
        andConds.push(parsed);
      }
    }
    if (andConds.length === 1) {
      orConds.push(andConds[0]);
    } else if (andConds.length > 1) {
      orConds.push({ all: andConds });
    }
  }

  if (orConds.length === 0) {
    return undefined;
  }
  return orConds.length === 1 ? orConds[0] : { any: orConds };
}

function parseInkEffectLine(
  body: string,
  file: string,
  lineNo: number,
  ctx: CompileContext,
): unknown | undefined {
  const trimmed = body.trim();
  if (!trimmed) {
    return undefined;
  }

  if (trimmed.startsWith('setFlag ')) {
    const rest = trimmed.slice('setFlag '.length).trim();
    const eqIdx = rest.indexOf('=');
    if (eqIdx === -1) {
      return { setFlag: { flag: rest, value: true } };
    }
    const flag = rest.slice(0, eqIdx).trim();
    const value = parseScalarValue(rest.slice(eqIdx + 1));
    return { setFlag: { flag, value } };
  }

  if (trimmed.startsWith('addStat ')) {
    const parts = trimmed.slice('addStat '.length).trim().split(/\s+/);
    const stat = parts[0];
    const amount = Number(parts[1]);
    if (!stat || !Number.isFinite(amount)) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ addStat 参数无效：${trimmed}`,
        severity: 'error',
      });
      return undefined;
    }
    return { addStat: { stat, amount } };
  }

  if (trimmed.startsWith('giveItem ')) {
    const parts = trimmed.slice('giveItem '.length).trim().split(/\s+/);
    const item = parts[0];
    const count = parts[1] !== undefined ? Number(parts[1]) : 1;
    if (!item || !Number.isInteger(count) || count < 1) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ giveItem 参数无效：${trimmed}`,
        severity: 'error',
      });
      return undefined;
    }
    return { giveItem: { item, count } };
  }

  if (trimmed.startsWith('takeItem ')) {
    const parts = trimmed.slice('takeItem '.length).trim().split(/\s+/);
    const item = parts[0];
    const count = parts[1] !== undefined ? Number(parts[1]) : 1;
    if (!item || !Number.isInteger(count) || count < 1) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ takeItem 参数无效：${trimmed}`,
        severity: 'error',
      });
      return undefined;
    }
    return { takeItem: { item, count } };
  }

  if (trimmed.startsWith('addClue ')) {
    const clue = trimmed.slice('addClue '.length).trim();
    if (!clue) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ addClue 缺少线索 ID`,
        severity: 'error',
      });
      return undefined;
    }
    return { addClue: clue };
  }

  if (trimmed.startsWith('startQuest ')) {
    const quest = trimmed.slice('startQuest '.length).trim();
    if (!quest) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ startQuest 缺少任务 ID`,
        severity: 'error',
      });
      return undefined;
    }
    return { startQuest: quest };
  }

  if (trimmed.startsWith('advanceQuest ')) {
    const parts = trimmed.slice('advanceQuest '.length).trim().split(/\s+/);
    const quest = parts[0];
    const stage = parts[1];
    if (!quest) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ advanceQuest 缺少任务 ID`,
        severity: 'error',
      });
      return undefined;
    }
    return { advanceQuest: stage ? { quest, stage } : { quest } };
  }

  if (trimmed.startsWith('completeQuest ')) {
    const quest = trimmed.slice('completeQuest '.length).trim();
    if (!quest) {
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `~ completeQuest 缺少任务 ID`,
        severity: 'error',
      });
      return undefined;
    }
    return { completeQuest: quest };
  }

  if (trimmed.startsWith('text ')) {
    const text = trimmed.slice('text '.length).trim();
    return { text };
  }

  ctx.errors.push({
    file,
    path: `line ${lineNo}`,
    message: `未知 Ink 效果指令「~ ${trimmed}」`,
    severity: 'error',
  });
  return undefined;
}

function defaultDialogueIdFromPath(file: string): string {
  const base = file.split('/').pop() ?? file;
  const stem = base.replace(/\.ink$/i, '').replace(/[^A-Za-z0-9_.\-]/g, '_');
  return stem ? `dlg.${stem}` : 'dlg.ink';
}

function finalizeNode(
  dlgId: string,
  knot: InkDraftKnot,
  defaultSpeaker: string | undefined,
  file: string,
  ctx: CompileContext,
  col: RuleCollector,
): DialogueNodeDef {
  const nodePath = formatPath([dlgId, 'nodes', knot.id], 'dialogues');
  const choices: DialogueChoiceDef[] = knot.choices.map((draft, idx) => {
    const cPath = formatPath(['choices', idx], nodePath);
    const choice: DialogueChoiceDef = {
      id: draft.id,
      text: draft.text,
    };

    const onceFlag = `ink_once:${dlgId}:${knot.id}:${idx}`;
    let rawVisibleIf = draft.visibleIfSrc
      ? parseInkConditionExpr(draft.visibleIfSrc, file, draft.lineNo, ctx)
      : undefined;

    if (draft.once) {
      const notOnce = { not: { flag: onceFlag } };
      rawVisibleIf =
        rawVisibleIf !== undefined ? { all: [notOnce, rawVisibleIf] } : notOnce;
    }

    if (rawVisibleIf !== undefined) {
      const cond = normCond(rawVisibleIf, formatPath(['visibleIf'], cPath), col);
      if (cond !== undefined) choice.visibleIf = cond;
    }

    if (draft.requiresSrc) {
      const rawReq = parseInkConditionExpr(draft.requiresSrc, file, draft.lineNo, ctx);
      if (rawReq !== undefined) {
        const cond = normCond(rawReq, formatPath(['requires'], cPath), col);
        if (cond !== undefined) choice.requires = cond;
      }
      if (draft.blockedText) {
        choice.blockedText = draft.blockedText;
      }
    }

    const rawEffects = [...draft.rawEffects];
    if (draft.once) {
      rawEffects.push({ setFlag: { flag: onceFlag, value: true } });
    }
    if (rawEffects.length > 0) {
      const effs = normEffects(rawEffects, formatPath(['effects'], cPath), col);
      if (effs !== undefined) choice.effects = effs;
    }

    if (draft.next && draft.next !== 'END') {
      choice.next = draft.next;
    }

    return choice;
  });

  if (choices.length === 0 && knot.bareRedirect && knot.bareRedirect !== 'END') {
    choices.push({
      id: 'continue',
      text: '继续',
      next: knot.bareRedirect,
    });
  }

  const node: DialogueNodeDef = {
    id: knot.id,
    text: knot.lines.join('\n'),
    choices,
  };
  const speaker = knot.speaker ?? defaultSpeaker;
  if (speaker) {
    node.speaker = speaker;
  }
  if (knot.rawEffects.length > 0) {
    const effs = normEffects(knot.rawEffects, formatPath(['effects'], nodePath), col);
    if (effs !== undefined) node.effects = effs;
  }
  return node;
}

/**
 * 将 Ink 风格 `.ink` 分支叙事脚本编译为标准 `DialogueDef` 并登记引用与交叉检查。
 */
export function compileInkDialogueFile(
  file: string,
  text: string,
  ctx: CompileContext,
): void {
  const lines = text.split(/\r?\n/);
  let dlgId = defaultDialogueIdFromPath(file);
  let startId: string | undefined;
  let defaultSpeaker: string | undefined;

  const knots: InkDraftKnot[] = [];
  const seenKnots = new Set<string>();
  let currentKnot: InkDraftKnot | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const rawLine = lines[i]!;
    const trimmed = rawLine.trim();

    if (!trimmed || trimmed.startsWith('//')) {
      continue;
    }

    const knotMatch = /^===\s*([A-Za-z0-9_.\-\u4e00-\u9fa5]+)\s*(?:===)?$/.exec(trimmed);
    if (knotMatch) {
      const knotId = knotMatch[1]!;
      if (seenKnots.has(knotId)) {
        ctx.errors.push({
          file,
          path: `line ${lineNo}`,
          message: `对话「${dlgId}」节点 ID「${knotId}」重复`,
          severity: 'error',
        });
      }
      seenKnots.add(knotId);
      currentKnot = {
        id: knotId,
        lineNo,
        lines: [],
        rawEffects: [],
        choices: [],
      };
      knots.push(currentKnot);
      continue;
    }

    if (!currentKnot) {
      const headerMatch = /^#\s*(id|start|speaker)\s*:\s*(.+)$/.exec(trimmed);
      if (headerMatch) {
        const key = headerMatch[1]!;
        const val = headerMatch[2]!.trim();
        if (key === 'id' && val) dlgId = val;
        if (key === 'start' && val) startId = val;
        if (key === 'speaker' && val) defaultSpeaker = val;
        continue;
      }
      ctx.errors.push({
        file,
        path: `line ${lineNo}`,
        message: `在首个 === 节点 === 之前发现未识别的内容：${trimmed}`,
        severity: 'error',
      });
      continue;
    }

    const speakerMatch = /^(?:@|#)\s*speaker\s*:\s*(.+)$/.exec(trimmed);
    if (speakerMatch) {
      currentKnot.speaker = speakerMatch[1]!.trim();
      continue;
    }

    if (trimmed.startsWith('~')) {
      const eff = parseInkEffectLine(trimmed.slice(1), file, lineNo, ctx);
      if (eff !== undefined) {
        currentKnot.rawEffects.push(eff);
      }
      continue;
    }

    const choiceMatch = /^([*+])\s*\[([^\]]+)\](.*)$/.exec(trimmed);
    if (choiceMatch) {
      const once = choiceMatch[1] === '*';
      const choiceText = choiceMatch[2]!.trim();
      let rest = choiceMatch[3]!.trim();

      let nextTarget: string | undefined;
      const redirectMatch = /->\s*([A-Za-z0-9_.\-\u4e00-\u9fa5]+)\s*$/.exec(rest);
      if (redirectMatch) {
        nextTarget = redirectMatch[1]!;
        rest = rest.slice(0, redirectMatch.index).trim();
      }

      let visibleIfSrc: string | undefined;
      let requiresSrc: string | undefined;
      let blockedText: string | undefined;
      const condMatch = /\{([^}]*)\}/.exec(rest);
      if (condMatch) {
        const inner = condMatch[1]!.trim();
        const barIdx = inner.indexOf('|');
        if (barIdx >= 0) {
          requiresSrc = inner.slice(0, barIdx).trim();
          blockedText = inner.slice(barIdx + 1).trim();
        } else {
          visibleIfSrc = inner;
        }
        rest = `${rest.slice(0, condMatch.index)} ${rest.slice(condMatch.index + condMatch[0].length)}`.trim();
      }

      const rawEffects: unknown[] = [];
      if (rest) {
        const effSegments = rest
          .split('~')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const seg of effSegments) {
          const eff = parseInkEffectLine(seg, file, lineNo, ctx);
          if (eff !== undefined) {
            rawEffects.push(eff);
          }
        }
      }

      currentKnot.choices.push({
        id: `c${currentKnot.choices.length + 1}`,
        text: choiceText,
        once,
        lineNo,
        ...(visibleIfSrc ? { visibleIfSrc } : {}),
        ...(requiresSrc ? { requiresSrc } : {}),
        ...(blockedText ? { blockedText } : {}),
        rawEffects,
        ...(nextTarget ? { next: nextTarget } : {}),
      });
      continue;
    }

    const bareRedirectMatch = /^->\s*([A-Za-z0-9_.\-\u4e00-\u9fa5]+)\s*$/.exec(trimmed);
    if (bareRedirectMatch) {
      currentKnot.bareRedirect = bareRedirectMatch[1]!;
      continue;
    }

    currentKnot.lines.push(trimmed);
  }

  if (knots.length === 0) {
    ctx.errors.push({
      file,
      path: 'ink',
      message: `Ink 对话脚本「${file}」至少需要定义一个 === 节点 ===`,
      severity: 'error',
    });
    return;
  }

  const col = createRuleCollector(file, ctx);
  const nodes: Record<string, DialogueNodeDef> = {};
  for (const knot of knots) {
    if (Object.hasOwn(nodes, knot.id)) {
      continue;
    }
    const node = finalizeNode(dlgId, knot, defaultSpeaker, file, ctx, col);
    Object.defineProperty(nodes, node.id, {
      value: node,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }

  const resolvedStart = startId ?? knots[0]!.id;
  const dlgDef: DialogueDef = {
    id: dlgId,
    start: resolvedStart,
    nodes,
  };
  const dlgPath = formatPath([dlgId], 'dialogues');
  ctx.parsedDialogues.push({ file, pathPrefix: dlgPath, data: dlgDef });
  registerUnique(
    ctx.dialogues,
    ctx.seenDialogues,
    dlgDef.id,
    dlgDef,
    file,
    formatPath(['id'], dlgPath),
    ctx.errors,
  );
}
