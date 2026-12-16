import { useEffect, useRef } from 'react'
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

const loadEditor: ToolLoader = () => import('./pages/LeaferEditorPage').then(module => ({ default: module.LeaferEditorPage }))

function useCreationPreload() {
  const { pathname } = useLocation()
  const visitedDashboard = useRef(false)
  const cached = useRef(new Set<string>())
  const eligible = pathname === '/' || (pathname === '/create' && visitedDashboard.current)
  useEffect(() => {
    if (pathname === '/') visitedDashboard.current = true
  }, [pathname])
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!eligible || connection?.saveData) return
    const files = document.querySelector<HTMLMetaElement>('meta[name="inktag-creation-preload"]')?.content.split(' ') ?? []
    const remaining = files.filter(file => file && !cached.current.has(file))
    if (!remaining.length) return
    let active = true, painted = false, loading = false, frame = 0
    let cancelIdle: (() => void) | undefined
    const schedule = () => {
      if (!active || !painted || loading || cancelIdle || document.hidden || !navigator.onLine || !remaining.length) return
      const preload = () => {
        cancelIdle = undefined
        if (!active || document.hidden || !navigator.onLine) return
        const file = remaining.shift()!
        loading = true
        // Warm the ordinary HTTP cache without running the editor or decoding fonts.
        void fetch(new URL(file, document.baseURI), { cache: 'force-cache', priority: 'low' }).then(async response => {
          if (response.ok) {
            await response.arrayBuffer()
            cached.current.add(file)
          }
        }).catch(() => {}).finally(() => {
          loading = false
          schedule()
        })
      }
      if (typeof window.requestIdleCallback === 'function') {
        const idle = window.requestIdleCallback(preload)
        cancelIdle = () => window.cancelIdleCallback(idle)
      } else {
        const timer = window.setTimeout(preload, 100)
        cancelIdle = () => window.clearTimeout(timer)
      }
    }
    const afterLoad = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => { painted = true; schedule() })
      })
    }
    if (document.readyState === 'complete') afterLoad()
    else window.addEventListener('load', afterLoad, { once: true })
    document.addEventListener('visibilitychange', schedule)
    window.addEventListener('online', schedule)
    return () => {
      active = false
      window.removeEventListener('load', afterLoad)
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
        <Route path="/create/canvas/:templateId" element={<ToolRoute name="创作画板" load={loadEditor} />} />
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
