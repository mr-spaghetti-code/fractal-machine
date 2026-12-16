import { createRoot } from 'react-dom/client'
import './index.css'
import './instrument.css'
import App from './App'
import { installSearch } from './direction/Discovery'
import search from './direction/discovery.wasm?url&inline'

try {
  installSearch(Uint8Array.from(atob(search.split(',')[1]), (c) => c.charCodeAt(0)))
} catch (error) {
  // Restricted browsers can still perform and replay existing formulas.
  console.warn('Formula search unavailable', error)
}
createRoot(document.getElementById('root')!).render(<App />)
