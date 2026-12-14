// Only the single-file distribution embeds assets. The normal Vite build
// retains URLs so browsers can cache the fonts, score and library separately.
export function asset(path: string) {
  return (window as Window & { __fm?: Record<string, string> }).__fm?.[path] ?? path
}
