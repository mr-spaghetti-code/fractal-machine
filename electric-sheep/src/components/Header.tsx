import { asset, guideURL } from '../assets'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  AudioLines,
  ChevronDown,
  Folder,
  Monitor,
  Pause,
  Play,
  Settings2,
  SkipBack,
  Square,
} from 'lucide-react'
import { clockText } from '../session'
import { clamp } from '../scenes'
import type { Studio } from '../Studio'

function Tempo({ studio: s }: { studio: Studio }) {
  const [value, setValue] = useState<string | null>(null)
  const marks = useRef<HTMLDivElement>(null)
  const timer = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let beat = -1,
      seconds = -1
    function paint() {
      const b = Math.floor(s.frame.beat) % 4
      if (beat !== b) {
        beat = b
        marks.current?.querySelectorAll('i').forEach((e, i) => e.classList.toggle('lit', i === beat))
      }
      if (timer.current && seconds !== Math.floor(s.elapsed)) {
        seconds = Math.floor(s.elapsed)
        timer.current.textContent = clockText(seconds)
      }
    }
    s.meters.add(paint)
    return () => {
      s.meters.delete(paint)
    }
  }, [s])
  return (
    <div className="transport" data-nosnippet="">
      <button className="icon rewind" title="Rewind" aria-label="Rewind" onClick={() => s.rewind()}>
        <SkipBack size={16} fill="currentColor" />
      </button>
      <button
        className="play"
        title="Play / Pause (Space)"
        aria-label={s.playing ? 'Pause' : 'Play'}
        onClick={() => s.play()}
      >
        {s.playing ? (
          <Pause size={16} strokeWidth={3} fill="currentColor" />
        ) : (
          <Play size={17} fill="currentColor" />
        )}
      </button>
      <span className="timer" ref={timer}>
        {clockText(s.elapsed)}
      </span>
      <i className="seam" />
      <div className="beat" ref={marks}>
        <i />
        <i />
        <i />
        <i />
      </div>
      <label className="bpm">
        <input
          aria-label="Tempo"
          inputMode="numeric"
          value={value ?? ((s.show.locked() && s.show.syncTempo) || s.set.bpm)}
          maxLength={3}
          onClick={(e) => e.currentTarget.select()}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
          onBlur={() => {
            if (value) s.update({ bpm: clamp(+value, 40, 240) })
            setValue(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              setValue(null)
              s.update({
                bpm: clamp(
                  ((s.show.locked() && s.show.syncTempo) || s.set.bpm) + (e.key === 'ArrowUp' ? 1 : -1),
                  40,
                  240,
                ),
              })
            }
          }}
        />
        BPM
      </label>
      <button className="tap control" title="Tap tempo (T)" onClick={() => s.tap()}>
        Tap
      </button>
    </div>
  )
}
export function Header({ studio: s }: { studio: Studio }) {
  const time = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!s.recording) return
    let last = -1
    const step = () => {
      const t = Math.floor((performance.now() - s.recordStart) / 1000)
      if (t !== last && time.current) {
        time.current.textContent = clockText(t)
        last = t
      }
    }
    s.meters.add(step)
    return () => {
      s.meters.delete(step)
    }
  }, [s, s.recording])
  return (
    <header>
      <div className="brand-side">
        <h1>
          <a href={guideURL} target="_blank" rel="noopener" title="Read the Fractal Machine field guide">
            <img src={asset('/mark.svg')} alt="" />
            Fractal Machine
          </a>
        </h1>
        <i className="seam" />
        <button
          className="set-btn"
          aria-label="Set menu"
          title={s.set.name + ' · Open, rename or export set'}
          onClick={() => s.open('set')}
        >
          <Folder size={16} />
          <span data-nosnippet="">{s.set.name}</span>
          <ChevronDown size={13} />
        </button>
      </div>
      <Tempo studio={s} />
      <div className="tools" data-nosnippet="">
        <button
          className={'control audio-btn ' + (s.audio.name ? 'on' : '')}
          aria-label="Audio input"
          title="Audio input"
          onClick={() => s.open('audio')}
        >
          <AudioLines />
          <span>Audio</span>
          <ChevronDown size={13} />
        </button>
        <button
          className={'control rec ' + (s.recording ? 'recording' : '')}
          aria-label={s.recording ? 'Stop recording' : 'Record video'}
          title={s.recording ? 'Stop and download video' : 'Record video'}
          onClick={() => s.record()}
        >
          {s.recording ? (
            <>
              <Square size={12} fill="currentColor" />
              <span ref={time}>00:00:00</span>
            </>
          ) : (
            <>
              <i />
              <span>Rec</span>
            </>
          )}
        </button>
        <button
          className={'control output ' + (s.projection || s.controller ? 'on' : '')}
          aria-label="Output options"
          onClick={() => s.open('output')}
        >
          <Monitor />
          <span>Output</span>
          <ArrowUpRight size={14} />
        </button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={() => s.open('settings')}>
          <Settings2 size={19} />
        </button>
      </div>
    </header>
  )
}
