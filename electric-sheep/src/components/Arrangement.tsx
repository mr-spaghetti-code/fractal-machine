import { useState } from 'react'
import { Play, Pause, Scissors, RotateCcw, X } from 'lucide-react'
import type { Studio } from '../Studio'
import { labels, markersOf, type Marker } from '../music/edit'
export function Arrangement({ studio: s }: { studio: Studio }) {
  const { audio, show } = s
  const map = audio.music.map
  const [miss, error] = useState(false)
  if (!map) return <p>Open a local track to edit its sections.</p>
  const parts = map.sections
  const playing = audio.music.signal.section
  const edit = (fn: (markers: Marker[]) => void) => {
    const markers = markersOf(parts)
    fn(markers)
    error(false)
    show.changeMap(markers)
  }
  return (
    <>
      <p>
        Jump to a time, change a section or pin a scene. A build gathers tension. A drop releases it. Splits
        snap to the nearest detected beat.
      </p>
      <div className="map-tools">
        <button
          className="control"
          onClick={() => s.play()}
          aria-label={s.playing ? 'Pause audio' : 'Play audio'}
        >
          {s.playing ? <Pause /> : <Play />}
        </button>
        <button className="control" onClick={() => error(!show.split())}>
          <Scissors />
          Split here
        </button>
        <button
          className="control"
          disabled={!show.config.marks[show.source]}
          onClick={() => {
            error(false)
            show.changeMap()
          }}
        >
          <RotateCcw />
          Restore
        </button>
      </div>
      {miss && <p role="status">Move further from an existing boundary to split.</p>}
      <div className="parts">
        {parts.map(({ start, label }, i) => {
          const scene = show.director.score[i]?.sceneId
          const name = s.library.find((sc) => sc.id === scene)?.name
          return (
            <div key={start} className={i === playing ? 'here' : ''}>
              <button
                title="Seek to section"
                aria-label={'Seek to section ' + (i + 1)}
                onClick={() => {
                  show.selection = -1
                  show.looping = false
                  show.seek(start)
                  error(false)
                }}
              >
                {Math.floor(start / 60)}:{String(Math.floor(start % 60)).padStart(2, '0')}
              </button>
              <select
                aria-label={'Type for section ' + (i + 1)}
                value={label}
                onChange={(e) => edit((markers) => (markers[i].label = e.target.value as Marker['label']))}
              >
                {labels.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <select
                aria-label={'Scene for section ' + (i + 1)}
                value={show.assignments[i] ?? ''}
                onChange={(e) => show.assign(i, e.target.value)}
              >
                <option value="">Auto · {name}</option>
                {s.library.map((sc) => (
                  <option value={sc.id} key={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
              <button
                aria-label={'Merge section ' + (i + 1) + ' into previous'}
                title="Merge into previous section"
                disabled={!i}
                onClick={() => edit((markers) => markers.splice(i, 1))}
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
      <button
        className="option"
        onClick={() => {
          if (!s.frame.media.some(Boolean)) show.follow(true)
          s.open(null)
        }}
      >
        Follow this score
      </button>
    </>
  )
}
