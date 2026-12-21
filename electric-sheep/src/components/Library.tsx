import { Score, ScoreTitle, Fx, FxTitle } from './Score'
import { useState } from 'react'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutGrid,
  AudioLines,
  Sparkles,
  Plus,
  Trash2,
} from 'lucide-react'
import { thumbOf } from '../scenes'
import type { Studio } from '../Studio'
export function Library({ studio: s }: { studio: Studio }) {
  const [filter, tab] = useState(0)
  const [page, go] = useState(0)
  const [removing, confirm] = useState('')
  const items =
    filter === 0
      ? s.library
      : filter === 1
        ? s.library.filter((i) => s.set.favorites.includes(i.id))
        : s.set.saved
  const count = Math.max(1, Math.ceil(items.length / 6))
  const n = Math.min(count - 1, page)
  const side = s.set.side
  return (
    <section className="panel library" data-nosnippet="">
      <div className="section-heading">
        <div className="dock-tabs">
          <button aria-pressed={s.dock === 'scenes'} onClick={() => s.switchDock('scenes')}>
            <LayoutGrid />
            Scenes
          </button>
          <button aria-pressed={s.dock === 'score'} onClick={() => s.switchDock('score')}>
            <AudioLines />
            Score
          </button>
          <button aria-pressed={s.dock === 'fx'} onClick={() => s.switchDock('fx')}>
            <Sparkles />
            Master FX
          </button>
        </div>
        {s.dock === 'score' ? (
          <ScoreTitle studio={s} />
        ) : s.dock === 'fx' ? (
          <FxTitle studio={s} />
        ) : (
          <>
            <nav>
              {['All', 'Favorites', 'Saved'].map((label, i) => (
                <button
                  onClick={() => {
                    tab(i)
                    go(0)
                  }}
                  className={i === filter ? 'active' : ''}
                  key={label}
                >
                  {i === 1 ? <Heart /> : i === 2 ? <Bookmark /> : null}
                  {label}
                </button>
              ))}
            </nav>
            <button className="add-media" title="Import local media" onClick={() => s.open('media')}>
              <Plus />
              Media
            </button>
            <div className="pages">
              <button
                disabled={count === 1}
                onClick={() => go((n + count - 1) % count)}
                aria-label="Previous scenes"
              >
                <ChevronLeft />
              </button>
              <span>
                {n + 1} / {count}
              </span>
              <button disabled={count === 1} onClick={() => go((n + 1) % count)} aria-label="More scenes">
                <ChevronRight />
              </button>
            </div>
          </>
        )}
      </div>
      {s.dock === 'score' ? (
        <Score studio={s} />
      ) : s.dock === 'fx' ? (
        <Fx studio={s} />
      ) : (
        <>
          <div className="tiles" onMouseLeave={() => confirm('')}>
            {items.slice(n * 6, n * 6 + 6).map((scene, i) => {
              const deck = s.set.deck.findIndex((d, j) => d.id === scene.id && !s.frame.media[j])
              const liked = s.set.favorites.includes(scene.id)
              return (
                <div key={scene.id} className={'tile side' + deck}>
                  <button
                    className="tile-name"
                    aria-label={'Cue ' + scene.name}
                    title={'Load on deck ' + 'AB'[side]}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', scene.id)}
                    onClick={() => s.load(scene)}
                  >
                    <div style={{ backgroundImage: 'url(' + thumbOf(scene) + ')' }}>
                      {deck >= 0 ? (
                        <b className="flag">{'AB'[deck]}</b>
                      ) : filter === 0 && n === 0 ? (
                        <small>{i + 1}</small>
                      ) : null}
                    </div>
                    <span>{scene.name}</span>
                  </button>
                  <button
                    className={'heart ' + (liked ? 'liked' : '')}
                    aria-label={'Favorite ' + scene.name}
                    aria-pressed={liked}
                    onClick={() => s.favorite(scene.id)}
                  >
                    <Heart size={14} fill={liked ? 'currentColor' : 'none'} />
                  </button>
                  {scene.thumb && (
                    <button
                      className={'remove ' + (removing === scene.id ? 'confirm' : '')}
                      aria-label={'Delete ' + scene.name}
                      onClick={() => {
                        if (removing === scene.id) s.remove(scene.id)
                        else confirm(scene.id)
                      }}
                    >
                      {removing === scene.id ? 'Delete?' : <Trash2 size={13} />}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {!items.length && (
            <p className="empty">
              {filter === 1 ? 'Use the heart on a scene to favorite it.' : 'Save a scene to add it here.'}
            </p>
          )}
        </>
      )}
    </section>
  )
}
