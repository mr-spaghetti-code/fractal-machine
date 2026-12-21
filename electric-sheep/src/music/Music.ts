import { track } from '../analytics'
import AnalysisWorker from './worker.ts?worker&inline'
import { Live } from './Live'
import { sampleSong } from './playback'
import { emptySignal, type SongMap, type MusicStatus } from './types'

// Short, transferable buffers keep the FFT worker off the render path.
// The media element starts playing immediately through the live path.
export class Music {
  signal = emptySignal()
  original?: SongMap
  map?: SongMap
  status: MusicStatus = 'idle'
  private live = new Live()
  private worker?: Worker
  private serial = 0

  stop() {
    this.serial++
    this.worker?.terminate()
    this.worker = undefined
    this.original = this.map = undefined
    this.status = 'idle'
    Object.assign(this.signal, emptySignal())
    this.live = new Live()
  }

  async analyze(source: File | string, notify: () => void = () => {}, duration?: number) {
    const id = ++this.serial
    this.original = this.map = undefined
    this.worker?.terminate()
    this.worker = undefined
    this.status = 'analyzing'
    notify()
    try {
      if ((duration && duration > 1200) || (typeof source !== 'string' && source.size > 250 * 1024 * 1024))
        throw Error('Use live analysis for long recordings')
      // Only built-in score URLs enter this branch. Imported audio is read
      // directly with File.arrayBuffer and never submitted over the network.
      const bytes = await (typeof source === 'string'
        ? fetch(source).then((r) => r.arrayBuffer())
        : source.arrayBuffer())
      if (this.serial !== id) return
      const decoded = await new OfflineAudioContext(1, 1, 12000).decodeAudioData(bytes)
      if (this.serial !== id) return
      if (decoded.duration > 1200) throw Error('Use live analysis for long recordings')
      // Native channel copies keep JavaScript iteration off the UI thread.
      const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, i) => {
        const pcm = new Float32Array(decoded.length)
        decoded.copyFromChannel(pcm, i)
        return pcm
      })
      const worker = (this.worker = new AnalysisWorker())
      const finish = (map?: SongMap) => {
        worker.terminate()
        if (this.serial !== id) return
        this.worker = undefined
        this.original = this.map = map
        this.status = map ? 'ready' : 'live'
        track('audio_analysis', { analysis_mode: map ? 'mapped' : 'live' })
        notify()
      }
      worker.onmessage = (event: MessageEvent<SongMap>) => finish(event.data)
      worker.onerror = () => finish()
      worker.onmessageerror = () => finish()
      worker.postMessage(
        channels,
        channels.map((c) => c.buffer),
      )
    } catch {
      if (this.serial !== id) return
      this.worker?.terminate()
      this.worker = undefined
      this.status = 'live'
      track('audio_analysis', { analysis_mode: 'live' })
      notify()
    }
  }

  measure(analyzer: AnalyserNode, time?: number) {
    if (this.status === 'idle') this.status = 'live'
    if (this.map && time !== undefined) return sampleSong(this.map, time, this.signal)
    this.live.measure(analyzer, this.signal)
    return this.signal
  }
}
