import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { CreatePage } from './pages/CreatePage'
import { DashboardPage } from './pages/DashboardPage'
import { DevicePage } from './pages/DevicePage'
import { LibraryPage } from './pages/LibraryPage'
import { FindPage } from './pages/FindPage'
import { LocalWebuiHelpPage } from './pages/LocalWebuiHelpPage'
import {ImageToolRoute} from './components/ImageToolRoute'
import { ToolRoute, type ToolLoader } from './components/ToolRoute'
import { loadCreationFont } from './data/creationFonts'

let readyEditor: Awaited<ReturnType<ToolLoader>>['default'] | undefined
let loadingEditor: ReturnType<ToolLoader> | undefined
const loadEditor: ToolLoader = () => loadingEditor ??= import('./pages/LeaferEditorPage').then(module => {
  readyEditor = module.LeaferEditorPage
  return { default: readyEditor }
}).catch(error => {
  loadingEditor = undefined
  throw error
})

function useCreationPreload() {
  const { pathname } = useLocation()
  const eligible = pathname === '/' || pathname === '/create'
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!eligible || connection?.saveData) return

    const warmFonts = import.meta.env.MODE === 'static'
    let active = true, painted = false
    let next: 'editor' | 'fusion' | undefined = 'editor'
    let cancelIdle: (() => void) | undefined
    const schedule = () => {
      if (!active || !painted || !next || cancelIdle || document.hidden || !navigator.onLine) return
      const preload = () => {
        cancelIdle = undefined
        if (!active || document.hidden || !navigator.onLine) return
        const task = next
        next = undefined
        if (task === 'editor') {
          const editor = loadEditor()
          const primary = warmFonts ? loadCreationFont('pixelBody') : undefined
          // The larger small-screen font can wait until the editor and common font are ready.
          void Promise.allSettled([editor, primary]).then(() => {
            if (warmFonts) {
              next = 'fusion'
              schedule()
            }
          })
        } else if (task === 'fusion') {
          void loadCreationFont('pixelFusion').catch(() => {})
        }
      }
      if (typeof window.requestIdleCallback === 'function') {
        const idle = window.requestIdleCallback(preload)
        cancelIdle = () => window.cancelIdleCallback(idle)
      } else {
        const timer = window.setTimeout(preload, 100)
        cancelIdle = () => window.clearTimeout(timer)
      }
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { painted = true; schedule() })
    })
    document.addEventListener('visibilitychange', schedule)
    window.addEventListener('online', schedule)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', schedule)
      window.removeEventListener('online', schedule)
      cancelAnimationFrame(frame)
      cancelIdle?.()
    }
  }, [eligible])
}

export function App() {
  useCreationPreload()
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/image" element={<ImageToolRoute />} />
        <Route path="/create" element={<CreatePage />} />
        <Route path="/create/canvas/:templateId" element={<ToolRoute name="创作画板" load={loadEditor} loaded={readyEditor} />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/device/*" element={<DevicePage />} />
        <Route path="/find" element={<FindPage />} />
        <Route path="/help/local-webui" element={<LocalWebuiHelpPage />} />
        <Route path="/preferences" element={<Navigate to="/device?tab=preferences" replace />} />
        <Route path="/lab" element={<Navigate to="/device?tab=test" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}
