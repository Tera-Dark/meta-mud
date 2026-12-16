import type { BackdropDef, BackdropKind } from '@mud/engine-core';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface SceneBackdropProps {
  backdrop?: BackdropDef;
}

const BACKDROP_IMAGE_MAP: Record<BackdropKind, string> = {
  town_square: 'assets/backdrops/town_square.webp',
  inn_lantern: 'assets/backdrops/inn_lantern.webp',
  forge_ember: 'assets/backdrops/forge_ember.webp',
  bamboo_mist: 'assets/backdrops/bamboo_mist.webp',
  well_courtyard: 'assets/backdrops/well_courtyard.webp',
  cellar_vault: 'assets/backdrops/cellar_vault.webp',
  city_gate: 'assets/backdrops/city_gate.webp',
  medicine_hall: 'assets/backdrops/medicine_hall.webp',
  tea_pavilion: 'assets/backdrops/tea_pavilion.webp',
  street_market: 'assets/backdrops/street_market.webp',
  mountain_arena: 'assets/backdrops/mountain_arena.webp',
  cyber_skyline: 'assets/backdrops/mystic_realm.webp',
  mystic_realm: 'assets/backdrops/mystic_realm.webp',
  ancient_temple: 'assets/backdrops/ancient_temple.webp',
  sword_tomb: 'assets/backdrops/sword_tomb.webp',
  mine_cavern: 'assets/backdrops/mine_cavern.webp',
};

export function resolveBackdropSrc(backdrop: BackdropDef): string {
  const rel =
    backdrop.image ??
    BACKDROP_IMAGE_MAP[backdrop.kind] ??
    'assets/backdrops/town_square.webp';
  return resolveAssetUrl(rel);
}

/**
 * 场景卡片底层虚化水墨背景图：采用高柔焦、低饱和与左淡右显渐变遮罩，衬托场景氛围且绝不干扰文字阅读。
 */
export function SceneBackdrop({ backdrop }: SceneBackdropProps) {
  if (!backdrop) {
    return null;
  }
  const intensity = backdrop.intensity ?? 0.55;
  const opacity = Math.min(0.46, Math.max(0.22, intensity * 0.56));
  const src = resolveBackdropSrc(backdrop);

  return (
    <div
      key={backdrop.kind}
      className="scene-backdrop"
      style={{ opacity }}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        className="scene-backdrop-img"
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
