import type { MoveAnimKind, WeaponType } from '@mud/engine-core';

export type StickPose =
  | 'idle'
  | 'hit'
  | 'defend'
  | 'defeated'
  | MoveAnimKind;

export interface StickFighterSvgProps {
  weaponType?: WeaponType;
  pose: StickPose;
  facing: 'right' | 'left';
  accentColor?: string;
  label?: string;
}

interface LimbRig {
  headX: number;
  headY: number;
  shoulderX: number;
  shoulderY: number;
  hipX: number;
  hipY: number;
  frontElbow: [number, number];
  frontHand: [number, number];
  backElbow: [number, number];
  backHand: [number, number];
  frontKnee: [number, number];
  frontFoot: [number, number];
  backKnee: [number, number];
  backFoot: [number, number];
  weaponAngle: number;
}

function normalizeWeaponType(raw?: string): string {
  if (!raw) return 'unarmed';
  return raw;
}

function getLimbRig(pose: StickPose): LimbRig {
  switch (pose) {
    case 'thrust':
      return {
        headX: 70,
        headY: 36,
        shoulderX: 64,
        shoulderY: 50,
        hipX: 54,
        hipY: 82,
        frontElbow: [84, 52],
        frontHand: [106, 52],
        backElbow: [46, 56],
        backHand: [36, 66],
        frontKnee: [78, 96],
        frontFoot: [92, 118],
        backKnee: [38, 100],
        backFoot: [22, 118],
        weaponAngle: 4,
      };
    case 'slash':
    case 'flurry':
      return {
        headX: 66,
        headY: 34,
        shoulderX: 60,
        shoulderY: 48,
        hipX: 54,
        hipY: 80,
        frontElbow: [80, 44],
        frontHand: [96, 58],
        backElbow: [44, 52],
        backHand: [34, 42],
        frontKnee: [74, 96],
        frontFoot: [88, 118],
        backKnee: [40, 100],
        backFoot: [28, 118],
        weaponAngle: 34,
      };
    case 'heavy':
      return {
        headX: 64,
        headY: 36,
        shoulderX: 60,
        shoulderY: 50,
        hipX: 52,
        hipY: 82,
        frontElbow: [78, 36],
        frontHand: [92, 48],
        backElbow: [72, 34],
        backHand: [88, 46],
        frontKnee: [74, 96],
        frontFoot: [86, 118],
        backKnee: [36, 100],
        backFoot: [24, 118],
        weaponAngle: 52,
      };
    case 'sweep':
      return {
        headX: 58,
        headY: 42,
        shoulderX: 56,
        shoulderY: 56,
        hipX: 54,
        hipY: 86,
        frontElbow: [78, 66],
        frontHand: [98, 72],
        backElbow: [38, 56],
        backHand: [26, 62],
        frontKnee: [76, 98],
        frontFoot: [94, 118],
        backKnee: [36, 102],
        backFoot: [22, 118],
        weaponAngle: 12,
      };
    case 'palm':
      return {
        headX: 66,
        headY: 35,
        shoulderX: 60,
        shoulderY: 49,
        hipX: 52,
        hipY: 81,
        frontElbow: [82, 48],
        frontHand: [104, 48],
        backElbow: [44, 58],
        backHand: [40, 72],
        frontKnee: [72, 96],
        frontFoot: [86, 118],
        backKnee: [36, 98],
        backFoot: [24, 118],
        weaponAngle: -8,
      };
    case 'kick':
      return {
        headX: 50,
        headY: 34,
        shoulderX: 48,
        shoulderY: 48,
        hipX: 54,
        hipY: 80,
        frontElbow: [68, 46],
        frontHand: [76, 36],
        backElbow: [34, 54],
        backHand: [24, 64],
        frontKnee: [82, 72],
        frontFoot: [110, 66],
        backKnee: [50, 100],
        backFoot: [46, 118],
        weaponAngle: -28,
      };
    case 'dodge':
      return {
        headX: 40,
        headY: 36,
        shoulderX: 44,
        shoulderY: 50,
        hipX: 52,
        hipY: 82,
        frontElbow: [62, 54],
        frontHand: [70, 44],
        backElbow: [28, 52],
        backHand: [18, 42],
        frontKnee: [68, 98],
        frontFoot: [74, 118],
        backKnee: [38, 100],
        backFoot: [26, 118],
        weaponAngle: -55,
      };
    case 'guard':
    case 'defend':
      return {
        headX: 54,
        headY: 34,
        shoulderX: 52,
        shoulderY: 48,
        hipX: 52,
        hipY: 82,
        frontElbow: [70, 56],
        frontHand: [76, 38],
        backElbow: [38, 60],
        backHand: [62, 50],
        frontKnee: [68, 98],
        frontFoot: [76, 118],
        backKnee: [36, 98],
        backFoot: [28, 118],
        weaponAngle: -78,
      };
    case 'charge':
      return {
        headX: 54,
        headY: 38,
        shoulderX: 54,
        shoulderY: 52,
        hipX: 54,
        hipY: 84,
        frontElbow: [68, 62],
        frontHand: [56, 68],
        backElbow: [40, 62],
        backHand: [50, 68],
        frontKnee: [70, 96],
        frontFoot: [78, 118],
        backKnee: [38, 96],
        backFoot: [30, 118],
        weaponAngle: -62,
      };
    case 'heal':
      return {
        headX: 56,
        headY: 34,
        shoulderX: 56,
        shoulderY: 48,
        hipX: 56,
        hipY: 82,
        frontElbow: [72, 62],
        frontHand: [64, 72],
        backElbow: [40, 62],
        backHand: [48, 72],
        frontKnee: [68, 100],
        frontFoot: [72, 118],
        backKnee: [44, 100],
        backFoot: [40, 118],
        weaponAngle: -85,
      };
    case 'hit':
      return {
        headX: 42,
        headY: 38,
        shoulderX: 46,
        shoulderY: 52,
        hipX: 54,
        hipY: 82,
        frontElbow: [66, 62],
        frontHand: [74, 72],
        backElbow: [30, 56],
        backHand: [20, 48],
        frontKnee: [70, 98],
        frontFoot: [78, 118],
        backKnee: [36, 100],
        backFoot: [24, 118],
        weaponAngle: 45,
      };
    case 'defeated':
      return {
        headX: 42,
        headY: 64,
        shoulderX: 48,
        shoulderY: 76,
        hipX: 56,
        hipY: 98,
        frontElbow: [66, 92],
        frontHand: [76, 114],
        backElbow: [34, 90],
        backHand: [28, 114],
        frontKnee: [76, 108],
        frontFoot: [68, 118],
        backKnee: [42, 110],
        backFoot: [30, 118],
        weaponAngle: 88,
      };
    case 'idle':
    default:
      return {
        headX: 56,
        headY: 32,
        shoulderX: 54,
        shoulderY: 46,
        hipX: 54,
        hipY: 80,
        frontElbow: [72, 54],
        frontHand: [84, 46],
        backElbow: [38, 56],
        backHand: [32, 68],
        frontKnee: [68, 98],
        frontFoot: [78, 118],
        backKnee: [40, 98],
        backFoot: [30, 118],
        weaponAngle: -32,
      };
  }
}

