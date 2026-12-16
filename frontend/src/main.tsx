import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are bundled (not loaded from Google) so the desktop app looks the same offline.
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './index.css'
import App from './App.tsx'
import { Landing } from './landing/Landing.tsx'
import { AuthGate } from './components/auth/AuthGate.tsx'

// Two surfaces, one bundle: the marketing page at "/", the workspace at "/app".
// The desktop app (window.__LEXIS__ set by the app shell) always opens the workspace.
const isApp = window.location.pathname.startsWith('/app') || !!window.__LEXIS__
if (!isApp) document.documentElement.classList.remove('dark')
// The workspace is a fixed app frame: only its panels scroll, never the page itself (see .lx-app in index.css).
else document.documentElement.classList.add('lx-app')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isApp ? <AuthGate><App /></AuthGate> : <Landing />}
  </StrictMode>,
)

// React now owns the loading screen (AuthGate); drop the pre-JS splash styles.
document.documentElement.classList.remove('lx-boot')
