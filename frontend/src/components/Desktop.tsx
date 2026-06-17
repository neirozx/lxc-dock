import { useEffect, useRef, useState } from 'react'
import type { WinManager } from '../store/WindowManager'
import type { HostInfo } from '../hooks/useApi'
import { api } from '../hooks/useApi'
import { getApps } from '../apps/AppRegistry'

interface Props { wm: WinManager }

export default function Desktop({ wm }: Props) {
  const [host, setHost] = useState<HostInfo | null>(null)
  const lastTapRef = useRef(0)

  useEffect(() => {
    api<HostInfo>('GET', '/api/host').then(setHost)
    const iv = setInterval(() => api<HostInfo>('GET', '/api/host').then(setHost), 15000)
    return () => clearInterval(iv)
  }, [])

  const apps = getApps()

  const openMonitor = () => wm.open('monitor', 'System Monitor', '📊', { w: 600, h: 400 })

  const handleDoubleTap = () => {
    const now = Date.now()
    if (now - lastTapRef.current < 400) {
      openMonitor()
    }
    lastTapRef.current = now
  }

  return (
    <div
      style={{
        flex: 1, position: 'relative', overflow: 'hidden', minHeight: 0,
        background: 'radial-gradient(ellipse at 50% 30%, #0f1a2e, #060a10)',
        display: 'flex', flexDirection: 'column',
      }}
      onDoubleClick={openMonitor}
      onTouchEnd={handleDoubleTap}
    >
      {/* Desktop content area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '12px 16px', overflow: 'auto' }}>

        {/* Top bar: host info */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginBottom: 8, flexShrink: 0 }}>
          {host && (
            <>
              <MiniStat label="Running" value={String(host.containers.running)} color="#22c55e" />
              <MiniStat label="Stopped" value={String(host.containers.stopped)} color="#ef4444" />
              <MiniStat label="CPU" value={`${host.cpus} cores`} color="#60a5fa" />
              <MiniStat label="Memory" value={host.memory ? `${Math.round(host.memory.used / 1073741824)}/${Math.round(host.memory.total / 1073741824)}GB` : '-'} color="#eab308" />
            </>
          )}
        </div>

        {/* Desktop icons grid — all apps */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
          gap: 12,
          padding: '8px 0',
          maxWidth: 500,
        }}>
          {apps.map(app => (
            <DesktopIcon
              key={app.id}
              icon={app.icon}
              label={app.title}
              onClick={() => wm.open(app.id, app.title, app.icon, { w: app.w, h: app.h })}
            />
          ))}
        </div>

        {/* Bottom: welcome message */}
        <div style={{ marginTop: 'auto', textAlign: 'center', padding: '20px 0', pointerEvents: 'none' }}>
          <div style={{ fontSize: 11, color: '#4a5568' }}>
            {host ? `${host.hostname} · ${host.containers.total} total containers` : 'Loading...'}
          </div>
        </div>
      </div>

      {/* Wallpaper grid pattern */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.12,
        backgroundImage: `radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)`,
        backgroundSize: '28px 28px',
      }} />
    </div>
  )
}

function DesktopIcon({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        padding: '8px 4px', border: '1px solid transparent', borderRadius: 8,
        background: 'transparent', color: '#e2e8f0', fontSize: 11, cursor: 'pointer',
        transition: 'all .12s', textAlign: 'center',
        minWidth: 0,
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = 'rgba(255,255,255,0.04)'
        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = 'transparent'
        e.currentTarget.style.borderColor = 'transparent'
      }}
    >
      <span style={{ fontSize: 26, lineHeight: 1 }}>{icon}</span>
      <span style={{
        fontSize: 10, lineHeight: 1.2, overflow: 'hidden',
        textOverflow: 'ellipsis', wordBreak: 'break-word',
        maxWidth: '100%',
      }}>{label}</span>
    </button>
  )
}

function MiniStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#4a5568' }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: color }} />
      <span>{label}:</span>
      <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{value}</span>
    </div>
  )
}
