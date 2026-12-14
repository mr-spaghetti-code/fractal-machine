// Only the single-file distribution embeds assets. The normal Vite build
// retains URLs so browsers can cache the fonts, score and library separately.
export function asset(path: string) {
  return (window as Window & { __fm?: Record<string, string> }).__fm?.[path] ?? path
}

// The guide lives online, even when the instrument runs from the portable file.
export const guideURL = globalThis.location?.protocol === 'file:' ? 'https://www.fractalmachine.xyz/guide/' : '/guide/'
