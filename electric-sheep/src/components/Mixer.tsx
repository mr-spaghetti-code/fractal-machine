import { useEffect, useRef, type RefObject } from 'react'
import { ArrowLeftRight, ChevronDown, SlidersVertical, Zap } from 'lucide-react'
import { modes, sides } from '../scenes'
import { durations } from '../session'
import type { Studio } from '../Studio'

type Props = { studio: Studio; cues: RefObject<(HTMLCanvasElement | null)[]> }
export function Mixer({ studio: s, cues }: Props) {
  const range = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const update = () => {
      if (range.current && range.current.valueAsNumber !== Math.round(s.frame.mix * 1000))
        range.current.value = String(Math.round(s.frame.mix * 1000))
    }
    s.meters.add(update)
    return () => {
      s.meters.delete(update)
    }
  }, [s])
  return (
    <section className="panel mixer" data-nosnippet="" aria-label="Mixer">
      <div className="section-heading">
        <h2>
          <SlidersVertical />
          Mixer
        </h2>
        <span className="select blend">
          <select
            aria-label="Blend mode"
            value={s.set.mode}
            onChange={(e) => s.update({ mode: +e.target.value })}
          >
            {modes.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </span>
      </div>
      <div className="decks">
        {sides.map((i) => (
          <button
            key={i}
            className={'deck side' + i + (s.set.side === i ? ' selected' : '')}
            title={'Edit deck ' + 'AB'[i] + ' · Drop a scene here'}
            aria-pressed={s.set.side === i}
            aria-label={'Select deck ' + 'AB'[i]}
            onClick={() => s.select(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (e.dataTransfer.files[0]) {
                void s.file(e.dataTransfer.files[0], i)
                return
              }
              const scene = s.library.find((item) => item.id === e.dataTransfer.getData('text/plain'))
              if (scene) {
                s.load(scene, i)
                s.select(i)
              }
            }}
          >
            <canvas
              ref={(el) => {
                cues.current[i] = el
              }}
              width={192}
              height={108}
            />
            <b className="flag">{'AB'[i]}</b>
            <span>{s.frame.media[i]?.name ?? s.set.deck[i].name}</span>
          </button>
        ))}
      </div>
      <div className={'cross ' + (s.learn ? (s.target === 'mix' ? 'waiting' : 'learn') : '')}>
        <button
          aria-label="Take deck A live"
          onClick={() => {
            s.cross(0)
            s.select(0)
          }}
        >
          A
        </button>
        <div>
          <input
            type="range"
            ref={range}
            min="0"
            max="1000"
            defaultValue={s.frame.mix * 1000}
            aria-label="Crossfader"
            onPointerDown={() => {
              if (s.learn) {
                s.target = 'mix'
                s.notify()
              }
            }}
            onDoubleClick={() => s.cross(0.5)}
            onChange={(e) => {
              if (!s.learn) s.cross(+e.target.value / 1000)
            }}
          />
        </div>
        <button
          aria-label="Take deck B live"
          onClick={() => {
            s.cross(1)
            s.select(1)
          }}
        >
          B
        </button>
      </div>
      <div className="mix-actions">
        <button className="control" title="Instant cut (C)" onClick={() => s.cut()}>
          <Zap />
          Cut
        </button>
        <button
          className={'control ' + (s.fading ? 'on' : '')}
          title="Fade to the other deck (Enter)"
          onClick={() => s.autoFade()}
        >
          <ArrowLeftRight />
          {s.fading ? 'Stop fade' : 'Auto fade'}
        </button>
        <span className="select control">
          <select
            aria-label="Fade duration"
            value={s.set.beats}
            onChange={(e) => s.update({ beats: +e.target.value })}
          >
            {durations.map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'beat' : 'beats'}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </span>
      </div>
    </section>
  )
}
