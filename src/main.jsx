import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import 'highlight.js/styles/github-dark-dimmed.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/newsreader/400.css'
import '@fontsource/newsreader/500.css'
import '@fontsource/newsreader/600.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode><App /></StrictMode>,
)
