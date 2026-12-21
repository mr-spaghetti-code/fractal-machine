import { operations, routes } from '../direction/Discovery'
import { guideURL } from '../assets'
import { Arrangement } from './Arrangement'
import { scores } from '../sound/Generator'
import { useEffect, useRef, type ChangeEvent } from 'react'
import {
  AudioLines,
  PanelsTopLeft,
  Check,
  ChevronRight,
  Disc,
  Download,
  FileAudio2,
  FolderOpen,
  Keyboard,
  Maximize,
  Mic,
  Monitor,
  MonitorUp,
  Music2,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { gradients, palettes } from '../scenes'
import { heights } from '../session'
import type { Studio } from '../Studio'

const names = {
  evolution: 'Evolution',
  audio: 'Audio input',
  arrangement: 'Song map',
  settings: 'Settings',
  set: 'Performance set',
  save: 'Save scene',
  palette: 'Palette',
  shortcuts: 'Playing the machine',
  output: 'Output',
  midi: 'MIDI',
  media: 'Local media',
}
const keys = [
  ['Double-tap', 'Hide or reveal the controls in art mode'],
  ['Drag', 'Bend light and play notes with Sound on'],
  ['Shift + drag', 'Orbit in 3D'],
  ['Alt + drag', 'Pan'],
  ['Scroll / pinch', 'Zoom · Twist two fingers to rotate'],
  ['Drop a file', 'Use audio, video, an image or a set'],
  ['←   →', 'Morph to another scene'],
  ['Space', 'Play / pause'],
  ['M', 'Switch between art and studio'],
  ['L', 'Arm an 8-beat gesture loop / clear it'],
  ['Drag + V / X', 'Tilt the mirror or shift the ripple center'],
  ['O', 'Open or close the controller tab'],
  ['Z X V N J G', 'Hold for bloom, ripple, mirror, feedback, prism or flare'],
  ['E', 'Evolve continuously through new flames'],
  ['D', 'Drift through favorites or all scenes'],
  ['H / F', 'Hide interface / full screen'],
  ['A / B', 'Select deck'],
  ['1 – 6', 'Cue a scene from the first bank'],
  ['Enter / C', 'Auto fade / cut'],
  ['T', 'Tap tempo'],
  ['R', 'Randomize'],
  ['K', 'Blackout'],
  ['P', 'Save a still'],
  ['?', 'Show gestures and shortcuts'],
]
const evolutionControls = {
  variation: 'Variation',
  mutation: 'Map mutation',
  camera: 'Auto zoom',
  accents: 'Beat accents',
} as const

function Formula({ studio: s }: { studio: Studio }) {
  const f = s.destination.formula
  if (!f) return null
  const [a,b,c] = [0,4,8].map(i => operations[f[i]-1])
  const paths = [
    `${a} → ${b} → ${c}`,
    `${a} → ${b} ∥ ${c}`,
    `${a} → (${b} | ${c})ⁿ`,
    `${a} → ${b} ↺ → ${c}`,
    `${a} → ${b} ⇄ ${c}`,
    `[${a}] → ${b} → ${c}`,
  ]
  return <div className="formula-line">
    <span>{s.destination.name} · {routes[f[13]]}</span>
    <strong>{paths[f[13]]}</strong>
  </div>
}

export function Dialog({ studio: s }: { studio: Studio }) {
  const ref = useRef<HTMLDialogElement>(null)
  const page = s.panel
  const file = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) void s.file(f)
    e.target.value = ''
  }
  const media = s.frame.media[s.set.side]
  useEffect(() => {
    const d = ref.current
    if (page) d?.showModal()
    return () => d?.close()
  }, [page])
  if (!page) return null
  return (
    <dialog
      ref={ref}
      onCancel={() => s.open(null)}
      onClick={(e) => {
        if (e.target === e.currentTarget) s.open(null)
      }}
    >
      <div className="dialog-body">
        <div className="section-heading">
          <h2>{names[page]}</h2>
          <button className="icon" aria-label="Close" onClick={() => s.open(null)}>
            <X size={20} />
          </button>
        </div>
        {page === 'arrangement' && <Arrangement studio={s} />}
        {page === 'shortcuts' && (
          <div className="help-grid">
            <a className="guide-link" href={guideURL} target="_blank" rel="noopener">
              Field guide to fractal flames, music and live projection ↗
            </a>
            {keys.map(([k, action]) => (
              <div key={k}>
                <kbd>{k}</kbd>
                <span>{action}</span>
              </div>
            ))}
          </div>
        )}
        {page === 'palette' && (
          <div className="swatches">
            {palettes.map(([name], i) => (
              <button
                key={i}
                onClick={() => {
                  s.edit({ palette: i })
                  s.open(null)
                }}
              >
                <i style={{ background: gradients[i] }} />
                {name}
                {s.current.palette === i && <Check />}
              </button>
            ))}
          </div>
        )}
        {page === 'media' && (
          <>
            <p>
              Load an image or a looping, muted video onto deck {'AB'[s.set.side]}. Drop files on either
              preview to choose a deck.
            </p>
            <label className="option">
              <FolderOpen />
              Open local file
              <input type="file" accept="video/*,audio/*,image/*,.json" onChange={file} />
            </label>
            {media && (
              <>
                <p>{media.name}</p>
                <label className="setting">
                  Media opacity
                  <input
                    aria-label="Media opacity"
                    type="range"
                    min={0}
                    max={100}
                    value={media.amount}
                    onChange={(e) => {
                      media.amount = +e.target.value
                      s.redraw()
                    }}
                  />
                  {media.amount}%
                </label>
                <button
                  className="option"
                  onClick={() => {
                    s.clearMedia()
                    s.open(null)
                  }}
                >
                  <X />
                  Remove media
                </button>
              </>
            )}
            <p>
              Media stays in this tab. Loading a new scene replaces it. Sets store the flame settings only.
            </p>
          </>
        )}
        {page === 'audio' && (
          <>
            <p>
              {s.busy
                ? 'Waiting for audio…'
                : s.audio.name ||
                  'Choose a score or drop a song. Studio maps the music and lets you direct each section.'}
            </p>
            <fieldset disabled={s.busy}>
              <button className="option" onClick={() => s.listen('score')}>
                <Disc />
                Helix · Original score
              </button>
              <div className="sound-bank">
                {scores.map((track, i) => (
                  <button key={track.name} className="voice" onClick={() => s.listen(i)}>
                    <strong>{track.name}</strong>
                    <b>{track.bpm}</b>
                    <small>{track.description}</small>
                  </button>
                ))}
              </div>
              <label className="option">
                <FileAudio2 />
                Local audio file
                <input type="file" accept="audio/*" onChange={file} />
              </label>
              <button className="option" onClick={() => s.listen('mic')}>
                <Mic />
                Microphone / line in
              </button>
              {navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices && (
                <button className="option" onClick={() => s.listen('tab')}>
                  <AudioLines />
                  Shared tab audio
                </button>
              )}
              {s.audio.name && (
                <button
                  className="option"
                  onClick={() => {
                    s.silence()
                    s.open(null)
                  }}
                >
                  <X />
                  Disconnect audio
                </button>
              )}
            </fieldset>
            <p>
              The four synths play endlessly. Shape the sound in Studio → Score. Files stay on this device.
              Live inputs are silent on your speakers.
            </p>
          </>
        )}
        {page === 'set' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name')).trim()
                if (name) {
                  s.update({ name })
                  s.open(null)
                }
              }}
            >
              <input
                autoFocus
                name="name"
                required
                defaultValue={s.set.name}
                maxLength={38}
                aria-label="Set name"
              />
              <button className="control">Rename</button>
            </form>
            <button className="option" onClick={() => s.export()}>
              <Download />
              Export set
            </button>
            <label className="option">
              <FolderOpen />
              Replace set from file
              <input type="file" accept=".json" onChange={file} />
            </label>
            <p>
              This browser remembers one set, including saved scenes, decks, favorites and MIDI mappings.
              Export before opening another. Media files stay on your device.
            </p>
          </>
        )}
        {page === 'save' && (
          <>
            <p>
              Save the current flame on deck {'AB'[s.set.side]} to {s.set.name}. Local media and live audio
              are excluded.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name')).trim()
                if (name) s.save(name)
              }}
            >
              <input
                required
                name="name"
                autoFocus
                onFocus={(e) => e.target.select()}
                maxLength={32}
                aria-label="Scene name"
                defaultValue={s.current.name.slice(0, 26) + ' edit'}
              />
              <button className="control">Save</button>
            </form>
          </>
        )}
        {page === 'output' && (
          <>
            <button
              className="option"
              onClick={() => (s.controller ? s.closeController() : s.openController())}
            >
              <PanelsTopLeft />
              {s.controller ? 'Return to one screen' : 'Open controller tab'}
            </button>
            <p>
              Keep this tab as the clean output. Control the show from a second tab. Press O to reunite
              them.
            </p>
            <button className="option" onClick={() => s.output()}>
              <MonitorUp />
              {s.projection ? 'Focus' : 'Open'} projector window
            </button>
            {s.projection && (
              <button className="option" onClick={() => s.closeOutput()}>
                <X />
                Close projector
              </button>
            )}
            <button
              className="option"
              onClick={() => {
                s.open(null)
                s.fullscreen()
              }}
            >
              <Maximize />
              Full screen
            </button>
            <label className="setting">
              <Monitor />
              Resolution
              <select
                value={s.set.height}
                disabled={s.recording}
                onChange={(e) => s.resize(+e.target.value)}
              >
                {heights.map((h) => (
                  <option key={h} value={h}>
                    {Math.round((h * 16) / 9)} × {h}
                  </option>
                ))}
              </select>
            </label>
            <label className="setting">
              <Music2 />
              Record connected audio
              <input
                type="checkbox"
                checked={s.recordSound}
                disabled={s.recording}
                onChange={(e) => {
                  s.recordSound = e.target.checked
                  s.notify()
                }}
              />
            </label>
            <p>
              Double-click the projector for full screen. Recording captures the clean feed at the selected
              size. Connect audio before recording to include it.
            </p>
          </>
        )}
        {page === 'evolution' && (
          <>
            <Formula studio={s} />
            <button
              className={'option' + (s.evolving ? ' running' : '')}
              aria-pressed={s.evolving}
              onClick={() => {
                s.evolve()
                s.open(null)
              }}
            >
              <Disc />
              {s.evolving ? 'Stop evolving' : 'Start evolving'}
            </button>
            <label className="setting">
              Collection
              <select
                value={s.show.config.collection}
                onChange={(e) => {
                  const value = e.target.value
                  if (value === 'all' || value === 'classic' || value === 'filaments')
                    s.show.configure({ collection: value })
                }}
              >
                <option value="all">All forms</option>
                <option value="filaments">Filaments</option>
                <option value="classic">Classic</option>
              </select>
            </label>
            <label className="setting">
              Generation length
              <select
                value={s.show.config.period}
                onChange={(e) => s.show.configure({ period: +e.target.value })}
              >
                {[8, 16, 32, 64].map((n) => (
                  <option value={n} key={n}>
                    ~{n} beats
                  </option>
                ))}
              </select>
            </label>
            {(Object.keys(evolutionControls) as (keyof typeof evolutionControls)[]).map((k) => (
              <label className="setting evo-row" key={k}>
                {evolutionControls[k]}
                <input
                  type="range"
                  aria-label={evolutionControls[k]}
                  min={0}
                  max={100}
                  value={Math.round(100 * s.show.config[k])}
                  onChange={(e) => s.show.configure({ [k]: +e.target.value / 100 })}
                />
                <span>{Math.round(100 * s.show.config[k])}%</span>
              </label>
            ))}
            <p>
              Map mutation combines new transforms on the next generation. Auto zoom follows a slow drift
              and sustained sound. Favorite two or more scenes in a collection to choose the parents.
            </p>
            <button
              className="option"
              onClick={() => {
                s.cycle()
                s.open(null)
              }}
            >
              <ChevronRight />
              {s.autopilot ? 'Stop Drift' : 'Drift in library order'}
            </button>
          </>
        )}
        {page === 'settings' && (
          <>
            <button className="option" onClick={() => s.open('shortcuts')}>
              <Keyboard />
              Gestures & shortcuts
              <ChevronRight />
            </button>
            <button className="option" onClick={() => s.open('midi')}>
              <SlidersHorizontal />
              MIDI mapping
              <ChevronRight />
            </button>
            <button className="option" onClick={() => s.open('output')}>
              <Monitor />
              Output & recording
              <ChevronRight />
            </button>
            <button
              className="option"
              onClick={() => {
                s.echo()
                s.open(null)
              }}
            >
              <AudioLines />
              {s.gesture.state === 'off' ? 'Arm 8-beat gesture loop' : 'Clear gesture loop'}
            </button>
            <button className="option" onClick={() => s.open('evolution')}>
              <Disc />
              Evolution & beat accents
              <ChevronRight />
            </button>
            <label className="setting">
              Drift interval
              <select value={s.set.cycle} onChange={(e) => s.update({ cycle: +e.target.value })}>
                {[8, 16, 32, 64, 128].map((n) => (
                  <option key={n} value={n}>
                    {n} beats
                  </option>
                ))}
              </select>
            </label>
            <p>
              Drift cycles through your favorites when at least two are marked. Otherwise it plays the
              entire library.
            </p>
            {window.fmTrack && (
              <p>
                Google Analytics measures feature use. Your media, filenames and recordings stay on this device.
              </p>
            )}
          </>
        )}
        {page === 'midi' && (
          <>
            <p>
              {s.devices.length
                ? s.devices.join(' · ')
                : 'Connect a MIDI controller to map its continuous controls to this set.'}
            </p>
            <button className="option" onClick={() => s.connect()}>
              <SlidersHorizontal />
              Connect MIDI
            </button>
            {s.devices.length > 0 && (
              <button
                className="option"
                onClick={() => {
                  s.learn = true
                  s.open(null)
                }}
              >
                Learn controls
              </button>
            )}
            {Object.entries(s.set.mappings).map(([id, key]) => (
              <button
                key={id}
                className="option"
                onClick={() => {
                  const mappings = { ...s.set.mappings }
                  delete mappings[id]
                  s.update({ mappings })
                }}
              >
                CC {id.split(':')[1]} → {key.replace('0.', 'A · ').replace('1.', 'B · ')}
                <X />
              </button>
            ))}
          </>
        )}
        {s.note && (
          <p role="status" className="status">
            {s.note}
          </p>
        )}
      </div>
    </dialog>
  )
}
