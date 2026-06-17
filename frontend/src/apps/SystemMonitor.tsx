import { useEffect, useState } from 'react'
import { api, fmtBytes, type HostInfo } from '../hooks/useApi'

export default function SystemMonitor() {
  const [host, setHost] = useState<HostInfo | null>(null)

  useEffect(() => {
    api<HostInfo>('GET', '/api/host').then(setHost)
    const iv = setInterval(() => api<HostInfo>('GET', '/api/host').then(setHost), 5000)
    return () => clearInterval(iv)
  }, [])

  const h = host
  if (!h) return <div style={{ padding: 20, color: '#8896a6', fontSize: 13 }}>Loading...</div>

  const mp = h.memory.total ? ((h.memory.used / h.memory.total) * 100).toFixed(1) : '0'
  const dp = h.disk.size ? parseInt(h.disk.usage_percent || '0') : 0

  return (
    <div style={{ padding: 14, overflow: 'auto', width: '100%', fontSize: 12 }}>
      {/* Hostname */}
      <div style={{ marginBottom: 14, textAlign: 'center' }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{h.hostname}</div>
        <div style={{ fontSize: 11, color: '#8896a6' }}>{h.cpus} CPU cores · {h.containers.running} running / {h.containers.stopped} stopped</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
        {/* Memory */}
        <div style={{ background: '#0a0e17', borderRadius: 6, padding: 12, border: '1px solid #1e2a3d' }}>
          <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: '#8896a6', marginBottom: 4 }}>Memory</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{fmtBytes(h.memory.used)} <span style={{ fontSize: 12, fontWeight: 400, color: '#8896a6' }}>/ {fmtBytes(h.memory.total)}</span></div>
          <div style={{ marginTop: 6, height: 4, background: '#162033', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(parseFloat(mp), 100)}%`, background: parseFloat(mp) > 80 ? '#ef4444' : parseFloat(mp) > 60 ? '#eab308' : '#3b82f6', borderRadius: 2, transition: 'width .3s' }} />
          </div>
          <div style={{ fontSize: 10, color: '#8896a6', marginTop: 2 }}>{mp}% used</div>
        </div>

        {/* Disk */}
        <div style={{ background: '#0a0e17', borderRadius: 6, padding: 12, border: '1px solid #1e2a3d' }}>
          <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: '#8896a6', marginBottom: 4 }}>Disk</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{h.disk.used} <span style={{ fontSize: 12, fontWeight: 400, color: '#8896a6' }}>of {h.disk.size}</span></div>
          <div style={{ marginTop: 6, height: 4, background: '#162033', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(dp, 100)}%`, background: dp > 80 ? '#ef4444' : dp > 60 ? '#eab308' : '#22c55e', borderRadius: 2, transition: 'width .3s' }} />
          </div>
          <div style={{ fontSize: 10, color: '#8896a6', marginTop: 2 }}>{h.disk.usage_percent} used</div>
        </div>

        {/* Load Average */}
        <div style={{ background: '#0a0e17', borderRadius: 6, padding: 12, border: '1px solid #1e2a3d' }}>
          <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: '#8896a6', marginBottom: 4 }}>Load Average</div>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "'JetBrains Mono',monospace" }}>{(h.load_average||[]).join(' / ')}</div>
          <div style={{ fontSize: 10, color: '#8896a6', marginTop: 2 }}>1 min / 5 min / 15 min</div>
        </div>

        {/* CPU */}
        <div style={{ background: '#0a0e17', borderRadius: 6, padding: 12, border: '1px solid #1e2a3d' }}>
          <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: '#8896a6', marginBottom: 4 }}>CPU</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{h.cpus} <span style={{ fontSize: 12, fontWeight: 400, color: '#8896a6' }}>cores</span></div>
          <div style={{ fontSize: 10, color: '#8896a6', marginTop: 2 }}>Available</div>
        </div>
      </div>

      {/* Containers */}
      <div style={{ marginTop: 12, background: '#0a0e17', borderRadius: 6, padding: 12, border: '1px solid #1e2a3d' }}>
        <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: '#8896a6', marginBottom: 6 }}>Containers</div>
        <div style={{ display: 'flex', gap: 12 }}>
          <div><span style={{ fontSize: 24, fontWeight: 700 }}>{h.containers.total}</span><span style={{ fontSize: 11, color: '#8896a6', marginLeft: 4 }}>total</span></div>
          <div><span style={{ fontSize: 24, fontWeight: 700, color: '#22c55e' }}>{h.containers.running}</span><span style={{ fontSize: 11, color: '#8896a6', marginLeft: 4 }}>running</span></div>
          <div><span style={{ fontSize: 24, fontWeight: 700, color: '#ef4444' }}>{h.containers.stopped}</span><span style={{ fontSize: 11, color: '#8896a6', marginLeft: 4 }}>stopped</span></div>
        </div>
      </div>
    </div>
  )
}
