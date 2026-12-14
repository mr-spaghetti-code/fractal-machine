import { useEffect, useRef, type PointerEvent } from 'react'
import { Scissors, AudioLines, ChevronDown, Disc, Repeat2, Shuffle, Volume2, X } from 'lucide-react'
import type { Studio } from '../Studio'
import { clamp } from '../scenes'
import { treatments } from '../direction'
import { defaultShow, effects, fxNames, keyFx } from '../show'

type Props = { studio: Studio }
const labelTime = (v: number) => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0')
const ink = {
  Intro: '#adb4ec',
  Flow: '#87e1ce',
  Break: '#9bb7ff',
  Build: '#f2bc7e',
  Drop: '#ff896c',
  Peak: '#ed99d6',
  Outro: '#ada4f4',
}

function Timeline({ studio: s }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const energy = useRef<HTMLSpanElement>(null)
  const { audio: a, show } = s
  const map = a.map
  const file = a.file
  const information = map ? null : a.music.status === 'analyzing' ? 'Mapping song…' : 'Live analysis'
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    let last = -100
    function draw() {
      const now = performance.now()
      if (now - last < 30 || !canvas.clientWidth || !canvas.clientHeight) return
      last = now
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      const ratio = Math.min(canvas.ownerDocument.defaultView?.devicePixelRatio || 1, 2)
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio)
        canvas.height = Math.round(h * ratio)
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const signal = a.music.signal
      const current = a.time ?? s.elapsed
      const duration = map?.duration || file?.duration || 0
      const progress = duration ? current / duration : 0
      const x = Math.round(w * progress)
      const title = labelTime(current) + (duration ? ' / ' + labelTime(duration) : '')
      if (clock.current && title !== clock.current.textContent) clock.current.textContent = title
      if (energy.current) energy.current.style.transform = 'scaleX(' + clamp(signal.energy) + ')'
      const visible = map?.sections ?? []
      const y = h / 2
      if (map) {
        for (let j = 0; j < visible.length; j++) {
          const section = visible[j]
          const color = ink[section.label]
          const left = Math.round((section.start / duration) * w),
            right = Math.round((section.end / duration) * w)
          ctx.fillStyle = color + (j === show.current ? '2a' : '12')
          ctx.fillRect(left, 0, right - left - 1, h)
          ctx.fillStyle = color + '78'
          ctx.fillRect(left, 0, 1, h)
        }
        ctx.fillStyle = '#eee5'
        const stride = map.beats.length > w / 2 ? 16 : 4
        for (let i = 0; i < map.beats.length; i += stride)
          ctx.fillRect(Math.round((map.beats[i] * w) / duration), 0, 1, i % (stride * 4) === 0 ? 5 : 2)
      }
      const bars = map?.waveform
      let part = 0
      for (let i = 0; i < w; i += 3) {
        while (part + 1 < visible.length && visible[part + 1].start <= (i / w) * duration) part++
        const band = (i / w) * (a.bands.length - 1)
        const lo = Math.floor(band)
        const magnitude = a.bands[lo] + (a.bands[lo + 1] - a.bands[lo]) * (band - lo)
        const v = bars?.length
          ? bars[Math.floor((i / w) * bars.length)]
          : map?.fps === 0
            ? visible[part].energy *
              (0.48 +
                0.3 * magnitude +
                0.2 * Math.cos((i / w) * 64 * Math.PI) ** 4 +
                0.08 * Math.sin(i * 0.87))
            : magnitude
        const amplitude = Math.max(0.65, v * (y - 4))
        ctx.fillStyle = visible.length ? ink[visible[part].label] : '#bfaaff'
        ctx.globalAlpha = i > x && map?.fps ? 0.58 : 0.95
        ctx.fillRect(i, y - amplitude, 2, amplitude * 2)
      }
      ctx.globalAlpha = 1
      if (duration) {
        ctx.fillStyle = '#fff'
        ctx.fillRect(x, 0, 1.5, h)
        ctx.fillRect(x - 2, 0, 6, 3)
        ctx.fillRect(x - 2, h - 3, 6, 3)
      }
    }
    s.meters.add(draw)
    draw()
    return () => {
      s.meters.delete(draw)
    }
  }, [s, show, a, map, file])
  function scrub(e: PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    if (file && file.duration) {
      show.looping = false
      show.selection = -1
      show.seek(clamp((e.clientX - box.left) / box.width) * file.duration)
    }
  }
  function choose(i: number) {
    show.selection = i
    if (show.looping && map) show.seek(map.sections[i].start)
    s.notify()
  }
  return (
    <div className="timeline">
      <div className="chapters">
        {map ? (
          map.sections.map((p, i) => (
            <button
              key={i}
              className={i === show.current ? 'now' : ''}
              title={'Select ' + p.label + ' · ' + labelTime(p.start)}
              aria-label={'Section ' + (i + 1) + ' ' + p.label}
              onClick={() => choose(i)}
              onDoubleClick={() => {
                if (file) show.seek(p.start)
              }}
              style={{ width: (100 * (p.end - p.start)) / map.duration + '%', color: ink[p.label] }}
            >
              <span>
                {show.assignments[i] ? '• ' : ''}
                {p.label}
              </span>
            </button>
          ))
        ) : (
          <span>{information}</span>
        )}
      </div>
      <canvas
        ref={ref}
        className={file ? 'seek' : ''}
        title={
          file
            ? 'Drag to seek · Select a section above to assign a scene'
            : map
              ? 'Arrangement and live spectrum'
              : 'Live spectrum'
        }
        aria-label={file ? 'Song waveform' : 'Live spectrum'}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          scrub(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e)
        }}
      />
      <div className="song-stamp">
        <span ref={clock} />
        <span>Energy</span>
        <i>
          <span ref={energy} />
        </i>
      </div>
    </div>
  )
}

