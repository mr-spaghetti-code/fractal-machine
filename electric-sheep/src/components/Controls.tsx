import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import {
  BookmarkPlus,
  Box,
  ChevronDown,
  Dices,
  Orbit,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { forms, gradients, palettes, parameters, type Param } from '../scenes'
import type { Studio } from '../Studio'

type ControlProps = { studio: Studio; id: Param }
function display(id: Param, n: number) {
  const [, , , step, unit] = parameters[id]
  if (n === 1 && id === 'fold') return 'Off'
  return n.toFixed(step === 0.01 ? 2 : step === 0.1 ? 1 : 0) + unit
}
function useControl({ studio, id }: ControlProps) {
  const [name, lo, hi, step] = parameters[id]
  const value = studio.current[id]
  const key = studio.set.side + '.' + id
  const learning = studio.learn
  const base = () => studio.library.find((s) => s.id === studio.current.id)
  function set(n: number) {
    if (learning) {
      studio.target = key
      studio.notify()
    } else studio.param(id, n)
  }
  return {
    name,
    lo,
    hi,
    step,
    value,
    learning,
    percent: (value - lo) / (hi - lo),
    set,
    label: display(id, value),
    reset: () => set(base()?.[id] ?? lo),
    mapped: studio.learn
      ? studio.target === key
        ? 'waiting'
        : Object.values(studio.set.mappings).includes(key)
          ? 'mapped'
          : 'learn'
      : '',
  }
}
function Knob(props: ControlProps) {
  const { name, lo, hi, step, value, set, label, percent, reset, mapped } = useControl(props)
  const start = useRef([0, 0, 0])
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = [e.clientX, e.clientY, value]
    if (props.studio.learn) set(value)
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const [x, y, n] = start.current
    set(n + ((hi - lo) * (y - e.clientY + (e.clientX - x) * 0.55)) / (e.shiftKey ? 1000 : 185))
  }
  function key(e: KeyboardEvent) {
    const by = e.shiftKey ? step : Math.max(step, (hi - lo) / 100)
    const next: Record<string, number> = {
      ArrowLeft: value - by,
      ArrowDown: value - by,
      ArrowRight: value + by,
      ArrowUp: value + by,
      Home: lo,
      End: hi,
    }
    if (e.key in next) {
      e.preventDefault()
      set(next[e.key])
    }
  }
  return (
    <div className={'knob ' + mapped}>
      <div
        className="dial"
        role="slider"
        aria-valuenow={value}
        aria-valuemin={lo}
        aria-valuemax={hi}
        aria-label={name}
        aria-valuetext={label}
        tabIndex={0}
        onKeyDown={key}
        onPointerDown={down}
        onPointerMove={drag}
        onDoubleClick={reset}
        title={name + ' · Drag up or down · Double-click to reset'}
      >
        <svg viewBox="0 0 64 64">
          <g fill="none" strokeWidth="3" strokeLinecap="round" transform="rotate(135 32 32)">
            <circle
              cx="32"
              cy="32"
              r="27"
              stroke="var(--track)"
              pathLength="100"
              strokeDasharray="75 100"
            />
            {percent > 0 && (
              <circle
                cx="32"
                cy="32"
                r="27"
                stroke="var(--accent)"
                pathLength="100"
                strokeDasharray={75 * percent + ' 100'}
              />
            )}
          </g>
        </svg>
        <span className="cap">
          <i style={{ transform: 'rotate(' + (-135 + 270 * percent) + 'deg)' }} />
        </span>
      </div>
      <span>{name}</span>
      <output>{label}</output>
    </div>
  )
}
function Slider(props: ControlProps) {
  const { name, lo, hi, step, value, set, label, percent, reset, mapped } = useControl(props)
  return (
    <label className={'slide ' + mapped} onDoubleClick={reset}>
      <span>{name}</span>
      <input
        type="range"
        aria-label={name}
        min={lo}
        max={hi}
        step={step}
        value={value}
        onPointerDown={() => {
          if (props.studio.learn) set(value)
        }}
        onChange={(e) => set(+e.target.value)}
        style={{ '--percent': 100 * percent + '%' } as CSSProperties}
      />
      <output>{label}</output>
    </label>
  )
}

