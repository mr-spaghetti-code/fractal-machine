const film = document.querySelector('video')
const start = document.querySelector('.reel button')
const cuts = [...document.querySelectorAll('.cuts a')]
const offset = url => Number(new URL(url).searchParams.get('t'))
const mark = () => {
  const current = cuts.findLast(link => offset(link.href) <= film.currentTime + 0.05)
  for (const link of cuts) {
    if (link === current) link.setAttribute('aria-current', 'time')
    else link.removeAttribute('aria-current')
  }
}
const play = () => film.play().catch(() => { start.hidden = false })
start.hidden = false
start.addEventListener('click', play)
film.addEventListener('play', () => { start.hidden = true })
film.addEventListener('timeupdate', mark)
const initial = offset(location.href)
if (initial > 0 && initial < 120) {
  film.preload = 'metadata'
  film.currentTime = initial
}
mark()
for (const link of cuts) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    film.currentTime = offset(link.href)
    history.replaceState(null, '', link.href)
    mark()
    play()
    if (film.getBoundingClientRect().top < 0) film.scrollIntoView({ block: 'center' })
  })
}
