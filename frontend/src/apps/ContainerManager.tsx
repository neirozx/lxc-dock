import { useEffect, useState } from 'react'
import type { WinManager } from '../store/WindowManager'
import { api, fmtBytes, type Container } from '../hooks/useApi'

interface Props { wm: WinManager; winId: string }

export default function ContainerManager({ wm, winId }: Props) {
  const [containers, setContainers] = useState<Container[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Container | null>(null)

  useEffect(() => {
    load()
    const iv = setInterval(load, 10000)
    return () => clearInterval(iv)
  }, [])

  async function load() {
    const data = await api<{ containers: Container[] }>('GET', '/api/containers')
    if (data?.containers) setContainers(data.containers)
    setLoading(false)
  }

  const filtered = containers.filter(c => c.name.toLowerCase().includes(search.toLowerCase()))

  const doAction = async (name: string, action: string) => {
    await api('POST', `/api/containers/${encodeURIComponent(name)}/${action}`)
    setTimeout(load, 1500)
  }

  const s = selected

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Table */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderBottom: '1px solid #1e2a3d', flexShrink: 0 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#8896a6' }}>{containers.length} containers</span>
          <input
            placeholder="Search..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              flex: 1, maxWidth: 180, background: '#0a0e17', border: '1px solid #1e2a3d',
              color: '#e2e8f0', padding: '4px 8px', borderRadius: 4, fontSize: 11, outline: 'none',
            }}
            onFocus={e => (e.target.style.borderColor = '#3b82f6')}
            onBlur={e => (e.target.style.borderColor = '#1e2a3d')}
          />
          <button onClick={load} style={{ background: 'none', border: '1px solid #1e2a3d', color: '#8896a6', borderRadius: 4, padding: '3px 8px', fontSize: 11, cursor: 'pointer' }}
            onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a'; e.currentTarget.style.color = '#e2e8f0' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#8896a6' }}
          >⟳</button>
        </div>

        {/* Table */}
        <div style={{ flex: 1, overflow: 'auto', fontSize: 12 }}>
          {loading ? (
            <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>Loading...</div>
          ) : (
            <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ position: 'sticky', top: 0, background: '#0f1724', zIndex: 2 }}>
                  {['Name', 'Status', 'IP', 'Memory', 'PID', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 8px', fontSize: 10, fontWeight: 600, color: '#8896a6', textTransform: 'uppercase', borderBottom: '1px solid #1e2a3d', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(c => {
                  const running = c.status === 'Running'
                  const mp = c.memory?.usage_percent || 0
                  const barColor = mp > 80 ? '#ef4444' : mp > 60 ? '#eab308' : '#22c55e'
                  return (
                    <tr key={c.name}
                      onClick={() => setSelected(c)}
                      style={{ cursor: 'pointer', transition: 'background .1s', background: selected?.name === c.name ? '#162033' : undefined }}
                      onMouseEnter={e => { if (selected?.name !== c.name) e.currentTarget.style.background = '#131b2a' }}
                      onMouseLeave={e => { if (selected?.name !== c.name) e.currentTarget.style.background = 'transparent' }}
                    >
                      <td style={{ padding: '6px 8px', borderBottom: '1px solid #1e2a3d' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: running ? '#22c55e' : '#ef4444', flexShrink: 0, boxShadow: running ? '0 0 6px rgba(34,197,94,.4)' : undefined }} />
                          <span style={{ fontWeight: 500, color: '#e2e8f0' }}>{c.name}</span>
                        </div>
                      </td>
                      <td style={{ padding: '6px 8px', borderBottom: '1px solid #1e2a3d' }}>
                        <span style={{ fontSize: 10, fontWeight: 600, padding: '1px 6px', borderRadius: 8, background: running ? 'rgba(34,197,94,.12)' : 'rgba(239,68,68,.12)', color: running ? '#22c55e' : '#ef4444' }}>
                          {c.status}
                        </span>
                      </td>
                      <td style={{ padding: '6px 8px', borderBottom: '1px solid #1e2a3d', color: '#8896a6', fontSize: 11, fontFamily: "'JetBrains Mono',monospace" }}>
                        {(c.ips||[]).join(', ') || '—'}
                      </td>
                      <td style={{ padding: '6px 8px', borderBottom: '1px solid #1e2a3d' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ flex: 1, maxWidth: 80, height: 4, background: '#0a0e17', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${Math.min(mp,100)}%`, background: barColor, borderRadius: 2, transition: 'width .3s' }} />
                          </div>
                          <span style={{ fontSize: 10, color: '#8896a6', minWidth: 36, textAlign: 'right', fontFamily: "'JetBrains Mono',monospace" }}>
                            {mp}%
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '6px 8px', borderBottom: '1px solid #1e2a3d', color: '#4a5568', fontSize: 11 }}>{c.pid || '—'}</td>
                      <td style={{ padding: '6px 8px', borderBottom: '1px solid #1e2a3d' }}>
                        <div style={{ display: 'flex', gap: 2 }}>
                          <button onClick={e => { e.stopPropagation(); wm.open('terminal', `Terminal: ${c.name}`, '', { w: 800, h: 420, props: { container: c.name } }) }}
                            style={{ padding: '2px 6px', borderRadius: 3, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 10, cursor: 'pointer' }}
                            onMouseEnter={e => { e.currentTarget.style.borderColor = '#22c55e'; e.currentTarget.style.color = '#22c55e' }}
                            onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                          >Term</button>
                          {running ? (
                            <>
                              <button onClick={e => { e.stopPropagation(); doAction(c.name, 'stop') }}
                                style={{ padding: '2px 6px', borderRadius: 3, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 10, cursor: 'pointer' }}
                                onMouseEnter={e => { e.currentTarget.style.borderColor = '#ef4444'; e.currentTarget.style.color = '#ef4444' }}
                                onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                              >Stop</button>
                              <button onClick={e => { e.stopPropagation(); doAction(c.name, 'restart') }}
                                style={{ padding: '2px 6px', borderRadius: 3, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 10, cursor: 'pointer' }}
                                onMouseEnter={e => { e.currentTarget.style.borderColor = '#eab308'; e.currentTarget.style.color = '#eab308' }}
                                onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                              >Restart</button>
                            </>
                          ) : (
                            <button onClick={e => { e.stopPropagation(); doAction(c.name, 'start') }}
                              style={{ padding: '2px 6px', borderRadius: 3, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 10, cursor: 'pointer' }}
                              onMouseEnter={e => { e.currentTarget.style.borderColor = '#22c55e'; e.currentTarget.style.color = '#22c55e' }}
                              onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                            >Start</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {!loading && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: 40, color: '#8896a6', fontSize: 13 }}>No containers match search</div>
          )}
        </div>
      </div>

      {/* Detail sidebar */}
      {s && (
        <div style={{ width: 240, borderLeft: '1px solid #1e2a3d', overflow: 'auto', padding: 10, flexShrink: 0, fontSize: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.status === 'Running' ? '#22c55e' : '#ef4444' }} />
            <span style={{ fontWeight: 600, fontSize: 12 }}>{s.name}</span>
          </div>

          <Section label="System">
            <Row label="Status" value={s.status} />
            <Row label="Arch" value={s.architecture} />
            <Row label="Processes" value={String(s.processes)} />
            <Row label="PID" value={String(s.pid)} />
            <Row label="Snapshots" value={String(s.snapshots)} />
          </Section>

          <Section label="Resources">
            <Row label="Memory" value={`${fmtBytes(s.memory?.usage)} / ${fmtBytes(s.memory?.total)}`} />
            <Row label="CPU" value={s.cpu?.limit || 'dynamic'} />
          </Section>

          <Section label="Network">
            {(s.network?.interfaces||[]).filter((i: any) => i.name !== 'lo').map((iface: any) => (
              <Row key={iface.name} label={iface.name} value={iface.ip || '-'} />
            ))}
          </Section>

          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button onClick={() => wm.open('terminal', `Terminal: ${s.name}`, '', { w: 800, h: 420, props: { container: s.name } })}
              style={{ padding: '5px 10px', borderRadius: 4, border: 'none', background: '#3b82f6', color: '#fff', fontSize: 11, fontWeight: 500, cursor: 'pointer' }}
            >▶ Open Terminal</button>
            <button onClick={() => wm.open('snapshots', `Snapshots: ${s.name}`, '📸', { w: 720, h: 520, props: { container: s.name } })}
              style={{ padding: '5px 10px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#eab308', fontSize: 11, cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >📸 Snapshots ({s.snapshots})</button>
            <button onClick={() => wm.open('logs', `Logs: ${s.name}`, '📋', { w: 800, h: 480, props: { container: s.name } })}
              style={{ padding: '5px 10px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#60a5fa', fontSize: 11, cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >📋 View Logs</button>
            <button onClick={() => wm.open('files', `Files: ${s.name}`, '📂', { w: 840, h: 520, props: { container: s.name } })}
              style={{ padding: '5px 10px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#22c55e', fontSize: 11, cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >📂 File Manager</button>
            <button onClick={() => wm.open('create-wizard', 'New Container', '🆕', { w: 680, h: 540 })}
              style={{ padding: '5px 10px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#eab308', fontSize: 11, cursor: 'pointer' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >🆕 New Container</button>
            {s.status === 'Running' ? (
              <button onClick={() => doAction(s.name, 'stop')}
                style={{ padding: '5px 10px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#ef4444', fontSize: 11, cursor: 'pointer' }}
              >⏹ Stop Container</button>
            ) : (
              <button onClick={() => doAction(s.name, 'start')}
                style={{ padding: '5px 10px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#22c55e', fontSize: 11, cursor: 'pointer' }}
              >▶ Start Container</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: 9, fontWeight: 600, textTransform: 'uppercase', color: '#8896a6', marginBottom: 3, letterSpacing: .4 }}>{label}</div>
      {children}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', borderBottom: '1px solid rgba(255,255,255,.03)' }}>
      <span style={{ color: '#8896a6' }}>{label}</span>
      <span style={{ color: '#e2e8f0', fontFamily: "'JetBrains Mono',monospace", fontSize: 10, textAlign: 'right', maxWidth: '55%', wordBreak: 'break-all' }}>{value}</span>
    </div>
  )
}
