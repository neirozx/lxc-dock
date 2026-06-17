import { useEffect, useState, useRef } from 'react'
import type { WinManager } from '../store/WindowManager'
import { api, type Container } from '../hooks/useApi'

interface Props { wm: WinManager; winId: string; appProps?: Record<string, any> }

export default function LogViewer({ appProps }: Props) {
  const containerName = appProps?.container || ''
  const [containers, setContainers] = useState<Container[]>([])
  const [selected, setSelected] = useState(containerName)
  const [logs, setLogs] = useState('')
  const [loading, setLoading] = useState(false)
  const [lines, setLines] = useState(100)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [source, setSource] = useState('')
  const viewportRef = useRef<HTMLDivElement>(null)
  const ivRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!selected) {
      api<{ containers: Container[] }>('GET', '/api/containers').then(d => {
        if (d?.containers) setContainers(d.containers)
      })
    }
  }, [])

  useEffect(() => {
    if (!selected) return
    fetchLogs()
  }, [selected, lines])

  // Auto-refresh
  useEffect(() => {
    if (autoRefresh && selected) {
      ivRef.current = setInterval(fetchLogs, 3000)
    }
    return () => {
      if (ivRef.current) clearInterval(ivRef.current)
    }
  }, [autoRefresh, selected])

  async function fetchLogs() {
    if (!selected) return
    setLoading(true)
    const d = await api<{ logs: string; source: string }>('GET', `/api/containers/${encodeURIComponent(selected)}/logs?lines=${lines}`)
    if (d?.logs !== undefined) {
      setLogs(d.logs)
      setSource(d.source || 'journalctl')
    }
    setLoading(false)
  }

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (viewportRef.current && autoRefresh) {
      viewportRef.current.scrollTop = viewportRef.current.scrollHeight
    }
  }, [logs, autoRefresh])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', fontSize: 12 }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderBottom: '1px solid #1e2a3d', flexShrink: 0 }}>
        <span style={{ fontSize: 14 }}>📋</span>
        <span style={{ fontWeight: 600, color: '#e2e8f0', fontSize: 11 }}>Logs</span>

        {!containerName && (
          <select value={selected} onChange={e => setSelected(e.target.value)}
            style={{ background: '#0a0e17', border: '1px solid #1e2a3d', color: '#e2e8f0', padding: '2px 6px', borderRadius: 4, fontSize: 10, outline: 'none' }}
          >
            <option value="">Select...</option>
            {containers.map(c => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
        )}
        {containerName && (
          <span style={{ color: '#8896a6', fontSize: 10 }}>for <span style={{ color: '#3b82f6' }}>{containerName}</span></span>
        )}

        <span style={{ color: '#4a5568' }}>|</span>

        <span style={{ fontSize: 10, color: '#8896a6' }}>Lines:</span>
        {[50, 100, 200, 500].map(n => (
          <button key={n} onClick={() => setLines(n)}
            style={{
              padding: '1px 6px', borderRadius: 3, border: lines === n ? '1px solid #3b82f6' : '1px solid #1e2a3d',
              background: lines === n ? '#1e3a5f' : 'transparent', color: lines === n ? '#60a5fa' : '#8896a6',
              fontSize: 10, cursor: 'pointer',
            }}
          >{n}</button>
        ))}

        <div style={{ flex: 1 }} />

        <span style={{ fontSize: 9, color: '#4a5568' }}>Source: {source}</span>

        <button onClick={() => { setAutoRefresh(!autoRefresh); if (autoRefresh) { fetchLogs() } }}
          style={{
            padding: '2px 8px', borderRadius: 4, border: '1px solid #1e2a3d',
            background: autoRefresh ? '#1e3a5f' : 'transparent', color: autoRefresh ? '#60a5fa' : '#8896a6', fontSize: 10, cursor: 'pointer',
          }}
        >{autoRefresh ? '⏹ Stop' : '🔄 Live'}</button>

        <button onClick={fetchLogs}
          style={{ padding: '2px 8px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 11, cursor: 'pointer' }}
        >⟳</button>
      </div>

      {/* Log display */}
      {!selected ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8896a6', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 32, opacity: 0.3 }}>📋</span>
          <span>Select a container to view logs</span>
        </div>
      ) : (
        <div ref={viewportRef} style={{ flex: 1, overflow: 'auto', padding: 6, background: '#05080f' }}>
          {loading && !logs ? (
            <div style={{ color: '#4a5568', padding: 10 }}>Loading logs...</div>
          ) : logs ? (
            <pre style={{
              margin: 0, fontSize: 11, lineHeight: 1.4,
              color: '#c9d1d9', fontFamily: "'JetBrains Mono','Fira Code',monospace",
              whiteSpace: 'pre-wrap', wordBreak: 'break-all',
            }}>
              {logs}
            </pre>
          ) : (
            <div style={{ color: '#4a5568', padding: 10 }}>No logs available</div>
          )}
        </div>
      )}
    </div>
  )
}
