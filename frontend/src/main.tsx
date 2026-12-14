import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Landing } from './landing/Landing.tsx'
import { AuthGate } from './components/auth/AuthGate.tsx'

// Two surfaces, one bundle: the marketing page at "/", the workspace at "/app".
const isApp = window.location.pathname.startsWith('/app')
if (!isApp) document.documentElement.classList.remove('dark')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isApp ? <AuthGate><App /></AuthGate> : <Landing />}
  </StrictMode>,
)
