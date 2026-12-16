import type { MoveAnimKind, WeaponType } from '@mud/engine-core';

export type StickPose =
  | MoveAnimKind
  | 'idle'
  | 'hit'
  | 'defend'
  | 'defeated';

export interface StickFighterSvgProps {
  weaponType: WeaponType;
  pose: StickPose;
  facing: 'left' | 'right';
  accentColor?: string;
  label?: string;
  interrupted?: boolean;
  isCrit?: boolean;
}

interface Pt {
  x: number;
  y: number;
}

interface FighterJoints {
  head: Pt;
  headTilt: number;
  neck: Pt;
  hip: Pt;
  shoulderBack: Pt;
  shoulderFront: Pt;
  elbowBack: Pt;
  handBack: Pt;
  elbowFront: Pt;
  handFront: Pt;
  kneeBack: Pt;
  footBack: Pt;
  kneeFront: Pt;
  footFront: Pt;
  weaponAngle: number;
  bodyLean: number;
  bodyShiftY: number;
}

/**
 * 构造《放置江湖》风格尖锐收锋四肢路径：从较圆润的关节处平滑收缩至锐利末端。
 */
function taperedLimbPath(
  a: Pt,
  b: Pt,
  rStart: number,
  rEnd: number,
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ux = dx / len;
  const uy = dy / len;

  const p1x = a.x + nx * rStart;
  const p1y = a.y + ny * rStart;
  const p2x = b.x + nx * rEnd;
  const p2y = b.y + ny * rEnd;
  const tipX = b.x + ux * (rEnd * 1.45);
  const tipY = b.y + uy * (rEnd * 1.45);
  const p3x = b.x - nx * rEnd;
  const p3y = b.y - ny * rEnd;
  const p4x = a.x - nx * rStart;
  const p4y = a.y - ny * rStart;
  const capX = a.x - ux * (rStart * 0.9);
  const capY = a.y - uy * (rStart * 0.9);

  return [
    `M ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
    `L ${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
    `Q ${tipX.toFixed(1)} ${tipY.toFixed(1)} ${p3x.toFixed(1)} ${p3y.toFixed(1)}`,
    `L ${p4x.toFixed(1)} ${p4y.toFixed(1)}`,
    `Q ${capX.toFixed(1)} ${capY.toFixed(1)} ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * 构造圆润敦实的躯干路径（肩阔腰敛，符合武侠水墨圆体轮廓）。
 */
function sculptedTorsoPath(
  neck: Pt,
  hip: Pt,
  chestHalf: number,
  waistHalf: number,
): string {
  const dx = hip.x - neck.x;
  const dy = hip.y - neck.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const midX = (neck.x + hip.x) * 0.52;
  const midY = (neck.y + hip.y) * 0.52;

  const shL = { x: neck.x + nx * chestHalf, y: neck.y + ny * chestHalf + 2 };
  const shR = { x: neck.x - nx * chestHalf, y: neck.y - ny * chestHalf + 2 };
  const waL = { x: midX + nx * waistHalf, y: midY + ny * waistHalf };
  const waR = { x: midX - nx * waistHalf, y: midY - ny * waistHalf };
  const hpL = { x: hip.x + nx * (waistHalf * 1.15), y: hip.y + ny * (waistHalf * 1.15) };
  const hpR = { x: hip.x - nx * (waistHalf * 1.15), y: hip.y - ny * (waistHalf * 1.15) };

  return [
    `M ${(neck.x).toFixed(1)} ${(neck.y - 4).toFixed(1)}`,
    `Q ${(shL.x + nx * 2).toFixed(1)} ${(shL.y - 2).toFixed(1)} ${shL.x.toFixed(1)} ${shL.y.toFixed(1)}`,
    `Q ${waL.x.toFixed(1)} ${waL.y.toFixed(1)} ${hpL.x.toFixed(1)} ${hpL.y.toFixed(1)}`,
    `Q ${hip.x.toFixed(1)} ${(hip.y + 5).toFixed(1)} ${hpR.x.toFixed(1)} ${hpR.y.toFixed(1)}`,
    `Q ${waR.x.toFixed(1)} ${waR.y.toFixed(1)} ${shR.x.toFixed(1)} ${shR.y.toFixed(1)}`,
    `Q ${(shR.x - nx * 2).toFixed(1)} ${(shR.y - 2).toFixed(1)} ${(neck.x).toFixed(1)} ${(neck.y - 4).toFixed(1)}`,
    'Z',
  ].join(' ');
}

function resolveJoints(pose: StickPose): FighterJoints {
  switch (pose) {
    case 'slash':
      return {
        head: { x: 86, y: 28 },
        headTilt: 10,
        neck: { x: 82, y: 42 },
        hip: { x: 70, y: 74 },
        shoulderBack: { x: 73, y: 46 },
        shoulderFront: { x: 89, y: 44 },
        elbowBack: { x: 56, y: 55 },
        handBack: { x: 42, y: 46 },
        elbowFront: { x: 106, y: 50 },
        handFront: { x: 120, y: 54 },
        kneeBack: { x: 54, y: 92 },
        footBack: { x: 38, y: 112 },
        kneeFront: { x: 90, y: 89 },
        footFront: { x: 104, y: 112 },
        weaponAngle: 32,
        bodyLean: 10,
        bodyShiftY: 2,
      };
    case 'thrust':
      return {
        head: { x: 92, y: 31 },
        headTilt: 14,
        neck: { x: 86, y: 45 },
        hip: { x: 66, y: 75 },
        shoulderBack: { x: 76, y: 48 },
        shoulderFront: { x: 92, y: 46 },
        elbowBack: { x: 58, y: 56 },
        handBack: { x: 46, y: 63 },
        elbowFront: { x: 110, y: 47 },
        handFront: { x: 126, y: 48 },
        kneeBack: { x: 48, y: 94 },
        footBack: { x: 31, y: 112 },
        kneeFront: { x: 89, y: 90 },
        footFront: { x: 106, y: 112 },
        weaponAngle: 2,
        bodyLean: 16,
        bodyShiftY: 4,
      };
    case 'heavy':
      return {
        head: { x: 85, y: 29 },
        headTilt: 8,
        neck: { x: 80, y: 43 },
        hip: { x: 70, y: 76 },
        shoulderBack: { x: 72, y: 46 },
        shoulderFront: { x: 88, y: 44 },
        elbowBack: { x: 96, y: 42 },
        handBack: { x: 112, y: 46 },
        elbowFront: { x: 103, y: 46 },
        handFront: { x: 117, y: 51 },
        kneeBack: { x: 52, y: 94 },
        footBack: { x: 38, y: 112 },
        kneeFront: { x: 92, y: 90 },
        footFront: { x: 105, y: 112 },
        weaponAngle: 48,
        bodyLean: 12,
        bodyShiftY: 4,
      };
    case 'sweep':
      return {
        head: { x: 76, y: 34 },
        headTilt: 5,
        neck: { x: 74, y: 48 },
        hip: { x: 70, y: 78 },
        shoulderBack: { x: 65, y: 50 },
        shoulderFront: { x: 84, y: 49 },
        elbowBack: { x: 48, y: 56 },
        handBack: { x: 36, y: 62 },
        elbowFront: { x: 102, y: 55 },
        handFront: { x: 118, y: 62 },
        kneeBack: { x: 52, y: 95 },
        footBack: { x: 36, y: 112 },
        kneeFront: { x: 92, y: 94 },
        footFront: { x: 108, y: 112 },
        weaponAngle: 12,
        bodyLean: 6,
        bodyShiftY: 6,
      };
    case 'flurry':
      return {
        head: { x: 88, y: 27 },
        headTilt: 11,
        neck: { x: 84, y: 41 },
        hip: { x: 72, y: 73 },
        shoulderBack: { x: 74, y: 44 },
        shoulderFront: { x: 91, y: 43 },
        elbowBack: { x: 96, y: 36 },
        handBack: { x: 110, y: 32 },
        elbowFront: { x: 108, y: 50 },
        handFront: { x: 123, y: 53 },
        kneeBack: { x: 54, y: 92 },
        footBack: { x: 41, y: 112 },
        kneeFront: { x: 92, y: 89 },
        footFront: { x: 107, y: 111 },
        weaponAngle: -16,
        bodyLean: 12,
        bodyShiftY: 0,
      };
    case 'palm':
      return {
        head: { x: 87, y: 29 },
        headTilt: 9,
        neck: { x: 82, y: 43 },
        hip: { x: 68, y: 75 },
        shoulderBack: { x: 72, y: 46 },
        shoulderFront: { x: 89, y: 44 },
        elbowBack: { x: 58, y: 58 },
        handBack: { x: 72, y: 65 },
        elbowFront: { x: 105, y: 44 },
        handFront: { x: 126, y: 45 },
        kneeBack: { x: 50, y: 94 },
        footBack: { x: 36, y: 112 },
        kneeFront: { x: 90, y: 90 },
        footFront: { x: 104, y: 112 },
        weaponAngle: 6,
        bodyLean: 11,
        bodyShiftY: 3,
      };
    case 'kick':
      return {
        head: { x: 68, y: 28 },
        headTilt: -8,
        neck: { x: 68, y: 42 },
        hip: { x: 72, y: 73 },
        shoulderBack: { x: 58, y: 44 },
        shoulderFront: { x: 78, y: 44 },
        elbowBack: { x: 46, y: 56 },
        handBack: { x: 40, y: 66 },
        elbowFront: { x: 92, y: 48 },
        handFront: { x: 102, y: 41 },
        kneeBack: { x: 64, y: 93 },
        footBack: { x: 58, y: 112 },
        kneeFront: { x: 97, y: 66 },
        footFront: { x: 128, y: 54 },
        weaponAngle: -28,
        bodyLean: -6,
        bodyShiftY: -2,
      };
    case 'charge':
      return {
        head: { x: 74, y: 31 },
        headTilt: 2,
        neck: { x: 73, y: 45 },
        hip: { x: 72, y: 77 },
        shoulderBack: { x: 63, y: 48 },
        shoulderFront: { x: 83, y: 48 },
        elbowBack: { x: 50, y: 62 },
        handBack: { x: 62, y: 69 },
        elbowFront: { x: 95, y: 60 },
        handFront: { x: 86, y: 69 },
        kneeBack: { x: 56, y: 94 },
        footBack: { x: 46, y: 112 },
        kneeFront: { x: 91, y: 94 },
        footFront: { x: 100, y: 112 },
        weaponAngle: -72,
        bodyLean: 2,
        bodyShiftY: 5,
      };
    case 'defend':
    case 'guard':
      return {
        head: { x: 75, y: 29 },
        headTilt: 3,
        neck: { x: 74, y: 43 },
        hip: { x: 71, y: 75 },
        shoulderBack: { x: 64, y: 46 },
        shoulderFront: { x: 83, y: 46 },
        elbowBack: { x: 60, y: 62 },
        handBack: { x: 78, y: 60 },
        elbowFront: { x: 96, y: 56 },
        handFront: { x: 102, y: 42 },
        kneeBack: { x: 54, y: 94 },
        footBack: { x: 43, y: 112 },
        kneeFront: { x: 90, y: 92 },
        footFront: { x: 99, y: 112 },
        weaponAngle: -62,
        bodyLean: 3,
        bodyShiftY: 2,
      };
    case 'dodge':
      return {
        head: { x: 55, y: 31 },
        headTilt: -14,
        neck: { x: 60, y: 45 },
        hip: { x: 68, y: 76 },
        shoulderBack: { x: 52, y: 47 },
        shoulderFront: { x: 70, y: 46 },
        elbowBack: { x: 38, y: 56 },
        handBack: { x: 31, y: 64 },
        elbowFront: { x: 83, y: 52 },
        handFront: { x: 92, y: 46 },
        kneeBack: { x: 52, y: 94 },
        footBack: { x: 40, y: 112 },
        kneeFront: { x: 86, y: 94 },
        footFront: { x: 94, y: 112 },
        weaponAngle: -42,
        bodyLean: -12,
        bodyShiftY: 2,
      };
    case 'hit':
      return {
        head: { x: 58, y: 33 },
        headTilt: -18,
        neck: { x: 63, y: 46 },
        hip: { x: 72, y: 77 },
        shoulderBack: { x: 55, y: 49 },
        shoulderFront: { x: 72, y: 48 },
        elbowBack: { x: 42, y: 40 },
        handBack: { x: 34, y: 34 },
        elbowFront: { x: 86, y: 58 },
        handFront: { x: 96, y: 68 },
        kneeBack: { x: 56, y: 94 },
        footBack: { x: 44, y: 112 },
        kneeFront: { x: 88, y: 95 },
        footFront: { x: 98, y: 112 },
        weaponAngle: 64,
        bodyLean: -14,
        bodyShiftY: 3,
      };
    case 'heal':
      return {
        head: { x: 74, y: 27 },
        headTilt: 0,
        neck: { x: 74, y: 41 },
        hip: { x: 74, y: 75 },
        shoulderBack: { x: 64, y: 45 },
        shoulderFront: { x: 84, y: 45 },
        elbowBack: { x: 54, y: 61 },
        handBack: { x: 69, y: 67 },
        elbowFront: { x: 94, y: 61 },
        handFront: { x: 79, y: 67 },
        kneeBack: { x: 58, y: 94 },
        footBack: { x: 49, y: 112 },
        kneeFront: { x: 90, y: 94 },
        footFront: { x: 99, y: 112 },
        weaponAngle: -85,
        bodyLean: 0,
        bodyShiftY: 0,
      };
    case 'defeated':
      return {
        head: { x: 66, y: 64 },
        headTilt: 18,
        neck: { x: 64, y: 75 },
        hip: { x: 56, y: 98 },
        shoulderBack: { x: 56, y: 78 },
        shoulderFront: { x: 72, y: 79 },
        elbowBack: { x: 46, y: 94 },
        handBack: { x: 44, y: 110 },
        elbowFront: { x: 82, y: 95 },
        handFront: { x: 86, y: 110 },
        kneeBack: { x: 42, y: 105 },
        footBack: { x: 26, y: 112 },
        kneeFront: { x: 74, y: 104 },
        footFront: { x: 64, y: 113 },
        weaponAngle: 88,
        bodyLean: 18,
        bodyShiftY: 0,
      };
    case 'idle':
    default:
      return {
        head: { x: 76, y: 27 },
        headTilt: 2,
        neck: { x: 75, y: 41 },
        hip: { x: 72, y: 74 },
        shoulderBack: { x: 65, y: 44 },
        shoulderFront: { x: 85, y: 44 },
        elbowBack: { x: 54, y: 58 },
        handBack: { x: 64, y: 67 },
        elbowFront: { x: 97, y: 54 },
        handFront: { x: 109, y: 48 },
        kneeBack: { x: 56, y: 93 },
        footBack: { x: 44, y: 112 },
        kneeFront: { x: 89, y: 92 },
        footFront: { x: 99, y: 112 },
        weaponAngle: -32,
        bodyLean: 4,
        bodyShiftY: 0,
      };
  }
}

function renderWeapon(
  weaponType: WeaponType,
  hand: Pt,
  angle: number,
  accent: string,
  uid: string,
) {
  if (weaponType === 'unarmed') {
    return null;
  }

  return (
    <g
      transform={`translate(${hand.x}, ${hand.y}) rotate(${angle})`}
      className="fighter-weapon"
    >
      {weaponType === 'sword' && (
        <>
          {/* 剑柄与飘动剑穗 */}
          <path
            d="M -11 0 L -2 0"
            stroke="#3a2f27"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M -11 0 Q -18 5 -22 10 Q -16 8 -12 3 Z"
            fill={accent}
            opacity="0.9"
          />
          {/* 护手 */}
          <path
            d="M -1 -5.5 L 1 -5.5 L 2 5.5 L -2 5.5 Z"
            fill="#9c7a3c"
          />
          {/* 双刃修长收尖剑锋 */}
          <path
            d="M 1 -3.2 L 42 -2.2 L 50 0 L 42 2.2 L 1 3.2 Z"
            fill={`url(#${uid}-steel)`}
            stroke="#2b2622"
            strokeWidth="0.9"
          />
          {/* 剑脊冷光线 */}
          <line x1="3" y1="0" x2="46" y2="0" stroke="#ffffff" strokeWidth="0.9" opacity="0.7" />
        </>
      )}

      {weaponType === 'blade' && (
        <>
          {/* 刀环与刀柄 */}
          <circle cx="-13" cy="0" r="3" fill="none" stroke="#9c7a3c" strokeWidth="1.8" />
          <line x1="-10" y1="0" x2="-1" y2="0" stroke="#3a2f27" strokeWidth="3.4" strokeLinecap="round" />
          <rect x="-2" y="-5" width="3.5" height="10" rx="1" fill="#9c7a3c" />
          {/* 柳叶弧刃大刀 */}
          <path
            d="M 1 -2.5 Q 24 -4.5 46 -7 L 48 -2.5 Q 32 7 1 3.5 Z"
            fill={`url(#${uid}-steel)`}
            stroke="#2b2622"
            strokeWidth="0.9"
          />
          <path
            d="M 4 1.6 Q 28 3.6 45 -3"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1"
            opacity="0.65"
          />
        </>
      )}

      {weaponType === 'staff' && (
        <>
          {/* 沉木齐眉长棍 + 双头铜箍 */}
          <rect
            x="-26"
            y="-2.4"
            width="76"
            height="4.8"
            rx="2.4"
            fill="#5e4028"
            stroke="#221912"
            strokeWidth="0.8"
          />
          <rect x="-23" y="-2.7" width="4" height="5.4" rx="0.8" fill="#c29a53" />
          <rect x="43" y="-2.7" width="4" height="5.4" rx="0.8" fill="#c29a53" />
          <line x1="-17" y1="-1" x2="40" y2="-1" stroke="#b68a63" strokeWidth="0.8" opacity="0.55" />
        </>
      )}

      {weaponType === 'spear' && (
        <>
          {/* 长枪杆 */}
          <line x1="-26" y1="0" x2="42" y2="0" stroke="#533722" strokeWidth="3.4" strokeLinecap="round" />
          {/* 飞扬红缨 */}
          <path
            d="M 40 0 Q 34 6 27 9 Q 35 5 39 1 Z"
            fill={accent}
          />
          <path
            d="M 40 0 Q 35 -5 29 -7 Q 36 -3 40 -1 Z"
            fill={accent}
            opacity="0.8"
          />
          {/* 菱形锐利枪头 */}
          <path
            d="M 40 -2 L 45 -5 L 60 0 L 45 5 L 40 2 Z"
            fill={`url(#${uid}-steel)`}
            stroke="#2b2622"
            strokeWidth="0.9"
          />
        </>
      )}
    </g>
  );
}

