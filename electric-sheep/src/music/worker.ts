import { analyzePCM } from './analysis.ts'

self.onmessage = (e: MessageEvent<Float32Array[]>) => {
  const [pcm, right] = e.data
  if (right) {
    // Keep anti-phase stereo audible instead of cancelling both channels.
    let cross = 0,
      power = 0
    for (let i = 0; i < pcm.length; i += 13) {
      cross += pcm[i] * right[i]
      power += pcm[i] * pcm[i] + right[i] * right[i]
    }
    const polarity = cross < -0.3 * power ? -1 : 1
    for (let i = 0; i < pcm.length; i++) pcm[i] = 0.5 * (pcm[i] + right[i] * polarity)
  }
  const map = analyzePCM(pcm)
  const transfer: Transferable[] = []
  for (const array of Object.values(map)) if (array instanceof Float32Array) transfer.push(array.buffer)
  self.postMessage(map, { transfer })
}
