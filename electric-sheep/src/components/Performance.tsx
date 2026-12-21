import { asset, guideURL } from '../assets'
import { useEffect, useRef, type CSSProperties } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  PanelsTopLeft,
  ArrowRight,
  Infinity as Loop,
  Maximize,
  Pause,
  Play,
  SlidersVertical,
} from 'lucide-react'
import { clamp, factory, firstFiber, type Scene } from '../scenes'
import type { Studio } from '../Studio'

function rosette(index: number) {
  // One continuous polar drawing per scene, like a set of engraved scores.
  const [n, m, r, twist] = [
    [11, 3, 0.45, 0.37],
    [6, 1, 0.56, 0.18],
    [18, 7, 0.46, 0.19],
    [5, 2, 0.57, 0.31],
    [9, 4, 0.36, 0.55],
    [8, 1, 0.5, 0.11],
    [11, 5, 0.66, 0.14],
    [5, 3, 0.57, -0.38],
    [8, 3, 0.55, 0.45],
    [13, 5, 0.42, -0.21],
    [6, 5, 0.56, 0.26],
    [7, 2, 0.51, -0.35],
  ][index % 12]
  const pts = []
  const filament = factory[index].family >= firstFiber
  const phase = filament ? factory[index].lineage * 2 * Math.PI : 0
  for (let k = 0; k <= 864; k++) {
    const t = (k * Math.PI * 2) / 864
    const v = index >= 24 ? 0.52 : index >= 12 ? -0.48 : 0.0
    const angle = t * m + twist * Math.sin(t * n) + (index >= 24 ? 0.28 * Math.cos(3 * t) : 0)
    const len = 21 * (1 - r * (0.5 + 0.5 * Math.cos(n * t)))
    const x = len * Math.cos(angle) + v * Math.sin(3 * t + phase) * 5
    const y = len * Math.sin(angle) + v * Math.cos(4 * t - phase) * 6
    pts.push(x.toFixed(1) + ' ' + y.toFixed(1))
  }
  return 'M' + pts.join('L') + 'Z'
}
const paths = factory.map((_, i) => rosette(i))
function Glyph({ index }: { index: number }) {
  return (
    <svg className="glyph" viewBox="-24 -24 48 48" aria-hidden>
      <path d={paths[index % paths.length]} />
    </svg>
  )
}
function Rail({ studio: s, right }: { studio: Studio; right?: boolean }) {
  const id = right ? 'lift' : 'speed'
  const side = s.frame.mix < 0.5 ? 0 : 1
  const value = s.set.deck[side][id]
  const low = right ? 0 : -2,
    high = right ? 100 : 3
  const tag = right ? 'Depth' : 'Flow'
  const fraction = (value - low) / (high - low)
  return (
    <label
      className={'rail ' + (right ? 'east' : 'west')}
      title={tag + ' · Drag vertically'}
      onDoubleClick={() => s.param(id, right ? 0 : 1, side)}
    >
      <span>{tag}</span>
      <div className="scale" style={{ '--level': clamp(fraction) * 100 + '%' } as CSSProperties}>
        {Array.from({ length: 41 }, (_, i) => (
          <i key={i} />
        ))}
        <b />
        <input
          type="range"
          aria-label={tag}
          min={low}
          max={high}
          value={value}
          step={right ? 1 : 0.01}
          onChange={(e) => s.param(id, +e.target.value, side)}
        />
      </div>
      <output>{right ? value + '%' : value.toFixed(2) + '×'}</output>
    </label>
  )
}
function Sound({ studio: s }: { studio: Studio }) {
  const bars = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const all = bars.current?.querySelectorAll('i')
    const draw = () => {
      if (!s.audio.name) return
      all?.forEach((element, i) => {
        element.style.transform = 'scaleY(' + (0.12 + s.audio.bands[i] * 0.95) + ')'
      })
    }
    s.meters.add(draw)
    return () => {
      s.meters.delete(draw)
    }
  }, [s])
  return (
    <button
      className={'sound ' + (s.audio.name ? 'audible' : '')}
      onClick={() => s.score()}
      disabled={s.busy}
      aria-label={s.audio.name ? 'Sound on' : 'Sound off'}
      title={s.audio.name ? 'Turn off audio' : 'Play original score and touch instrument'}
    >
      <div ref={bars} className="wave" aria-hidden>
        {[3, 5, 9, 4, 12, 17, 7, 4, 8, 13, 5, 9, 5, 3, 4].map((height, i) => (
          <i
            key={i}
            style={{
              height: s.audio.name ? 18 : height,
              transform: s.audio.name ? undefined : 'none',
            }}
          />
        ))}
      </div>
      <span>{s.busy ? 'Loading' : s.audio.name ? 'Sound on' : 'Sound off'}</span>
    </button>
  )
}
function Wheel({ studio: s, all, index }: { studio: Studio; all: Scene[]; index: number }) {
  const start = useRef(0)
  const last = useRef(0)
  return (
    <div
      className="wheel"
      aria-label="Scene selector"
      onTouchStart={(e) => {
        start.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        const delta = e.changedTouches[0].clientX - start.current
        if (Math.abs(delta) > 42) s.step(delta < 0 ? 1 : -1)
      }}
      onWheel={(e) => {
        if (performance.now() - last.current > 480) {
          last.current = performance.now()
          s.step(e.deltaY > 0 ? 1 : -1)
        }
      }}
    >
      <button
        className="step"
        aria-label="Previous scene"
        title="Previous scene (←)"
        onClick={() => s.step(-1)}
      >
        <ArrowLeft />
      </button>
      {[-3, -2, -1, 0, 1, 2, 3].map((offset) => {
        const i = (index + offset + all.length) % all.length
        const scene = all[i]
        return (
          <button
            key={scene.id}
            aria-label={scene.name}
            aria-current={!offset}
            className={'sigil distance' + Math.abs(offset)}
            onClick={() => {
              if (offset) s.perform(scene)
              else s.open('palette')
            }}
          >
            <Glyph index={i} />
            <span>{offset ? scene.name : 'Palette'}</span>
          </button>
        )
      })}
      <button className="step" aria-label="Next scene" title="Next scene (→)" onClick={() => s.step(1)}>
        <ArrowRight />
      </button>
    </div>
  )
}
export function Performance({ studio: s }: { studio: Studio }) {
  const all = s.library
  const index = Math.max(
    0,
    all.findIndex((scene) => scene.id === s.destination.id),
  )
  const title = s.frame.media[s.frame.mix < 0.5 ? 0 : 1]?.name ?? s.destination.name
  const two = (n: number) => String(n).padStart(2, '0')
  return (
    <div className={'performance' + (s.hidden ? ' clean' : '')} inert={s.hidden} data-nosnippet="">
      <div className="performance-top">
        <h1>
          <a href={guideURL} target="_blank" rel="noopener" title="Read the Fractal Machine field guide">
            <img src={asset('/mark.svg')} alt="" />
            Fractal Machine
          </a>
        </h1>
        <nav>
          <div className="audio-switch">
            <Sound studio={s} />
            <button
              className="sound-menu"
              title="Choose soundtrack or input"
              aria-label="Choose audio"
              onClick={() => s.open('audio')}
            >
              <ChevronDown size={15} />
            </button>
          </div>
          <i className="hairline" />
          <button
            className="enter"
            onClick={() => s.changeMode()}
            aria-label="Studio"
            title="Open studio (M)"
          >
            <SlidersVertical size={16} />
            <span>Studio</span>
          </button>
          <button
            className="split-screen"
            onClick={() => s.openController()}
            aria-label="Open controller tab"
            title="Open controller tab (O)"
          >
            <PanelsTopLeft size={17} />
          </button>
          <button
            className="expand"
            onClick={() => s.fullscreen()}
            title="Full screen (F)"
            aria-label="Full screen"
          >
            <Maximize size={18} />
          </button>
        </nav>
      </div>
      <Rail studio={s} />
      <Rail studio={s} right />
      <div className="performance-bottom">
        <div className="title">
          <div>
            <span>{s.evolving ? 'GEN' : two(index + 1)}</span>
            <i />
            {s.evolving ? two(s.generation) : two(all.length)}
          </div>
          <h2 title={title} key={s.destination.id}>
            {title}
          </h2>
        </div>
        <Wheel studio={s} all={all} index={index} />
        <div className="live-actions">
          <button
            title="Play / pause (Space)"
            aria-label={s.playing ? 'Pause' : 'Play'}
            onClick={() => s.play()}
          >
            {s.playing ? <Pause fill="currentColor" size={17} /> : <Play fill="currentColor" size={17} />}
          </button>
          <div className="evolve-switch">
            <button
              className={'drift ' + (s.evolving || s.autopilot ? 'lit' : '')}
              aria-pressed={s.evolving || s.autopilot}
              title={s.autopilot ? 'Stop Drift (D)' : s.evolving ? 'Stop evolving (E)' : 'Start evolving (E)'}
              onClick={() => (s.autopilot ? s.cycle() : s.evolve())}
            >
              <Loop size={23} />
              <span>{s.autopilot ? 'Drift' : 'Evolve'}</span>
            </button>
            <button
              onClick={() => s.open('evolution')}
              aria-label="Evolution settings"
              title="Evolution and beat accents"
            >
              <ChevronDown size={14} />
            </button>
          </div>
          <i className="hairline" />
          <button
            className="help"
            title="Gestures and shortcuts (?)"
            aria-label="Gestures and shortcuts"
            onClick={() => s.open('shortcuts')}
          >
            ?
          </button>
        </div>
      </div>
    </div>
  )
}
