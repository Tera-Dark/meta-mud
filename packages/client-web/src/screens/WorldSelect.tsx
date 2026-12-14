import { useRef, useState } from 'react';
import type { WorldBundle } from '@mud/engine-core';
import { WorldErrors } from '../components/WorldErrors';
import type { BuiltinWorld } from '../worlds/builtinWorlds';

export interface CustomWorldEntry {
  projectId: string;
  bundle: WorldBundle;
}

export interface WorldSelectProps {
  worlds: BuiltinWorld[];
  customWorlds?: CustomWorldEntry[];
  onPick(bundle: WorldBundle): void;
  onOpenStudio?(projectId?: string): void;
}

type CarouselSlide =
  | {
      kind: 'world';
      key: string;
      bundle: WorldBundle;
      isCustom?: boolean;
      projectId?: string;
    }
  | { kind: 'workshop'; key: string };

export function WorldSelect({
  worlds,
  customWorlds = [],
  onPick,
  onOpenStudio,
}: WorldSelectProps) {
  const brokenWorlds = worlds.filter((w) => !w.result.ok);
  const validWorlds = worlds.filter((w) => w.result.ok);

  const slides: CarouselSlide[] = [
    ...customWorlds.map((cw) => ({
      kind: 'world' as const,
      key: `custom:${cw.projectId}`,
      bundle: cw.bundle,
      isCustom: true,
      projectId: cw.projectId,
    })),
    ...validWorlds.map((w) => {
      if (!w.result.ok) {
        throw new Error('不可达分支');
      }
      return {
        kind: 'world' as const,
        key: w.folder,
        bundle: w.result.bundle,
      };
    }),
  ];

  if (slides.length > 0) {
    slides.push({ kind: 'workshop', key: '__workshop__' });
  }

  const [activeIndex, setActiveIndex] = useState(0);
  const [workshopGuideOpen, setWorkshopGuideOpen] = useState(false);
  const dragStartX = useRef<number | null>(null);

  const safeIndex =
    slides.length > 0 ? Math.min(activeIndex, slides.length - 1) : 0;

  function goPrev() {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }

  function goNext() {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % slides.length);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartX.current = e.clientX;
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (dx <= -48) {
      goNext();
    } else if (dx >= 48) {
      goPrev();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  }

  const activeSlide = slides[safeIndex];
  const prevSlide =
    slides.length > 1
      ? slides[(safeIndex - 1 + slides.length) % slides.length]
      : undefined;
  const nextSlide =
    slides.length > 1 ? slides[(safeIndex + 1) % slides.length] : undefined;

  return (
    <main
      className="screen world-select-screen"
      aria-label="世界选择"
      onKeyDown={handleKeyDown}
    >
      <header className="screen-header">
        <div className="screen-header-top">
          <div>
            <div className="screen-header-accent">
              <span className="seal-mark">元MUD</span>
              <h1 className="screen-title">择界而入</h1>
            </div>
            <p className="screen-subtitle">
              左右划动或点击切换文字天地，择一方江湖启程。
            </p>
          </div>
          {onOpenStudio && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onOpenStudio()}
            >
              创世工坊
            </button>
          )}
        </div>
      </header>

      {brokenWorlds.length > 0 && (
        <section className="world-error-section" aria-label="异常世界包">
          {brokenWorlds.map((world) => {
            if (world.result.ok) return null;
            return (
              <article
                key={world.folder}
                className="world-card world-card-error"
              >
                <div className="world-error-head">
                  <span className="world-folder-name">{world.folder}</span>
                  <span className="world-error-badge">世界包有错误</span>
                </div>
                <WorldErrors errors={world.result.errors} />
              </article>
            );
          })}
        </section>
      )}

      {slides.length === 0 ? (
        brokenWorlds.length === 0 ? (
          <p className="empty-notice">暂无可用世界包</p>
        ) : null
      ) : (
        <section
          className="world-carousel"
          aria-label="世界卡片轮播"
          tabIndex={0}
        >
          <div
            className="world-carousel-stage"
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
          >
            <button
              type="button"
              className="world-nav-arrow world-nav-prev"
              aria-label="上一张世界卡片"
              disabled={slides.length <= 1}
              onClick={goPrev}
            >
              ‹
            </button>

            <div className="world-deck-track">
              {prevSlide && (
                <button
                  type="button"
                  className="world-peek-card world-peek-left"
                  aria-label={`切换到 ${
                    prevSlide.kind === 'world'
                      ? prevSlide.bundle.manifest.name
                      : '创世工坊'
                  }`}
                  onClick={goPrev}
                >
                  <span className="world-peek-tag">上一卷</span>
                  <strong className="world-peek-title">
                    {prevSlide.kind === 'world'
                      ? prevSlide.bundle.manifest.name
                      : '创世工坊'}
                  </strong>
                </button>
              )}

              {activeSlide && activeSlide.kind === 'world' && (
                <article
                  key={activeSlide.key}
                  className="world-card world-card-featured"
                  aria-label={`${activeSlide.bundle.manifest.name} 世界卡片`}
                >
                  <div
                    className="world-card-banner"
                    style={{
                      backgroundColor:
                        activeSlide.bundle.manifest.theme?.colors?.accent ??
                        '#a8322d',
                    }}
                  >
                    <span className="world-banner-badge">
                      {activeSlide.isCustom ? '本地自建' : '内置剧本'}
                    </span>
                    <span className="world-banner-ver">
                      v{activeSlide.bundle.manifest.version}
                    </span>
                  </div>

                  <div className="world-card-body">
                    <h2 className="world-card-title">
                      {activeSlide.bundle.manifest.name}
                    </h2>
                    {activeSlide.bundle.manifest.description && (
                      <p className="world-card-desc">
                        {activeSlide.bundle.manifest.description}
                      </p>
                    )}

                    <div className="world-stat-chips">
                      <span className="world-stat-chip">
                        {Object.keys(activeSlide.bundle.rooms).length} 处场景
                      </span>
                      <span className="world-stat-chip">
                        {Object.keys(activeSlide.bundle.items).length} 件器物
                      </span>
                      <span className="world-stat-chip">
                        {Object.keys(activeSlide.bundle.skills ?? {}).length}{' '}
                        门武学
                      </span>
                      <span className="world-stat-chip">
                        {Object.keys(activeSlide.bundle.npcs).length} 位人物
                      </span>
                    </div>

                    <div className="world-card-actions-stack">
                      <button
                        type="button"
                        className="btn btn-primary world-enter-btn"
                        onClick={() => onPick(activeSlide.bundle)}
                      >
                        <span>踏入「{activeSlide.bundle.manifest.name}」</span>
                        <span className="world-enter-badge" aria-hidden="true">
                          入界
                        </span>
                      </button>
                      {activeSlide.isCustom &&
                        activeSlide.projectId &&
                        onOpenStudio && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onOpenStudio(activeSlide.projectId)}
                          >
                            在工坊继续编辑
                          </button>
                        )}
                    </div>
                  </div>
                </article>
              )}

              {activeSlide && activeSlide.kind === 'workshop' && (
                <article
                  key={activeSlide.key}
                  className="world-card world-card-featured world-card-workshop"
                  aria-label="创世工坊卡片"
                >
                  <div className="world-card-banner world-banner-workshop">
                    <span className="world-banner-badge">元MUD 扩展</span>
                    <span className="world-banner-ver">自定义世界</span>
                  </div>
                  <div className="world-card-body">
                    <h2 className="world-card-title">创世工坊 · 自建文字江湖</h2>
                    <p className="world-card-desc">
                      元MUD 采用声明式世界包架构。只需按模板编写地图、人物、物品、武学与事件
                      YAML，无需修改引擎代码即可在此轮播卡槽中加载你的全新文字世界。
                    </p>
                    <div className="world-stat-chips">
                      <span className="world-stat-chip">热加载校验</span>
                      <span className="world-stat-chip">武学与门派可定制</span>
                      <span className="world-stat-chip">人物日程与机关谜题</span>
                    </div>

                    {onOpenStudio && (
                      <button
                        type="button"
                        className="btn btn-primary world-enter-btn"
                        onClick={() => onOpenStudio()}
                      >
                        <span>进入网页创世工坊</span>
                        <span className="world-enter-badge" aria-hidden="true">
                          创作
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn world-enter-btn"
                      onClick={() => setWorkshopGuideOpen((v) => !v)}
                    >
                      <span>
                        {workshopGuideOpen ? '收起世界包结构' : '查看创作目录结构'}
                      </span>
                      <span className="world-enter-badge">说明</span>
                    </button>

                    {workshopGuideOpen && (
                      <pre className="world-workshop-tree">
                        {`worlds/<你的世界名>/\n├── world.yaml     # 世界名、属性公式、武学槽与术语\n├── maps/*.yaml    # 区域、八方向房间、机关与谜题\n├── items/*.yaml   # 兵器模板、秘籍、药丸与信物\n├── npcs/*.yaml    # 人物日程、商铺、好感赠礼与招式\n├── skills/*.yaml  # 门派/兵器/轻功/内功与绝招\n└── quests/*.yaml  # 多阶段任务、对话树与线索`}
                      </pre>
                    )}
                  </div>
                </article>
              )}

              {nextSlide && (
                <button
                  type="button"
                  className="world-peek-card world-peek-right"
                  aria-label={`切换到 ${
                    nextSlide.kind === 'world'
                      ? nextSlide.bundle.manifest.name
                      : '创世工坊'
                  }`}
                  onClick={goNext}
                >
                  <span className="world-peek-tag">下一卷</span>
                  <strong className="world-peek-title">
                    {nextSlide.kind === 'world'
                      ? nextSlide.bundle.manifest.name
                      : '创世工坊'}
                  </strong>
                </button>
              )}
            </div>

            <button
              type="button"
              className="world-nav-arrow world-nav-next"
              aria-label="下一张世界卡片"
              disabled={slides.length <= 1}
              onClick={goNext}
            >
              ›
            </button>
          </div>

          <div className="world-carousel-footer">
            <div className="world-dots" role="tablist" aria-label="世界卡片页码">
              {slides.map((slide, idx) => {
                const title =
                  slide.kind === 'world'
                    ? slide.bundle.manifest.name
                    : '创世工坊';
                return (
                  <button
                    key={slide.key}
                    type="button"
                    role="tab"
                    aria-selected={idx === safeIndex}
                    aria-label={`选择第 ${idx + 1} 张世界卡片：${title}`}
                    className={
                      idx === safeIndex
                        ? 'world-dot world-dot-active'
                        : 'world-dot'
                    }
                    onClick={() => setActiveIndex(idx)}
                  />
                );
              })}
            </div>
            <span className="world-carousel-counter">
              {safeIndex + 1} / {slides.length}
            </span>
          </div>
        </section>
      )}
    </main>
  );
}