function Range({ label, value, change }: { label: string; value: number; change: (v: number) => void }) {
  return (
    <label className="music-range">
      {label}
      <input
        aria-label={label}
        type="range"
        min="0"
        max="100"
        value={Math.round(100 * value)}
        onChange={(e) => change(Number(e.target.value) / 100)}
        style={{ backgroundSize: Math.round(value * 100) + '% 100%' }}
      />
    </label>
  )
}
export function ScoreTitle({ studio: s }: Props) {
  const a = s.audio
  if (!a.name) return null
  return (
    <div className="sound-title">
      <button onClick={() => s.open('audio')} title={a.name}>
        <AudioLines />
        <span>{a.name}</span>
        <ChevronDown />
      </button>
      {a.music.map && (
        <button onClick={() => s.open('arrangement')} title="Edit song map" aria-label="Edit song map">
          <Scissors />
          Edit map
        </button>
      )}
      {(a.file || a.generator) && (
        <>
          <Volume2 />
          <Range
            label="Volume"
            value={a.volume}
            change={(v) => {
              a.volumeTo(v)
              s.notify()
            }}
          />
        </>
      )}
      <button aria-label="Disconnect audio" title="Disconnect audio" onClick={() => s.silence()}>
        <X />
      </button>
    </div>
  )
}
export function Score({ studio: s }: Props) {
  const { show, audio: a } = s
  const g = a.generator
  const c = show.config
  const cue = show.director.score[show.current]
  const next = s.library.find((sc) => sc.id === cue?.sceneId)
  const blocked = s.frame.media.some(Boolean)
  if (!a.name)
    return (
      <div className="no-song">
        <button onClick={() => s.open('audio')}>
          <AudioLines />
          Drop a song or choose an input
        </button>
        <button onClick={() => s.listen('score')}>
          <Disc />
          Play Helix
        </button>
      </div>
    )
  return (
    <div className="score-panel">
      <Timeline studio={s} />
      <div className="conduct">
        <div>
          <button
            title="Follow the detected beat"
            aria-pressed={c.sync}
            onClick={() => show.configure({ sync: !c.sync })}
          >
            {show.locked() ? 'Synced' : 'Sync'}
          </button>
          <button
            aria-label="Auto scenes"
            title={
              blocked
                ? 'Remove local visuals to enable automatic scenes'
                : 'Fade between scenes with the music'
            }
            disabled={blocked}
            aria-pressed={c.auto && !blocked && !s.evolving}
            onClick={() => show.follow(!c.auto || s.evolving)}
          >
            Auto scenes
          </button>
          <label className="pick">
            <select
              aria-label="Treatment"
              value={c.treatment}
              onChange={(e) => show.configure({ treatment: +e.target.value })}
            >
              {treatments.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
        {a.map && (
          <div>
            <label className="pick">
              <select
                aria-label="Edit section"
                value={show.selection}
                onChange={(e) => {
                  const i = +e.target.value
                  show.selection = i
                  if (i === -1) show.looping = false
                  else if (show.looping) show.seek(a.map!.sections[i].start)
                  s.notify()
                }}
              >
                <option value={-1}>Now · {a.map.sections[a.music.signal.section]?.label}</option>
                {a.map.sections.map((part, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {part.label}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <label className="pick">
              <select
                aria-label="Assign scene"
                value={show.assignments[show.current] ?? ''}
                onChange={(e) => {
                  show.assign(show.current, e.target.value)
                  if (!blocked && (!c.auto || s.evolving)) show.follow(true)
                }}
              >
                <option value="">Auto · {next?.name}</option>
                {s.library.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            {a.file && (
              <button
                onClick={() => show.loop()}
                aria-label="Loop section"
                title="Loop this section"
                aria-pressed={show.looping}
              >
                <Repeat2 />
              </button>
            )}
          </div>
        )}
        <div>
          <Range label="Intensity" value={c.depth} change={(depth) => show.configure({ depth })} />
          {g && (
            <>
              <Range
                label="Tone"
                value={g.tone}
                change={(v) => {
                  g.change('tone', v)
                  s.notify()
                }}
              />
              <Range
                label="Density"
                value={g.density}
                change={(v) => {
                  g.change('density', v)
                  s.notify()
                }}
              />
              <button
                title="Recompose on the beat"
                aria-label="Recompose"
                onClick={() => {
                  g.mutate()
                  s.notice('New variation · ' + a.name)
                }}
              >
                <Shuffle />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export function FxTitle({ studio: s }: Props) {
  const show = s.show
  return (
    <div className="sound-title fx-level">
      <Range
        label="Accents"
        value={show.config.accents}
        change={(accents) => show.configure({ accents })}
      />
      <button
        aria-pressed={show.bypass}
        onClick={() => {
          show.bypass = !show.bypass
          s.redraw()
        }}
      >
        Bypass
      </button>
      <button
        onClick={() => {
          show.configure({ master: defaultShow().master })
          show.clearKeys()
        }}
      >
        Reset FX
      </button>
    </div>
  )
}
export function Fx({ studio: s }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bars = ref.current!.querySelectorAll<HTMLElement>('.wet span')
    function paint() {
      bars.forEach((bar, i) => (bar.style.transform = 'scaleX(' + s.frame.fx[effects[i]] + ')'))
    }
    s.meters.add(paint)
    return () => {
      s.meters.delete(paint)
    }
  }, [s])
  const show = s.show
  return (
    <div className={'optics' + (show.bypass ? ' bypass' : '')} ref={ref}>
      {effects.map((fx, i) => {
        const key = Object.keys(keyFx)[i]
        const on = show.isHeld(fx),
          v = show.config.master[fx]
        return (
          <div key={fx} className={s.target === 'fx.' + fx ? 'mapped' : ''}>
            <button
              className={on ? 'held' : ''}
              aria-label={'Flash ' + fxNames[fx]}
              title={'Hold ' + key.toUpperCase() + ' or press to flash'}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                if (s.learn) show.setEffect(fx, v)
                else show.hold(fx, true)
              }}
              onLostPointerCapture={() => show.hold(fx, false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') show.hold(fx, true)
              }}
              onKeyUp={() => show.hold(fx, false)}
              onBlur={() => {
                if (show.isHeld(fx)) show.hold(fx, false)
              }}
            >
              <kbd>{key.toUpperCase()}</kbd>
              {fxNames[fx]}
            </button>
            <div className="wet">
              <span />
            </div>
            <input
              type="range"
              aria-label={'Master ' + fxNames[fx]}
              min="0"
              max="100"
              value={Math.round(100 * v)}
              onChange={(e) => show.setEffect(fx, +e.currentTarget.value / 100)}
              style={{ backgroundSize: v * 100 + '% 100%' }}
            />
          </div>
        )
      })}
    </div>
  )
}