function renderWeapon(
  weaponType: string,
  hand: [number, number],
  angle: number,
  accentColor: string,
) {
  if (weaponType === 'unarmed') {
    return null;
  }

  const [hx, hy] = hand;
  const transform = `translate(${hx}, ${hy}) rotate(${angle})`;

  if (weaponType === 'sword') {
    return (
      <g transform={transform}>
        {/* 剑柄与剑穗 */}
        <line x1="-10" y1="0" x2="2" y2="0" stroke="#1b1815" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M -10 1 Q -15 6 -12 11" fill="none" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
        {/* 护手 */}
        <line x1="2" y1="-5.5" x2="2" y2="5.5" stroke="#1b1815" strokeWidth="2.6" strokeLinecap="round" />
        {/* 剑身 */}
        <polygon points="3,-2 40,-0.8 44,0 40,0.8 3,2" fill="#1b1815" />
      </g>
    );
  }

  if (weaponType === 'blade') {
    return (
      <g transform={transform}>
        {/* 刀柄与刀环 */}
        <circle cx="-11" cy="0" r="2.6" fill="none" stroke="#1b1815" strokeWidth="1.8" />
        <line x1="-8" y1="0" x2="2" y2="0" stroke="#1b1815" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="2" y1="-4.5" x2="2" y2="4.5" stroke="#1b1815" strokeWidth="2.5" strokeLinecap="round" />
        {/* 弯刃单刀 */}
        <path
          d="M 2 -1.8 L 32 -2.6 Q 40 -2 42 -5.5 Q 37 3.5 18 3.6 L 2 2.2 Z"
          fill="#1b1815"
        />
      </g>
    );
  }

  if (weaponType === 'staff') {
    return (
      <g transform={transform}>
        {/* 长棍 / 锻锤长柄 */}
        <line
          x1="-22"
          y1="0"
          x2="42"
          y2="0"
          stroke="#1b1815"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <line
          x1="-16"
          y1="0"
          x2="-11"
          y2="0"
          stroke={accentColor}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (weaponType === 'spear') {
    return (
      <g transform={transform}>
        <line x1="-22" y1="0" x2="36" y2="0" stroke="#1b1815" strokeWidth="3" strokeLinecap="round" />
        <path d="M 32 0 Q 28 7 22 10" fill="none" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />
        <polygon points="35,-3 48,0 35,3" fill="#1b1815" />
      </g>
    );
  }

  // 自定义未知兵刃模板回退渲染为短刃
  return (
    <g transform={transform}>
      <line x1="-8" y1="0" x2="2" y2="0" stroke="#1b1815" strokeWidth="3" strokeLinecap="round" />
      <polygon points="2,-2.2 34,-1 38,0 34,1 2,2.2" fill="#1b1815" />
    </g>
  );
}

function renderMoveFx(pose: StickPose, accentColor: string) {
  switch (pose) {
    case 'slash':
      return (
        <g opacity="0.88">
          <path
            d="M 88 22 Q 124 44 108 86"
            fill="none"
            stroke={accentColor}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M 94 30 Q 118 48 104 78"
            fill="none"
            stroke="#1b1815"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      );
    case 'flurry':
      return (
        <g opacity="0.9">
          <path d="M 86 24 Q 122 40 108 66" fill="none" stroke={accentColor} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M 92 42 Q 128 58 110 84" fill="none" stroke="#1b1815" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 84 58 Q 118 72 98 96" fill="none" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'thrust':
      return (
        <g opacity="0.88">
          <line x1="94" y1="46" x2="128" y2="46" stroke={accentColor} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="88" y1="54" x2="122" y2="54" stroke="#1b1815" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'heavy':
      return (
        <g opacity="0.88">
          <path d="M 78 24 Q 118 42 114 88" fill="none" stroke="#1b1815" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="114" cy="88" r="7" fill="none" stroke={accentColor} strokeWidth="2.2" />
        </g>
      );
    case 'palm':
      return (
        <g opacity="0.86">
          <path d="M 106 38 Q 116 48 106 58" fill="none" stroke={accentColor} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M 114 34 Q 126 48 114 62" fill="none" stroke="#1b1815" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'kick':
    case 'sweep':
      return (
        <g opacity="0.85">
          <path d="M 82 68 Q 118 82 104 106" fill="none" stroke={accentColor} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
    case 'dodge':
      return (
        <g opacity="0.72">
          <line x1="56" y1="36" x2="72" y2="36" stroke="#7d7265" strokeWidth="1.8" strokeDasharray="3 3" />
          <line x1="58" y1="54" x2="78" y2="54" stroke="#7d7265" strokeWidth="1.8" strokeDasharray="3 3" />
        </g>
      );
    case 'guard':
    case 'defend':
      return (
        <path
          d="M 82 32 Q 96 58 82 88"
          fill="none"
          stroke="#7d5d22"
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity="0.85"
        />
      );
    case 'charge':
      return (
        <g opacity="0.92">
          <circle
            cx="54"
            cy="64"
            r="28"
            fill="none"
            stroke="#9c7a3c"
            strokeWidth="2.2"
            strokeDasharray="6 4"
          />
          <circle
            cx="54"
            cy="64"
            r="20"
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
          />
        </g>
      );
    case 'heal':
      return (
        <g opacity="0.88">
          <circle cx="56" cy="58" r="26" fill="none" stroke="#2f6f4e" strokeWidth="1.8" strokeDasharray="4 4" />
          <path d="M 48 20 L 56 12 L 64 20" fill="none" stroke="#2f6f4e" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'hit':
      return (
        <g opacity="0.9">
          <line x1="68" y1="40" x2="78" y2="32" stroke={accentColor} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="70" y1="48" x2="82" y2="48" stroke={accentColor} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="68" y1="56" x2="78" y2="64" stroke={accentColor} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    default:
      return null;
  }
}

export function StickFighterSvg({
  weaponType,
  pose,
  facing,
  accentColor = '#a8322d',
  label,
}: StickFighterSvgProps) {
  const normalizedWeapon = normalizeWeaponType(weaponType);
  const rig = getLimbRig(pose);
  const flipTransform = facing === 'left' ? 'translate(140, 0) scale(-1, 1)' : undefined;

  return (
    <svg
      className={`stick-fighter-svg stick-pose-${pose}`}
      viewBox="0 0 140 128"
      role="img"
      aria-label={label ?? '江湖武者'}
      data-weapon={normalizedWeapon}
      data-pose={pose}
      data-facing={facing}
    >
      <g transform={flipTransform}>
        {/* 脚下墨影 */}
        <ellipse
          cx={rig.hipX}
          cy="120"
          rx="26"
          ry="4.2"
          fill="rgba(31, 26, 22, 0.16)"
        />

        {/* 后臂与后腿（略细深墨分层） */}
        <polyline
          points={`${rig.shoulderX},${rig.shoulderY} ${rig.backElbow[0]},${rig.backElbow[1]} ${rig.backHand[0]},${rig.backHand[1]}`}
          fill="none"
          stroke="#2d2620"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={`${rig.hipX},${rig.hipY} ${rig.backKnee[0]},${rig.backKnee[1]} ${rig.backFoot[0]},${rig.backFoot[1]}`}
          fill="none"
          stroke="#2d2620"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 躯干 */}
        <line
          x1={rig.shoulderX}
          y1={rig.shoulderY}
          x2={rig.hipX}
          y2={rig.hipY}
          stroke="#1b1815"
          strokeWidth="6.4"
          strokeLinecap="round"
        />

        {/* 头部与侠客额带 */}
        <circle cx={rig.headX} cy={rig.headY} r="10.2" fill="#1b1815" />
        <path
          d={`M ${rig.headX - 8} ${rig.headY - 4} Q ${rig.headX - 18} ${rig.headY - 7} ${rig.headX - 24} ${rig.headY - 2}`}
          fill="none"
          stroke={accentColor}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* 前腿 */}
        <polyline
          points={`${rig.hipX},${rig.hipY} ${rig.frontKnee[0]},${rig.frontKnee[1]} ${rig.frontFoot[0]},${rig.frontFoot[1]}`}
          fill="none"
          stroke="#1b1815"
          strokeWidth="5.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 武器与前臂 */}
        {renderWeapon(normalizedWeapon, rig.frontHand, rig.weaponAngle, accentColor)}

        <polyline
          points={`${rig.shoulderX},${rig.shoulderY} ${rig.frontElbow[0]},${rig.frontElbow[1]} ${rig.frontHand[0]},${rig.frontHand[1]}`}
          fill="none"
          stroke="#1b1815"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 拳劲/刀光/身法残影 */}
        {renderMoveFx(pose, accentColor)}
      </g>
    </svg>
  );
}
