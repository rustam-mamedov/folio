import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/newsreader/400.css'
import '@fontsource/newsreader/400-italic.css'
import '@fontsource/newsreader/500.css'
import '@fontsource/newsreader/600.css'
import '@fontsource/newsreader/600-italic.css'
import './styles/index.css'
import { App } from './App.jsx'
import welcomeText from './workspace/welcome.md?raw'
import { createWorkspace } from './workspace/workspace.js'

const bridge = window.folio
const workspace = createWorkspace({ bridge, welcomeText })

// Drafts are stored on the way out, so closing the window needs no questions.
window.addEventListener('beforeunload', (event) => {
  if (!workspace.storeNow()) event.preventDefault()
})
window.addEventListener('focus', () => workspace.refresh())

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App bridge={bridge} workspace={workspace} />
  </StrictMode>,
)
workspace.restore()
