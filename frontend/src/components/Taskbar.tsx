import { useState, useEffect, useRef } from 'react'
import type { WinManager } from '../store/WindowManager'
import { getApps } from '../apps/AppRegistry'

interface Props { wm: WinManager }

export default function Taskbar({ wm }: Props) {
  const [clock, setClock] = useState('')
  const [dateStr, setDateStr] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const tick = () => {
      const d = new Date()
      setClock(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
      setDateStr(d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))
    }
    tick()
    const iv = setInterval(tick, 10000)
    return () => clearInterval(iv)
  }, [])

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return
    const handler = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    setTimeout(() => {
      document.addEventListener('mousedown', handler)
      document.addEventListener('touchstart', handler)
    }, 0)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('touchstart', handler)
    }
  }, [menuOpen])

  const apps = getApps()

  // Group apps
  const systemApps = apps.filter(a => ['monitor', 'containers', 'images'].includes(a.id))
  const manageApps = apps.filter(a => ['files', 'snapshots', 'logs'].includes(a.id))
  const createApps = apps.filter(a => ['create-wizard', 'terminal'].includes(a.id))

  const openApp = (app: typeof apps[0]) => {
    wm.open(app.id, app.title, app.icon, { w: app.w, h: app.h })
    setMenuOpen(false)
  }

  return (
    <>
      {/* Start Menu — Windows 11 style */}
      {menuOpen && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            bottom: 52,
            left: 8,
            width: 360,
            maxHeight: '70vh',
            background: 'rgba(12, 18, 30, 0.96)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12,
            boxShadow: '0 12px 64px rgba(0,0,0,.7)',
            padding: 0,
            overflow: 'hidden',
            zIndex: 9999,
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* User header */}
          <div style={{
            padding: '14px 16px 12px',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
            display: 'flex', alignItems: 'center', gap: 12,
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: 8,
              background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 700, color: '#fff',
            }}>L</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>LXC Dock</div>
              <div style={{ fontSize: 10, color: '#4a5568' }}>{dateStr}</div>
            </div>
          </div>

          {/* Search bar */}
          <div style={{ padding: '8px 12px' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 10px', borderRadius: 8,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.06)',
            }}>
              <span style={{ fontSize: 12, color: '#4a5568' }}>🔍</span>
              <span style={{ fontSize: 11, color: '#4a5568' }}>Search apps...</span>
            </div>
          </div>

          {/* Pinned / Favorites */}
          <div style={{ padding: '4px 12px 8px' }}>
            <div style={{ fontSize: 9, color: '#4a5568', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Pinned</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
              {apps.slice(0, 8).map(app => (
                <button key={app.id} onClick={() => openApp(app)}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                    padding: '8px 4px', borderRadius: 8, border: 'none',
                    background: 'transparent', color: '#e2e8f0', fontSize: 10,
                    cursor: 'pointer', transition: 'all .12s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                >
                  <span style={{ fontSize: 22 }}>{app.icon}</span>
                  <span style={{ textAlign: 'center', lineHeight: 1.2 }}>{app.title}</span>
                </button>
              ))}
            </div>
          </div>

          {/* All apps list */}
          <div style={{ flex: 1, overflow: 'auto', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            {/* System */}
            <div style={{ padding: '6px 12px 2px' }}>
              <div style={{ fontSize: 9, color: '#4a5568', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>⚙️ System</div>
            </div>
            {systemApps.map(app => (
              <AppRow key={app.id} app={app} onClick={() => openApp(app)} />
            ))}

            {/* Management */}
            <div style={{ padding: '6px 12px 2px', marginTop: 2 }}>
              <div style={{ fontSize: 9, color: '#4a5568', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>📁 Management</div>
            </div>
            {manageApps.map(app => (
              <AppRow key={app.id} app={app} onClick={() => openApp(app)} />
            ))}

            {/* Creation */}
            <div style={{ padding: '6px 12px 2px', marginTop: 2 }}>
              <div style={{ fontSize: 9, color: '#4a5568', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>🛠️ Tools</div>
            </div>
            {createApps.map(app => (
              <AppRow key={app.id} app={app} onClick={() => openApp(app)} />
            ))}
          </div>

          {/* Bottom actions */}
          <div style={{
            padding: '8px 12px', borderTop: '1px solid rgba(255,255,255,0.06)',
            display: 'flex', gap: 4,
          }}>
            <button onClick={() => { setMenuOpen(false); wm.open('monitor', 'System Monitor', '📊', { w: 600, h: 400 }) }}
              style={{
                flex: 1, padding: '6px 8px', borderRadius: 6, border: 'none',
                background: 'transparent', color: '#8896a6', fontSize: 10, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.color = '#e2e8f0' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#8896a6' }}
            >📊 System Monitor</button>
          </div>
        </div>
      )}

      {/* Taskbar */}
      <div
        style={{
          height: 44,
          background: 'rgba(10, 14, 23, 0.92)',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          display: 'flex',
          alignItems: 'center',
          padding: '0 6px',
          gap: 2,
          flexShrink: 0,
          zIndex: 100,
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      >
        {/* Start Button — Windows logo style */}
        <button
          onClick={() => setMenuOpen(o => !o)}
          title="Start"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 38, height: 38, border: 'none', borderRadius: 8,
            background: menuOpen ? 'rgba(59,130,246,0.2)' : 'transparent',
            color: menuOpen ? '#60a5fa' : '#8896a6',
            fontSize: 20, fontWeight: 700, cursor: 'pointer',
            transition: 'all .12s',
          }}
          onMouseEnter={e => { if (!menuOpen) { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#e2e8f0' } }}
          onMouseLeave={e => { if (!menuOpen) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#8896a6' } }}
        >
          ◉
        </button>

        {/* Search / App launcher */}
        <button
          onClick={() => { wm.open('terminal', 'Terminal', '', { w: 800, h: 420 }) }}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '4px 12px', border: '1px solid rgba(255,255,255,0.06)',
            borderRadius: 20, background: 'rgba(255,255,255,0.03)',
            color: '#4a5568', fontSize: 11, cursor: 'pointer',
            height: 28, minWidth: 100,
          }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; e.currentTarget.style.background = 'rgba(255,255,255,0.03)' }}
        >
          <span style={{ fontSize: 12 }}>🔍</span>
          <span>Type to run...</span>
        </button>

        {/* Running Windows */}
        <div style={{ display: 'flex', gap: 2, flex: 1, overflowX: 'auto', overflowY: 'hidden', margin: '0 2px', scrollbarWidth: 'none' }}>
          {wm.windows.map(win => (
            <button
              key={win.id}
              onClick={() => {
                if (win.minimized) wm.focus(win.id)
                else wm.minimize(win.id)
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                padding: '4px 8px', border: 'none', borderRadius: 4,
                background: win.z === wm.topWindow?.z && !win.minimized ? 'rgba(59,130,246,0.15)' : 'transparent',
                color: win.minimized ? '#4a5568' : '#e2e8f0',
                fontSize: 11, cursor: 'pointer', whiteSpace: 'nowrap',
                height: 32, flexShrink: 0,
                WebkitTapHighlightColor: 'transparent',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = win.z === wm.topWindow?.z && !win.minimized ? 'rgba(59,130,246,0.2)' : 'rgba(255,255,255,0.06)' }}
              onMouseLeave={e => { e.currentTarget.style.background = win.z === wm.topWindow?.z && !win.minimized ? 'rgba(59,130,246,0.15)' : 'transparent' }}
            >
              <span style={{ fontSize: 13 }}>{win.icon}</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 80 }}>{win.title}</span>
            </button>
          ))}
          {wm.windows.length === 0 && (
            <span style={{ fontSize: 10, color: '#4a5568', padding: '0 8px', alignSelf: 'center' }}>
              No open windows
            </span>
          )}
        </div>

        {/* System Tray */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6, color: '#8896a6',
          fontSize: 10, flexShrink: 0, padding: '0 4px 0 8px',
          borderLeft: '1px solid rgba(255,255,255,0.06)',
          height: 28,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', flexShrink: 0 }} />
          <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums', color: '#e2e8f0' }}>{clock}</span>
        </div>
      </div>
    </>
  )
}

function AppRow({ app, onClick }: { app: ReturnType<typeof getApps>[0]; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 10,
        width: '100%', padding: '6px 12px', border: 'none',
        background: 'transparent', color: '#e2e8f0', fontSize: 12,
        cursor: 'pointer', textAlign: 'left',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
    >
      <span style={{ fontSize: 18, width: 28, textAlign: 'center' }}>{app.icon}</span>
      <div>
        <div style={{ fontWeight: 500, fontSize: 12 }}>{app.title}</div>
        <div style={{ fontSize: 9, color: '#4a5568' }}>Click to open</div>
      </div>
    </button>
  )
}
