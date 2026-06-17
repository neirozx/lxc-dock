import { useState, useEffect } from 'react'
import { useWindowManager } from './store/WindowManager'
import { getApp } from './apps/AppRegistry'
import Desktop from './components/Desktop'
import Taskbar from './components/Taskbar'
import Window from './components/Window'

export default function App() {
  const wm = useWindowManager()

  // ── Dynamic viewport height (fix mobile address bar issue) ──
  const [winH, setWinH] = useState(() => window.innerHeight)
  useEffect(() => {
    const onResize = () => setWinH(window.innerHeight)
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', () => setTimeout(onResize, 200))
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: winH, overflow: 'hidden' }}>
      {/* Desktop + Windows */}
      <Desktop wm={wm} />

      {/* Floating Windows (rendered above desktop, below taskbar) */}
      {wm.windows.map(win => {
        const appDef = getApp(win.appId)
        if (!appDef) return null
        const Component = appDef.component
        return (
          <Window key={win.id} win={win} wm={wm}>
            <Component wm={wm} winId={win.id} appProps={win.props} />
          </Window>
        )
      })}

      {/* Taskbar */}
      <Taskbar wm={wm} />
    </div>
  )
}