const banks = [
  {
    label: 'Controls',
    icon: SlidersHorizontal,
    dials: ['speed', 'zoom', 'warp', 'spin'],
    sliders: ['symmetry', 'angle', 'exposure'],
  },
  { label: '3D', icon: Box, dials: ['lift', 'splat', 'yaw', 'pitch'], sliders: ['zoom', 'spin', 'angle'] },
  {
    label: 'Effects',
    icon: Sparkles,
    dials: ['glow', 'trails', 'shift', 'pulse'],
    sliders: ['fold', 'hue', 'response', 'exposure', 'symmetry'],
  },
] as const
export function Controls({ studio: s }: { studio: Studio }) {
  const [tab, select] = useState(0)
  const scene = s.current
  const media = s.frame.media[s.set.side]
  const { dials, sliders } = banks[tab]
  const turn = (delta: number) =>
    s.edit({ palette: (scene.palette + delta + palettes.length) % palettes.length })
  return (
    <section className="panel editor" data-nosnippet="" aria-label={'Deck ' + (s.set.side ? 'B' : 'A') + ' editor'}>
      <div className="tabs">
        {banks.map(({ label, icon: Icon }, i) => (
          <button
            key={label}
            className={i === tab ? 'active' : ''}
            aria-pressed={i === tab}
            onClick={() => select(i)}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
        <button
          className="icon reset"
          aria-label="Reset deck"
          title="Reset deck to saved scene"
          onClick={() => s.reset()}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <div className="editor-body">
        <div className="dials">
          {dials.map((id) => (
            <Knob studio={s} id={id} key={id} />
          ))}
        </div>
        <div className="sliders">
          {sliders.map((id) =>
            media && tab === 0 && id === 'symmetry' ? (
              <label key="media" className="slide">
                <span>Media mix</span>
                <input
                  type="range"
                  aria-label="Media mix"
                  min={0}
                  max={100}
                  value={media.amount}
                  style={{ '--percent': media.amount + '%' } as CSSProperties}
                  onChange={(e) => {
                    media.amount = +e.target.value
                    s.redraw()
                  }}
                />
                <output>{media.amount}%</output>
              </label>
            ) : (
              <Slider studio={s} id={id} key={id} />
            ),
          )}
        </div>
        {tab === 0 && (
          <div className="palette">
            <div className="palette-title">
              Palette{' '}
              <button onClick={() => s.open('palette')}>
                {palettes[scene.palette][0]}
                <ChevronDown size={13} />
              </button>
            </div>
            <button
              className="gradient"
              style={{ background: gradients[scene.palette] }}
              title="Choose palette"
              aria-label="Choose palette"
              onClick={() => s.open('palette')}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') turn(1)
                else if (e.key === 'ArrowLeft') turn(-1)
              }}
            />
            <Slider studio={s} id="hue" />
          </div>
        )}
        {tab === 1 && (
          <div className="space-form">
            <label>
              Attractor
              <span className="select">
                <Orbit size={15} />
                <select
                  aria-label="Attractor"
                  value={scene.family}
                  onChange={(e) =>
                    s.edit({ family: +e.target.value, lift: scene.lift || 85 }, undefined, true)
                  }
                >
                  {forms.map((name, i) => (
                    <option key={name} value={i}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </span>
            </label>
            <p>
              {scene.lift
                ? 'Shift-drag the image to orbit in 3D.'
                : 'Raise Depth or shift-drag the image to enter 3D.'}{' '}
              Increase Splat size for softer particles.
            </p>
          </div>
        )}
        <div className="actions">
          <button className="control" onClick={() => s.random()} title="Generate a variation (R)">
            <Dices />
            Randomize
          </button>
          {media ? (
            <button className="control" onClick={() => s.clearMedia()}>
              Eject media
            </button>
          ) : (
            <button className="control" onClick={() => s.open('save')}>
              <BookmarkPlus />
              Save scene
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
