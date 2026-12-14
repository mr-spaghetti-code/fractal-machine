export type LocalMedia = {
  element: HTMLImageElement | HTMLVideoElement
  aspect: number
  name: string
  amount: number
  release: () => void
}

export async function openMedia(file: File): Promise<LocalMedia> {
  const url = URL.createObjectURL(file)
  const element = file.type.startsWith('video/') ? document.createElement('video') : new Image()
  const release = () => {
    if (element instanceof HTMLVideoElement) element.pause()
    element.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
  try {
    let aspect = 1
    if (element instanceof HTMLVideoElement) {
      element.loop = element.muted = element.playsInline = true
      element.src = url
      await element.play()
      aspect = element.videoWidth / element.videoHeight
    } else {
      element.src = url
      await element.decode()
      aspect = element.naturalWidth / element.naturalHeight
    }
    return { name: file.name, aspect, element, amount: 100, release }
  } catch {
    release()
    throw Error('Unsupported media format')
  }
}
