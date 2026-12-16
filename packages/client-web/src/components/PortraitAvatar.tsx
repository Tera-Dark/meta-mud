import type { PortraitPresetId } from '@mud/engine-core';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface PortraitAvatarProps {
  preset: PortraitPresetId;
  image?: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  accentColor?: string;
  badge?: string;
  locked?: boolean;
  className?: string;
}

const PRESET_IMAGE_MAP: Record<PortraitPresetId, string> = {
  male_01: 'assets/portraits/male_01.webp',
  male_02: 'assets/portraits/male_02.webp',
  male_03: 'assets/portraits/male_03.webp',
  male_04: 'assets/portraits/male_04.webp',
  male_05: 'assets/portraits/male_05.webp',
  male_06: 'assets/portraits/male_06.webp',
  male_07: 'assets/portraits/male_07.webp',
  male_08: 'assets/portraits/male_08.webp',
  male_09: 'assets/portraits/male_09.webp',
  male_10: 'assets/portraits/male_10.webp',
  female_01: 'assets/portraits/female_01.webp',
  female_02: 'assets/portraits/female_02.webp',
  female_03: 'assets/portraits/female_03.webp',
  female_04: 'assets/portraits/female_04.webp',
  female_05: 'assets/portraits/female_05.webp',
  female_06: 'assets/portraits/female_06.webp',
  female_07: 'assets/portraits/female_07.webp',
  female_08: 'assets/portraits/female_08.webp',
  female_09: 'assets/portraits/female_09.webp',
  female_10: 'assets/portraits/female_10.webp',
  special_songfeng_heir: 'assets/portraits/special_songfeng_heir.webp',
  special_grandmaster: 'assets/portraits/special_grandmaster.webp',
  special_underworld: 'assets/portraits/special_underworld.webp',
  special_temple_zen: 'assets/portraits/special_temple_zen.webp',
  special_frost_sword: 'assets/portraits/special_frost_sword.webp',
  special_event_star: 'assets/portraits/special_event_star.webp',
  // 兼容旧世界包的经典 preset 映射
  wanderer_m: 'assets/portraits/male_06.webp',
  wanderer_f: 'assets/portraits/female_06.webp',
  scholar: 'assets/portraits/male_08.webp',
  blade_rogue: 'assets/portraits/male_04.webp',
  songfeng_heir: 'assets/portraits/special_songfeng_heir.webp',
  grandmaster: 'assets/portraits/special_grandmaster.webp',
  underworld_walker: 'assets/portraits/special_underworld.webp',
  cyber_runner: 'assets/portraits/male_09.webp',
  arcane_sage: 'assets/portraits/special_event_star.webp',
};

export function resolvePortraitSrc(
  preset: PortraitPresetId,
  customImage?: string,
): string {
  const rel =
    customImage ??
    PRESET_IMAGE_MAP[preset] ??
    'assets/portraits/male_06.webp';
  return resolveAssetUrl(rel);
}

/**
 * 精细水墨立绘头像组件：使用本地静态 WebP 立绘，彻底替代程序几何 SVG 简笔，兼容多尺寸与锁定遮罩。
 */
export function PortraitAvatar({
  preset,
  image,
  name = '人物容貌',
  size = 'md',
  accentColor,
  badge,
  locked = false,
  className,
}: PortraitAvatarProps) {
  const frameColor = accentColor ?? 'var(--gold)';
  const src = resolvePortraitSrc(preset, image);

  return (
    <span
      className={[
        'portrait-avatar',
        `portrait-avatar-${size}`,
        locked ? 'portrait-avatar-locked' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ borderColor: locked ? undefined : frameColor }}
      title={name}
    >
      <img
        src={src}
        alt={name}
        className="portrait-avatar-img"
        loading="lazy"
        decoding="async"
      />

      {badge && !locked && (
        <span
          className="portrait-avatar-badge"
          style={{ backgroundColor: frameColor }}
        >
          {badge}
        </span>
      )}
      {locked && (
        <span className="portrait-avatar-lock" aria-hidden="true">
          锁
        </span>
      )}
    </span>
  );
}