function renderActionVfx(
  pose: StickPose,
  joints: FighterJoints,
  accent: string,
  interrupted: boolean,
  isCrit: boolean,
  uid: string,
) {
  const { handFront, footFront, head } = joints;
  switch (pose) {
    case 'slash':
      return (
        <g className="fighter-vfx">
          <path
            d="M 76 -4 Q 146 22 132 94 Q 134 38 76 6 Z"
            fill={`url(#${uid}-crimson)`}
            opacity="0.72"
          />
          <path
            d="M 88 2 Q 152 28 138 86"
            fill="none"
            stroke="#ffffff"
            strokeWidth={isCrit ? 2.4 : 1.6}
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="144" cy="40" r="2.2" fill={accent} />
          <circle cx="140" cy="68" r="1.5" fill="#1e1916" />
        </g>
      );
    case 'thrust':
      return (
        <g className="fighter-vfx">
          <path
            d={`M ${handFront.x - 10} ${handFront.y - 6} L ${handFront.x + 56} ${handFront.y} L ${handFront.x - 10} ${handFront.y + 6} Z`}
            fill={`url(#${uid}-crimson)`}
            opacity="0.6"
          />
          <line
            x1={handFront.x - 4}
            y1={handFront.y}
            x2={handFront.x + 62}
            y2={handFront.y}
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <ellipse
            cx={handFront.x + 22}
            cy={handFront.y}
            rx="4"
            ry="13"
            fill="none"
            stroke={accent}
            strokeWidth="1.6"
            opacity="0.75"
          />
        </g>
      );
    case 'heavy':
      return (
        <g className="fighter-vfx">
          <path
            d="M 74 -8 Q 144 12 150 96 Q 130 28 74 4 Z"
            fill={`url(#${uid}-crimson)`}
            opacity="0.78"
          />
          <path
            d="M 118 106 L 144 96 L 136 112 L 158 104"
            fill="none"
            stroke="#9c7a3c"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {interrupted && (
            <circle
              cx="132"
              cy="62"
              r="18"
              fill="none"
              stroke="#d97706"
              strokeWidth="2.4"
              strokeDasharray="6 4"
            />
          )}
        </g>
      );
    case 'sweep':
      return (
        <g className="fighter-vfx">
          <path
            d="M 38 66 Q 108 92 154 62 Q 112 78 44 58 Z"
            fill={`url(#${uid}-crimson)`}
            opacity="0.72"
          />
          <path
            d="M 52 70 Q 112 86 156 60"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.6"
            opacity="0.8"
          />
        </g>
      );
    case 'flurry':
      return (
        <g className="fighter-vfx">
          <path d="M 96 18 L 154 44" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M 94 46 L 158 46" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 96 72 L 152 48" stroke="#1f1a17" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 106 24 L 148 70" stroke={accent} strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
        </g>
      );
    case 'palm':
      return (
        <g className="fighter-vfx">
          <path
            d={`M ${handFront.x + 2} ${handFront.y - 12} Q ${handFront.x + 28} ${handFront.y} ${handFront.x + 2} ${handFront.y + 12} Q ${handFront.x + 14} ${handFront.y} ${handFront.x + 2} ${handFront.y - 12} Z`}
            fill={accent}
            opacity="0.72"
          />
          <ellipse
            cx={handFront.x + 12}
            cy={handFront.y}
            rx="5"
            ry="15"
            fill="none"
            stroke="#1f1a17"
            strokeWidth="1.4"
            opacity="0.6"
          />
        </g>
      );
    case 'kick':
      return (
        <g className="fighter-vfx">
          <path
            d={`M ${footFront.x - 24} ${footFront.y + 18} Q ${footFront.x + 16} ${footFront.y + 6} ${footFront.x + 14} ${footFront.y - 14} Q ${footFront.x + 4} ${footFront.y + 4} ${footFront.x - 24} ${footFront.y + 18} Z`}
            fill={accent}
            opacity="0.75"
          />
          <path
            d={`M ${footFront.x - 16} ${footFront.y + 14} Q ${footFront.x + 12} ${footFront.y + 2} ${footFront.x + 16} ${footFront.y - 12}`}
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </g>
      );
    case 'charge':
      return (
        <g className="fighter-vfx fighter-charge-fx">
          <ellipse
            cx={joints.hip.x}
            cy={joints.hip.y - 10}
            rx="30"
            ry="44"
            fill="none"
            stroke="#d49328"
            strokeWidth="2"
            strokeDasharray="10 6"
            opacity="0.85"
          />
          <ellipse
            cx={joints.hip.x}
            cy={joints.hip.y - 8}
            rx="22"
            ry="32"
            fill="none"
            stroke={accent}
            strokeWidth="1.6"
            strokeDasharray="6 6"
            opacity="0.8"
          />
          <circle cx={joints.hip.x - 22} cy={46} r="2.2" fill="#d49328" />
          <circle cx={joints.hip.x + 24} cy={38} r="2" fill={accent} />
          <circle cx={joints.hip.x + 16} cy={22} r="1.8" fill="#d49328" />
        </g>
      );
    case 'defend':
    case 'guard':
      return (
        <g className="fighter-vfx">
          <path
            d="M 108 18 Q 130 56 108 98"
            fill="none"
            stroke="#9c7a3c"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path
            d="M 114 26 Q 134 56 114 90"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            opacity="0.65"
          />
        </g>
      );
    case 'dodge':
      return (
        <g className="fighter-vfx" opacity="0.72">
          <line x1="88" y1="30" x2="122" y2="30" stroke="#2b5c8f" strokeWidth="1.8" strokeDasharray="7 4" />
          <line x1="82" y1="54" x2="120" y2="54" stroke="#2b5c8f" strokeWidth="1.8" strokeDasharray="9 4" />
          <line x1="90" y1="80" x2="124" y2="80" stroke="#2b5c8f" strokeWidth="1.5" strokeDasharray="5 4" />
        </g>
      );
    case 'hit':
      return (
        <g className="fighter-vfx">
          <path
            d={`M ${head.x + 22} 36 L ${head.x + 30} 46 L ${head.x + 42} 44 L ${head.x + 32} 54 L ${head.x + 38} 66 L ${head.x + 24} 58 L ${head.x + 14} 66 L ${head.x + 18} 54 L ${head.x + 8} 44 L ${head.x + 20} 46 Z`}
            fill="#d93829"
            opacity="0.88"
          />
        </g>
      );
    case 'heal':
      return (
        <g className="fighter-vfx">
          <path
            d="M 48 86 Q 42 54 56 30"
            fill="none"
            stroke="#2f6f4e"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <path
            d="M 98 86 Q 106 52 92 26"
            fill="none"
            stroke="#2f6f4e"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <circle cx="56" cy="24" r="2.4" fill="#2f6f4e" />
          <circle cx="94" cy="22" r="2" fill="#2f6f4e" />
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
  accentColor = 'var(--accent, #a8322d)',
  label,
  interrupted = false,
  isCrit = false,
}: StickFighterSvgProps) {
  const j = resolveJoints(pose);
  const flipTransform = facing === 'left' ? 'translate(148 0) scale(-1 1)' : undefined;
  const uid = `sf-${facing}`;
  const isActionBlur =
    pose === 'flurry' || pose === 'dodge' || pose === 'thrust';

  const headbandWave =
    pose === 'slash' || pose === 'thrust' || pose === 'flurry' || pose === 'kick'
      ? `M ${j.head.x - 10} ${j.head.y - 6} Q ${j.head.x - 28} ${j.head.y - 16} ${j.head.x - 42} ${j.head.y - 8} Q ${j.head.x - 26} ${j.head.y - 7} ${j.head.x - 10} ${j.head.y - 1} Z`
      : `M ${j.head.x - 10} ${j.head.y - 5} Q ${j.head.x - 24} ${j.head.y - 8} ${j.head.x - 32} ${j.head.y + 4} Q ${j.head.x - 22} ${j.head.y - 1} ${j.head.x - 10} ${j.head.y} Z`;

  return (
    <svg
      className={`stick-fighter-svg stick-pose-${pose}${interrupted ? ' stick-pose-interrupted' : ''}`}
      viewBox="-12 -8 188 148"
      overflow="visible"
      role="img"
      aria-label={label ?? '水墨武者'}
      data-weapon={weaponType}
      data-pose={pose}
      data-style="tapered-ink"
    >
      <defs>
        <linearGradient id={`${uid}-ink`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pose === 'hit' ? 'var(--accent, #52221e)' : 'var(--ink, #181513)'} />
          <stop offset="100%" stopColor={pose === 'hit' ? 'var(--accent, #7a2c24)' : 'var(--ink-light, #352e29)'} />
        </linearGradient>
        <linearGradient id={`${uid}-steel`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#9aa3ac" />
          <stop offset="55%" stopColor="#dde3e8" />
          <stop offset="100%" stopColor="#f8fafc" />
        </linearGradient>
        <linearGradient id={`${uid}-crimson`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.9" />
          <stop offset="65%" stopColor={accentColor} stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g transform={flipTransform}>
        {/* 地面水墨影 */}
        <ellipse
          cx={j.hip.x + 2}
          cy="114"
          rx={pose === 'defeated' ? 38 : 28}
          ry="5.2"
          fill="rgba(31, 26, 22, 0.22)"
        />

        {/* 高速残影（闪避 / 乱影 / 疾刺） */}
        {isActionBlur && (
          <g transform="translate(-14, 2)" opacity="0.22">
            <circle cx={j.head.x} cy={j.head.y} r="12.5" fill="#1f1a17" />
            <path d={sculptedTorsoPath(j.neck, j.hip, 11.5, 7.2)} fill="#1f1a17" />
            <path d={taperedLimbPath(j.hip, j.kneeBack, 5.8, 3.6)} fill="#1f1a17" />
            <path d={taperedLimbPath(j.kneeBack, j.footBack, 4, 1.3)} fill="#1f1a17" />
          </g>
        )}

        <g className="fighter-body-group">
          {/* 后侧肢体（营造前后景深） */}
          <g opacity="0.86">
            <path d={taperedLimbPath(j.shoulderBack, j.elbowBack, 4.8, 3.2)} fill={`url(#${uid}-ink)`} />
            <path d={taperedLimbPath(j.elbowBack, j.handBack, 3.4, 1.3)} fill={`url(#${uid}-ink)`} />
            <path d={taperedLimbPath(j.hip, j.kneeBack, 6.2, 4)} fill={`url(#${uid}-ink)`} />
            <path d={taperedLimbPath(j.kneeBack, j.footBack, 4.3, 1.4)} fill={`url(#${uid}-ink)`} />
          </g>

          {/* 圆润敦实的躯干（核心圆体识别特征） */}
          <path
            d={sculptedTorsoPath(j.neck, j.hip, 12.2, 7.6)}
            fill={`url(#${uid}-ink)`}
          />
          {/* 腰束微光带 */}
          <path
            d={`M ${(j.hip.x - 7).toFixed(1)} ${(j.hip.y - 6).toFixed(1)} Q ${j.hip.x} ${(j.hip.y - 3).toFixed(1)} ${(j.hip.x + 8).toFixed(1)} ${(j.hip.y - 6).toFixed(1)}`}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* 头部（圆润头部 + 尖锐飞扬发带） */}
          <path d={headbandWave} fill={accentColor} />
          <circle
            cx={j.head.x}
            cy={j.head.y}
            r="13.5"
            fill={`url(#${uid}-ink)`}
          />
          {/* 头部受光墨韵高光 */}
          <path
            d={`M ${(j.head.x - 5).toFixed(1)} ${(j.head.y - 8).toFixed(1)} Q ${(j.head.x + 2).toFixed(1)} ${(j.head.y - 11).toFixed(1)} ${(j.head.x + 7).toFixed(1)} ${(j.head.y - 6).toFixed(1)}`}
            fill="none"
            stroke="rgba(255,250,240,0.22)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* 前侧主攻肢体（关节饱满 → 手尖/足尖锐利收锋） */}
          <path d={taperedLimbPath(j.hip, j.kneeFront, 6.6, 4.2)} fill={`url(#${uid}-ink)`} />
          <path d={taperedLimbPath(j.kneeFront, j.footFront, 4.5, 1.4)} fill={`url(#${uid}-ink)`} />

          {/* 兵刃挂载于前手尖 */}
          {renderWeapon(weaponType, j.handFront, j.weaponAngle, accentColor, uid)}

          <path d={taperedLimbPath(j.shoulderFront, j.elbowFront, 5.2, 3.5)} fill={`url(#${uid}-ink)`} />
          <path d={taperedLimbPath(j.elbowFront, j.handFront, 3.7, 1.5)} fill={`url(#${uid}-ink)`} />
        </g>

        {/* 招式剑气 / 掌风 / 破招特效 */}
        {renderActionVfx(pose, j, accentColor, interrupted, isCrit, uid)}
      </g>
    </svg>
  );
}
