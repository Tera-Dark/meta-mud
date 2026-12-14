import { useState } from 'react';
import type { ClueView } from '@mud/engine-core';

export interface CluesPageProps {
  clues: ClueView;
  title?: string;
}

export function CluesPage({ clues, title = '线索' }: CluesPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');

  const categories = Array.from(
    new Set(
      clues.clues
        .map((c) => c.category ?? '未分类')
        .filter((cat) => cat.length > 0),
    ),
  );

  const activeCategory =
    selectedCategory === '全部' || categories.includes(selectedCategory)
      ? selectedCategory
      : '全部';

  const visibleClues =
    activeCategory === '全部'
      ? clues.clues
      : clues.clues.filter(
          (c) => (c.category ?? '未分类') === activeCategory,
        );

  return (
    <section className="panel-scroll" aria-label={title}>
      <div className="panel-section">
        <div className="clue-page-head">
          <h2 className="panel-heading">{title}笔记（{clues.clues.length}）</h2>
        </div>

        {clues.clues.length === 0 ? (
          <p className="empty-hint">
            线索本暂为空白。搜寻场景、查看古碑物件或与路人交谈可记下重要发现。
          </p>
        ) : (
          <>
            {categories.length > 1 && (
              <div className="clue-filter-row" role="group" aria-label="线索分类筛选">
                {['全部', ...categories].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={
                      activeCategory === cat
                        ? 'btn btn-sm btn-primary'
                        : 'btn btn-sm'
                    }
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            <div className="clue-card-list">
              {visibleClues.map((clue) => (
                <article key={clue.id} className="clue-card" aria-label={clue.title}>
                  <div className="clue-card-head">
                    <h3 className="clue-card-title">{clue.title}</h3>
                    {clue.category && (
                      <span className="clue-category-tag">{clue.category}</span>
                    )}
                  </div>
                  <p className="entity-card-desc">{clue.content}</p>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
