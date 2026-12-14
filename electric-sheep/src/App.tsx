import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { Camera, CircleHelp, Expand, Infinity as Loop, Maximize, X } from 'lucide-react'
import { Controls } from './components/Controls'
import { Header } from './components/Header'
import { Mixer } from './components/Mixer'
import { Library } from './components/Library'
import { Performance } from './components/Performance'
import { Dialog } from './components/Dialog'
import { Studio } from './Studio'
import { clamp, factory } from './scenes'

function useKeys(s: Studio) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || s.panel) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'SELECT' || (tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'range')) return
      if (e.key.startsWith('Arrow') && (tag === 'INPUT' || (e.target as HTMLElement).role === 'slider'))
        return
      if (
        tag === 'BUTTON' &&
        (e.key === 'Enter' || e.key === ' ') &&
        (e.target as HTMLElement).matches(':focus-visible')
      )
        return
      const commands: Record<string, () => void> = {
        ' ': () => s.play(),
        l: () => s.echo(),
        m: () => s.changeMode(),
        f: () => s.fullscreen(),
        d: () => s.cycle(),
        a: () => s.select(0),
        b: () => s.select(1),
        c: () => s.cut(),
        enter: () => s.autoFade(),
        k: () => s.blackout(),
        t: () => s.tap(),
        r: () => s.random(),
        p: () => s.still(),
        '?': () => s.open('shortcuts'),
        arrowright: () => s.step(1),
        arrowleft: () => s.step(-1),
        h: () => {
          if (s.immersive) {
            s.hidden = !s.hidden
            s.notify()
          } else s.changeMode()
        },
        escape: () => {
          s.hidden = s.learn = false
          s.notify()
        },
      }
      const action = commands[e.key.toLowerCase()]
      if (action) {
        e.preventDefault()
        if (!e.repeat) action()
      } else if (/^[1-6]$/.test(e.key)) {
        const scene = factory[+e.key - 1]
        if (s.immersive) s.perform(scene)
        else s.load(scene)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [s])
}
function useGestures(s: Studio) {
  const pointers = useRef(new Map<number, number[]>())
  const drag = useRef({ x: 0, y: 0, orbit: false, pan: false, distance: 0, angle: 0 })
  const pos = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const fullscreen = document.fullscreenElement === e.currentTarget
    const dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2
    if (
      s.immersive &&
      !fullscreen &&
      window.matchMedia('(max-aspect-ratio:3/4) and (max-width:900px)').matches
    )
      return [(-dy * 2) / r.width, (-dx * 2) / r.width]
    const scale = fullscreen || !s.immersive ? Math.min((r.width * 9) / 16, r.height) : r.height
    return [(dx * 2) / scale, (-dy * 2) / scale]
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.has(e.pointerId)) return
    const [x, y] = pos(e)
    const g = drag.current
    pointers.current.set(e.pointerId, [x, y])
    const side = s.immersive ? (s.frame.mix < 0.5 ? 0 : 1) : s.set.side
    const scene = s.set.deck[side]
    if (pointers.current.size > 1) {
      const [a, b] = [...pointers.current.values()]
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]),
        turn = Math.atan2(a[1] - b[1], a[0] - b[0])
      if (g.distance) {
        s.edit(
          {
            zoom: clamp((scene.zoom * d) / g.distance, 0.25, 3),
            angle: clamp(scene.angle + ((turn - g.angle) * 180) / Math.PI, -180, 180),
          },
          side,
        )
      }
      g.distance = d
      g.angle = turn
      s.field(0, 0, 0)
    } else if (g.orbit) {
      s.edit(
        {
          yaw: clamp(scene.yaw + (x - g.x) * 84, -180, 180),
          pitch: clamp(scene.pitch - (y - g.y) * 84, -90, 90),
          lift: scene.lift || 85,
        },
        side,
      )
    } else if (g.pan)
      s.edit({ x: clamp(scene.x + x - g.x, -4, 4), y: clamp(scene.y + y - g.y, -4, 4) }, side)
    else {
      s.field(x, y, e.pointerType === 'pen' ? clamp(e.pressure * 1.8, 0.25, 1.25) : 1, 1.95 - 0.5 * y)
      s.audio.strike(0.5 + x * 0.28, 0.5 + y * 0.5)
    }
    g.x = x
    g.y = y
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId)
    drag.current.distance = 0
    if (!pointers.current.size) s.field(0, 0, 0)
  }
  return {
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      const [x, y] = pos(e)
      drag.current = { x, y, pan: e.altKey, orbit: e.shiftKey, distance: 0, angle: 0 }
      pointers.current.set(e.pointerId, [x, y])
      move(e)
    },
    onPointerMove: move,
    onPointerCancel: end,
    onPointerUp: end,
    onLostPointerCapture: end,
  }
}
export default function App() {
  const [s] = useState(() => new Studio())
  useSyncExternalStore(s.subscribe, s.snapshot)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cues = useRef<(HTMLCanvasElement | null)[]>([])
  const fps = useRef<HTMLSpanElement>(null)
  const app = useRef<HTMLDivElement>(null)
  const [drop, setDrop] = useState(false)
  const gestures = useGestures(s)
  useKeys(s)
  useEffect(() => {
    const el = canvas.current!
    const dispose = s.mount(el, cues.current as HTMLCanvasElement[])
    const meter = () => {
      const label = s.playing ? s.fps + ' FPS' : 'PAUSED'
      if (fps.current && fps.current.textContent !== label) fps.current.textContent = label
    }
    function zoom(e: WheelEvent) {
      e.preventDefault()
      const i = s.immersive ? (s.frame.mix < 0.5 ? 0 : 1) : s.set.side
      s.param('zoom', s.set.deck[i].zoom * Math.exp(-e.deltaY * 0.0012), i)
    }
    s.meters.add(meter)
    el.addEventListener('wheel', zoom, { passive: false })
    return () => {
      dispose()
      s.meters.delete(meter)
      el.removeEventListener('wheel', zoom)
    }
  }, [s])
  useEffect(() => {
    let timer = 0
    const wake = () => {
      app.current?.classList.remove('idle')
      clearTimeout(timer)
      if (s.immersive && !s.panel)
        timer = window.setTimeout(() => {
          app.current?.classList.add('idle')
        }, 8500)
    }
    app.current?.classList.remove('idle')
    window.addEventListener('pointermove', wake)
    window.addEventListener('keydown', wake)
    window.addEventListener('pointerdown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('keydown', wake)
      window.removeEventListener('pointerdown', wake)
    }
  }, [s, s.immersive, s.panel])
  return (
    <div
      ref={app}
      className={
        'machine side' + s.set.side + (s.immersive ? ' art' : ' studio') + (s.hidden ? ' hidden' : '')
      }
      onDragOver={(e) => {
        e.preventDefault()
        if (e.dataTransfer.types.includes('Files')) setDrop(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrop(false)
      }}
      onDropCapture={() => setDrop(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDrop(false)
        const file = e.dataTransfer.files[0]
        if (file) void s.file(file, s.immersive ? (s.frame.mix < 0.5 ? 0 : 1) : s.set.side)
      }}
    >
      <Header studio={s} />
      <main>
        <section className="stage" aria-label="Live output">
          <canvas
            className="master"
            ref={canvas}
            {...gestures}
            aria-label="Live fractal flame. Drag to bend light, scroll to zoom, shift-drag to orbit."
          />
          <div className="monitor">
            <div className="live">
              <i style={s.recording ? { background: '#ff6457' } : undefined} />
              {s.recording ? 'REC' : s.playing ? 'LIVE' : 'HOLD'}
            </div>
            <div className="stage-tools">
              <button
                onClick={() => s.cycle()}
                className={s.autopilot ? 'lit' : ''}
                title="Drift (D)"
                aria-label="Drift"
              >
                <Loop />
              </button>
              <button onClick={() => s.still()} title="Save still (P)" aria-label="Save still">
                <Camera />
              </button>
              <button
                onClick={() => s.changeMode()}
                title="Performance mode (M)"
                aria-label="Performance mode"
              >
                <Expand />
              </button>
              <button onClick={() => s.fullscreen()} title="Full screen (F)" aria-label="Full screen">
                <Maximize />
              </button>
            </div>
            <span className="metrics">
              {Math.round((s.set.height * 16) / 9)} × {s.set.height}
              <span ref={fps} />
            </span>
            <button
              className="hint"
              aria-label="Help"
              title="Gestures and shortcuts"
              onClick={() => s.open('shortcuts')}
            >
              <CircleHelp size={16} />
            </button>
          </div>
        </section>
        <aside>
          <Mixer studio={s} cues={cues} />
          <Controls studio={s} />
        </aside>
        <Library studio={s} />
      </main>
      {s.immersive && <Performance studio={s} />}
      {s.gesture.state !== 'off' && (
        <button className="echo" onClick={() => s.echo()}>
          <i />
          {s.gesture.state === 'armed'
            ? 'Drag to record 8 beats'
            : s.gesture.state === 'writing'
              ? 'Recording gesture'
              : 'Gesture loop'}
          <X size={14} />
        </button>
      )}
      {s.learn && (
        <button
          className="learning"
          onClick={() => {
            s.learn = false
            s.target = ''
            s.notify()
          }}
        >
          {s.target ? 'Move a MIDI knob for ' + s.target : 'Choose a highlighted control'} · Done{' '}
          <X size={14} />
        </button>
      )}
      {s.off && (
        <button className="blackout" onClick={() => s.blackout()}>
          Blackout · Restore output
        </button>
      )}
      {s.error && (
        <div className="failure" role="alert">
          {s.error}
        </div>
      )}
      {!!s.note && !s.panel && (
        <div className="toast" role="status">
          {s.note}
        </div>
      )}
      {drop && <div className="drop">Drop local media</div>}
      <Dialog studio={s} />
    </div>
  )
}
