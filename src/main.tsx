import '@fontsource-variable/instrument-sans'
import { createRoot } from 'react-dom/client'
import { hash } from './arrival'
import { App } from './App'
import { startLive } from './live'
import './styles.css'

startLive(hash)
createRoot(document.getElementById('root')!).render(<App />)
