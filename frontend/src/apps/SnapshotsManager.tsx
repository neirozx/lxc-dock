import { useEffect, useState } from 'react'
import type { WinManager } from '../store/WindowManager'
import { api, type Container, type Snapshot } from '../hooks/useApi'

interface Props { wm: WinManager; winId: string; appProps?: Record<string, any> }

export default function SnapshotsManager({ wm, winId, appProps }: Props) {
  const containerName = appProps?.container || ''
  const [containers, setContainers] = useState<Container[]>([])
  const [selectedContainer, setSelectedContainer] = useState(containerName)
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [newSnapName, setNewSnapName] = useState('')

  // Load containers list on mount (if no container pre-selected)
  useEffect(() => {
    if (!selectedContainer) {
      api<{ containers: Container[] }>('GET', '/api/containers').then(d => {
        if (d?.containers) setContainers(d.containers)
      })
    }
  }, [])

  // Load snapshots when container selected
  useEffect(() => {
    if (!selectedContainer) return
    loadSnapshots()
  }, [selectedContainer])

  async function loadSnapshots() {
    if (!selectedContainer) return
    setLoading(true)
    const d = await api<{ snapshots: Snapshot[] }>('GET', `/api/containers/${encodeURIComponent(selectedContainer)}/snapshots`)
    if (d?.snapshots) setSnapshots(d.snapshots)
    setLoading(false)
  }

  const showMsg = (msg: string) => {
    setMessage(msg)
    setTimeout(() => setMessage(null), 3000)
  }

  const doCreate = async () => {
    let name = newSnapName.trim()
    if (!name) {
      // Auto-generate name from timestamp
      const now = new Date()
      name = `snap-${now.toISOString().slice(0, 19).replace(/[T:]/g, '-')}`
    }
    setCreating(true)
    setNewSnapName('')
    const r = await api('POST', `/api/containers/${encodeURIComponent(selectedContainer)}/snapshots`, { name })
    if (r) {
      showMsg(`✅ Snapshot "${name}" created`)
      loadSnapshots()
    } else {
      showMsg('❌ Failed to create snapshot')
    }
    setCreating(false)
  }

  const doRestore = async (snapName: string) => {
    const r = await api('POST', `/api/snapshots/${encodeURIComponent(selectedContainer)}/${encodeURIComponent(snapName)}/restore`)
    if (r) {
      showMsg(`✅ Restored "${selectedContainer}" from "${snapName}"`)
      loadSnapshots()
    } else {
      showMsg('❌ Failed to restore snapshot')
    }
    setConfirmRestore(null)
  }

  const doDelete = async (snapName: string) => {
    const r = await api('DELETE', `/api/snapshots/${encodeURIComponent(selectedContainer)}/${encodeURIComponent(snapName)}`)
    if (r) {
      showMsg(`🗑️ Snapshot "${snapName}" deleted`)
      loadSnapshots()
    } else {
      showMsg('❌ Failed to delete snapshot')
    }
    setConfirmDelete(null)
  }

  const fmtDate = (iso: string) => {
    if (!iso || iso.startsWith('0001')) return '—'
    const d = new Date(iso)
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const fmtSize = (bytes: number) => {
    if (bytes < 0) return '—'
    if (bytes === 0) return '0B'
    const u = ['B', 'KB', 'MB', 'GB']
    let v = bytes
    for (let i = 0; i < u.length; i++) {
      if (v < 1024) return v.toFixed(1) + u[i]
      v /= 1024
    }
    return v.toFixed(1) + 'TB'
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', fontSize: 12 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '1px solid #1e2a3d', flexShrink: 0 }}>
        <span style={{ fontSize: 16 }}>📸</span>
        <span style={{ fontWeight: 600, color: '#e2e8f0' }}>Snapshots</span>

        {!containerName && (
          <select
            value={selectedContainer}
            onChange={e => setSelectedContainer(e.target.value)}
            style={{
              background: '#0a0e17', border: '1px solid #1e2a3d', color: '#e2e8f0',
              padding: '3px 8px', borderRadius: 4, fontSize: 11, outline: 'none',
              marginLeft: 4,
            }}
          >
            <option value="">Select container...</option>
            {containers.map(c => (
              <option key={c.name} value={c.name}>{c.name} ({c.status})</option>
            ))}
          </select>
        )}
        {containerName && (
          <span style={{ color: '#8896a6', marginLeft: 4 }}>for <span style={{ color: '#3b82f6', fontWeight: 500 }}>{containerName}</span></span>
        )}

        <div style={{ flex: 1 }} />

        {/* Notification */}
        {message && (
          <span style={{ fontSize: 11, color: message.startsWith('✅') || message.startsWith('🗑️') ? '#22c55e' : '#ef4444', transition: 'opacity .3s' }}>
            {message}
          </span>
        )}
      </div>

      {!selectedContainer ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8896a6', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 32, opacity: 0.3 }}>📸</span>
          <span>Select a container to manage snapshots</span>
        </div>
      ) : (
        <>
          {/* Create bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderBottom: '1px solid #1e2a3d', flexShrink: 0 }}>
            <input
              placeholder="Snapshot name (leave empty for auto-name)..."
              value={newSnapName}
              onChange={e => setNewSnapName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !creating) doCreate() }}
              style={{
                flex: 1, maxWidth: 320, background: '#0a0e17', border: '1px solid #1e2a3d',
                color: '#e2e8f0', padding: '4px 8px', borderRadius: 4, fontSize: 11, outline: 'none',
              }}
              onFocus={e => (e.target.style.borderColor = '#3b82f6')}
              onBlur={e => (e.target.style.borderColor = '#1e2a3d')}
            />
            <button onClick={doCreate} disabled={creating}
              style={{
                padding: '4px 12px', borderRadius: 4, border: 'none',
                background: creating ? '#4a5568' : '#3b82f6', color: '#fff',
                fontSize: 11, fontWeight: 500, cursor: creating ? 'default' : 'pointer',
              }}
            >{creating ? '⏳ Creating...' : '+ Create Snapshot'}</button>
          </div>

          {/* Snapshot list */}
          <div style={{ flex: 1, overflow: 'auto' }}>
            {loading ? (
              <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>Loading snapshots...</div>
            ) : snapshots.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#8896a6' }}>
                <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.3 }}>📸</div>
                <div>No snapshots yet</div>
                <div style={{ fontSize: 10, marginTop: 4 }}>Create one above to save the current state</div>
              </div>
            ) : (
              <div style={{ padding: 8 }}>
                {snapshots.map(s => (
                  <div key={s.name}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '8px 10px', borderRadius: 6,
                      border: '1px solid #1e2a3d', marginBottom: 4,
                      background: '#0a0e17',
                    }}
                  >
                    <span style={{ fontSize: 14, opacity: 0.5 }}>⏺️</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: '#e2e8f0', fontWeight: 500, fontSize: 12 }}>{s.name}</div>
                      <div style={{ display: 'flex', gap: 10, fontSize: 10, color: '#8896a6', marginTop: 1 }}>
                        <span>📅 {fmtDate(s.created_at)}</span>
                        <span>💾 {fmtSize(s.size)}</span>
                        {s.stateful && <span>⚡ Stateful</span>}
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => setConfirmRestore(s.name)}
                        style={actionBtnStyle('#eab308')}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#eab308'; e.currentTarget.style.color = '#eab308' }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                      >↩ Restore</button>
                      <button onClick={() => setConfirmDelete(s.name)}
                        style={actionBtnStyle('#ef4444')}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = '#ef4444'; e.currentTarget.style.color = '#ef4444' }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                      >🗑 Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Restore confirm modal */}
      {confirmRestore && (
        <ConfirmModal
          title="⚠️ Restore Snapshot?"
          message={`This will overwrite "${selectedContainer}" with the state from "${confirmRestore}". The container will be temporarily stopped during restore.`}
          confirmLabel="↩ Restore"
          confirmColor="#eab308"
          onConfirm={() => doRestore(confirmRestore)}
          onCancel={() => setConfirmRestore(null)}
        />
      )}

      {/* Delete confirm modal */}
      {confirmDelete && (
        <ConfirmModal
          title="🗑️ Delete Snapshot?"
          message={`Are you sure you want to delete snapshot "${confirmDelete}"? This action cannot be undone.`}
          confirmLabel="🗑 Delete"
          confirmColor="#ef4444"
          onConfirm={() => doDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  )
}

function actionBtnStyle(color: string): React.CSSProperties {
  return {
    padding: '3px 8px', borderRadius: 4, border: '1px solid #1e2a3d',
    background: 'transparent', color: '#8896a6', fontSize: 10,
    cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all .1s',
  }
}

// ── Confirmation Modal ──

function ConfirmModal({
  title, message, confirmLabel, confirmColor,
  onConfirm, onCancel,
}: {
  title: string; message: string; confirmLabel: string; confirmColor: string;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 99999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,.5)', backdropFilter: 'blur(2px)',
    }}>
      <div style={{
        background: '#0f1724', border: '1px solid #1e2a3d', borderRadius: 10,
        padding: 20, maxWidth: 380, width: '90%', boxShadow: '0 12px 60px rgba(0,0,0,.6)',
      }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: '#e2e8f0' }}>{title}</div>
        <div style={{ fontSize: 11, color: '#8896a6', lineHeight: 1.5, marginBottom: 16 }}>{message}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={onCancel}
            style={{
              padding: '6px 14px', borderRadius: 6, border: '1px solid #1e2a3d',
              background: 'transparent', color: '#8896a6', fontSize: 11, cursor: 'pointer',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >Cancel</button>
          <button onClick={onConfirm}
            style={{
              padding: '6px 14px', borderRadius: 6, border: 'none',
              background: confirmColor, color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer',
            }}
          >{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
