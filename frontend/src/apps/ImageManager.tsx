import { useEffect, useState } from 'react'
import { api, fmtBytes, type ImageInfo } from '../hooks/useApi'

interface Remote {
  name: string
  url: string
  protocol: string
  public: boolean
}

interface Variant {
  alias: string
  architecture: string
  type: string
  size: number
}

interface ImageGroup {
  name: string
  distro: string
  variants: Variant[]
}

type SortMode = 'name' | 'version' | 'arch'

export default function ImageManager() {
  const [images, setImages] = useState<ImageInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [showPull, setShowPull] = useState(false)

  useEffect(() => { loadImages() }, [])

  async function loadImages() {
    setLoading(true)
    const d = await api<{ images: ImageInfo[] }>('GET', '/api/images')
    if (d?.images) setImages(d.images)
    setLoading(false)
  }

  const showMsg = (msg: string) => {
    setMessage(msg)
    setTimeout(() => setMessage(null), 3000)
  }

  const doDelete = async (fp: string) => {
    const r = await api('DELETE', `/api/images/${encodeURIComponent(fp)}`)
    if (r) {
      showMsg(`🗑️ Image "${fp}" deleted`)
      loadImages()
    } else showMsg('❌ Failed to delete image')
    setConfirmDelete(null)
  }

  const fmtDate = (iso: string) => {
    if (!iso) return '—'
    const d = new Date(iso)
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', fontSize: 12 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '1px solid #1e2a3d', flexShrink: 0 }}>
        <span style={{ fontSize: 16 }}>🗂️</span>
        <span style={{ fontWeight: 600, color: '#e2e8f0' }}>Images</span>
        <span style={{ fontSize: 10, color: '#8896a6' }}>{images.length} cached</span>

        <div style={{ flex: 1 }} />

        {message && (
          <span style={{ fontSize: 11, color: message.startsWith('🗑️') || message.startsWith('✅') ? '#22c55e' : '#ef4444' }}>{message}</span>
        )}

        <button onClick={() => setShowPull(true)}
          style={{
            padding: '4px 10px', borderRadius: 4, border: 'none',
            background: '#3b82f6', color: '#fff', fontSize: 11, fontWeight: 500, cursor: 'pointer',
          }}
        >+ Pull Image</button>
        <button onClick={loadImages}
          style={{ padding: '2px 8px', borderRadius: 4, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 11, cursor: 'pointer' }}
        >⟳</button>
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        {loading ? (
          <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>Loading images...</div>
        ) : images.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#8896a6' }}>
            <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.3 }}>🗂️</div>
            <div>No cached images</div>
            <div style={{ fontSize: 10, marginTop: 4 }}>Click <strong>+ Pull Image</strong> to download from a remote</div>
          </div>
        ) : (
          <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ position: 'sticky', top: 0, background: '#0f1724', zIndex: 2 }}>
                {['Alias', 'Fingerprint', 'Type', 'Size', 'Arch', 'Created', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '6px 8px', fontSize: 10, fontWeight: 600, color: '#8896a6', textTransform: 'uppercase', borderBottom: '1px solid #1e2a3d', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {images.map(img => (
                <tr key={img.fingerprint}
                  style={{ borderBottom: '1px solid #1e2a3d' }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#131b2a')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ padding: '6px 8px' }}>
                    <span style={{ color: '#e2e8f0', fontWeight: 500, fontSize: 11 }}>
                      {img.aliases[0] || <span style={{ color: '#4a5568', fontStyle: 'italic' }}>untagged</span>}
                    </span>
                    {img.aliases.length > 1 && (
                      <span style={{ fontSize: 9, color: '#4a5568', marginLeft: 4 }}>+{img.aliases.length - 1}</span>
                    )}
                  </td>
                  <td style={{ padding: '6px 8px', color: '#4a5568', fontSize: 10, fontFamily: "'JetBrains Mono',monospace" }}>{img.fingerprint}</td>
                  <td style={{ padding: '6px 8px', fontSize: 10 }}>
                    <span style={{
                      padding: '1px 5px', borderRadius: 3,
                      background: img.type === 'container' ? 'rgba(59,130,246,.12)' : 'rgba(234,179,8,.12)',
                      color: img.type === 'container' ? '#60a5fa' : '#eab308',
                      fontWeight: 500,
                    }}>{img.type}</span>
                  </td>
                  <td style={{ padding: '6px 8px', color: '#8896a6', fontSize: 10 }}>{fmtBytes(img.size)}</td>
                  <td style={{ padding: '6px 8px', color: '#8896a6', fontSize: 10 }}>{img.architecture}</td>
                  <td style={{ padding: '6px 8px', color: '#4a5568', fontSize: 10 }}>{fmtDate(img.created_at)}</td>
                  <td style={{ padding: '6px 8px' }}>
                    <button onClick={() => setConfirmDelete(img.fingerprint)}
                      style={{ padding: '2px 6px', borderRadius: 3, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 10, cursor: 'pointer' }}
                      onMouseEnter={e => { e.currentTarget.style.borderColor = '#ef4444'; e.currentTarget.style.color = '#ef4444' }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = '#1e2a3d'; e.currentTarget.style.color = '#8896a6' }}
                    >🗑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pull Image Modal */}
      {showPull && <PullImageModal
        onDone={(msg) => { showMsg(msg); setShowPull(false); loadImages() }}
        onClose={() => setShowPull(false)}
      />}

      {/* Delete confirm modal */}
      {confirmDelete && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.5)', backdropFilter: 'blur(2px)' }}>
          <div style={{ background: '#0f1724', border: '1px solid #1e2a3d', borderRadius: 10, padding: 20, maxWidth: 380, width: '90%', boxShadow: '0 12px 60px rgba(0,0,0,.6)' }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: '#e2e8f0' }}>🗑️ Delete Image?</div>
            <div style={{ fontSize: 11, color: '#8896a6', lineHeight: 1.5, marginBottom: 16 }}>
              Delete image <span style={{ color: '#e2e8f0', fontFamily: "'JetBrains Mono',monospace" }}>{confirmDelete}</span>? If other containers use this image, they won't be affected, but you'll need to re-pull it later.
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setConfirmDelete(null)}
                style={{ padding: '6px 14px', borderRadius: 6, border: '1px solid #1e2a3d', background: 'transparent', color: '#8896a6', fontSize: 11, cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
              >Cancel</button>
              <button onClick={() => doDelete(confirmDelete)}
                style={{ padding: '6px 14px', borderRadius: 6, border: 'none', background: '#ef4444', color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
              >🗑 Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Pull Image Modal ──

function PullImageModal({ onDone, onClose }: { onDone: (msg: string) => void; onClose: () => void }) {
  const [remotes, setRemotes] = useState<Remote[]>([])
  const [remote, setRemote] = useState('')
  const [groups, setGroups] = useState<ImageGroup[]>([])
  const [filtered, setFiltered] = useState<ImageGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortMode>('name')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [selectedAlias, setSelectedAlias] = useState<string>('')
  const [pulling, setPulling] = useState(false)

  // Load remotes
  useEffect(() => {
    api<{ remotes: Remote[] }>('GET', '/api/images/remotes').then(d => {
      if (d?.remotes) {
        const pub = d.remotes.filter(r => r.public && r.name !== 'local')
        setRemotes(pub)
        if (pub.length > 0) setRemote(pub[0].name)
      }
    })
  }, [])

  // When remote changes, fetch all images
  useEffect(() => {
    if (!remote) return
    setLoading(true)
    setSearch('')
    setSelectedImage(null)
    setExpanded(new Set())
    api<{ groups: ImageGroup[]; total_groups: number }>(
      'GET', `/api/images/remotes/${encodeURIComponent(remote)}/images?sort=${sort}`
    ).then(d => {
      if (d?.groups) {
        setGroups(d.groups)
        setFiltered(d.groups)
        // Auto-expand first 3 groups
        setExpanded(new Set(d.groups.slice(0, 3).map(g => g.name)))
      }
      setLoading(false)
    })
  }, [remote, sort])

  // Filter when search changes
  useEffect(() => {
    if (!search.trim()) {
      setFiltered(groups)
      return
    }
    const s = search.toLowerCase()
    setFiltered(groups.filter(g =>
      g.name.toLowerCase().includes(s) || g.distro.toLowerCase().includes(s)
    ))
  }, [search, groups])

  const toggleExpand = (name: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const selectVariant = (alias: string) => {
    setSelectedImage(alias)
    // Suggest alias from the distro part
    const parts = alias.split('/')
    setSelectedAlias(parts[0] || '')
  }

  const doPull = async () => {
    if (!selectedImage) return
    setPulling(true)
    setError(null)
    const r = await api<{ message: string }>('POST', '/api/images/pull', {
      remote,
      image: selectedImage,
      alias: selectedAlias.trim(),
    }, 300000)
    if (r?.message) {
      onDone(`✅ ${r.message}`)
    } else {
      setError('Pull failed — check remote name and image availability')
    }
    setPulling(false)
  }

  const fmtSize = (bytes: number) => {
    if (bytes <= 0) return '—'
    const u = ['B', 'KB', 'MB', 'GB']
    let v = bytes
    for (let i = 0; i < u.length; i++) {
      if (v < 1024) return v.toFixed(0) + u[i]
      v /= 1024
    }
    return v.toFixed(1) + 'TB'
  }

  // ── Render ──

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.5)', backdropFilter: 'blur(2px)' }}
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <div style={{
        background: '#0f1724', border: '1px solid #1e2a3d', borderRadius: 10,
        padding: 20, maxWidth: 600, width: '95%', maxHeight: '88vh',
        display: 'flex', flexDirection: 'column', boxShadow: '0 12px 60px rgba(0,0,0,.6)',
      }}>
        {/* ── Header ── */}
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: '#e2e8f0' }}>⬇ Pull Image from Remote</div>

        {/* ── Remote selector ── */}
        <div style={{ marginBottom: 10, flexShrink: 0 }}>
          <div style={{ fontSize: 10, color: '#8896a6', marginBottom: 4 }}>Remote</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {remotes.map(r => (
              <button key={r.name} onClick={() => setRemote(r.name)}
                style={{
                  padding: '3px 10px', borderRadius: 4,
                  border: remote === r.name ? '1px solid #3b82f6' : '1px solid #1e2a3d',
                  background: remote === r.name ? '#1e3a5f' : 'transparent',
                  color: remote === r.name ? '#60a5fa' : '#8896a6',
                  fontSize: 11, cursor: 'pointer', fontWeight: 500,
                }}
              >{r.name}</button>
            ))}
          </div>
        </div>

        {/* ── Search + Sort toolbar ── */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexShrink: 0, alignItems: 'center' }}>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search distro... (e.g. alpine, debian, 24.04)"
            style={{
              flex: 1, padding: '6px 10px', borderRadius: 6,
              background: '#0a0e17', border: '1px solid #1e2a3d', color: '#e2e8f0',
              fontSize: 12, outline: 'none',
            }}
            onFocus={e => (e.target.style.borderColor = '#3b82f6')}
            onBlur={e => (e.target.style.borderColor = '#1e2a3d')}
          />
          <span style={{ fontSize: 10, color: '#4a5568', whiteSpace: 'nowrap' }}>Sort:</span>
          {(['name', 'version', 'arch'] as SortMode[]).map(mode => (
            <button key={mode} onClick={() => setSort(mode)}
              style={{
                padding: '3px 8px', borderRadius: 4,
                border: sort === mode ? '1px solid #3b82f6' : '1px solid #1e2a3d',
                background: sort === mode ? '#1e3a5f' : 'transparent',
                color: sort === mode ? '#60a5fa' : '#8896a6',
                fontSize: 10, cursor: 'pointer', fontWeight: 500,
              }}
            >{mode === 'name' ? 'Name' : mode === 'version' ? 'Version' : 'Arch'}</button>
          ))}
        </div>

        {/* ── Count ── */}
        <div style={{ fontSize: 9, color: '#4a5568', marginBottom: 6, flexShrink: 0 }}>
          {loading ? 'Loading...' : `${filtered.length} group${filtered.length !== 1 ? 's' : ''}`}
        </div>

        {/* ── Image groups (scrollable) ── */}
        <div style={{ flex: 1, overflow: 'auto', minHeight: 120, marginBottom: 10 }}>
          {loading ? (
            <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>Loading images...</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>
              {search ? `No groups match "${search}"` : 'No images available'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {filtered.map(g => {
                const isExpanded = expanded.has(g.name)
                const archs = [...new Set(g.variants.map(v => v.architecture))]
                const types = [...new Set(g.variants.map(v => v.type))]
                return (
                  <div key={g.name} style={{ borderRadius: 5, overflow: 'hidden', border: '1px solid #1a2538' }}>
                    {/* Group header */}
                    <button onClick={() => toggleExpand(g.name)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6, width: '100%',
                        padding: '6px 8px', border: 'none', background: '#111b2b', color: '#e2e8f0',
                        fontSize: 11, cursor: 'pointer', textAlign: 'left', fontWeight: 500,
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = '#162033')}
                      onMouseLeave={e => (e.currentTarget.style.background = '#111b2b')}
                    >
                      <span style={{ fontSize: 9, color: '#4a5568', width: 14 }}>{isExpanded ? '▼' : '▶'}</span>
                      <span style={{ flex: 1 }}>{g.name}</span>
                      <span style={{ fontSize: 9, color: '#8896a6' }}>
                        {g.variants.length} variant{g.variants.length !== 1 ? 's' : ''}
                      </span>
                      <span style={{ fontSize: 9, color: '#4a5568' }}>
                        {archs.join(', ')} · {types.join(', ')}
                      </span>
                    </button>

                    {/* Expanded variants */}
                    {isExpanded && (
                      <div style={{ background: '#0a0e17' }}>
                        {g.variants.map((v, i) => {
                          const isSelected = selectedImage === v.alias
                          return (
                            <button key={i}
                              onClick={() => selectVariant(v.alias)}
                              style={{
                                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                                padding: '4px 8px 4px 28px', border: 'none',
                                background: isSelected ? '#1e3a5f' : 'transparent',
                                color: '#e2e8f0', fontSize: 10, cursor: 'pointer', textAlign: 'left',
                              }}
                              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#131b2a' }}
                              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
                            >
                              <span style={{
                                width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                                background: isSelected ? '#3b82f6' : '#1e2a3d',
                              }} />
                              <span style={{
                                flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                color: isSelected ? '#60a5fa' : '#8896a6',
                              }}>{v.alias}</span>
                              <span style={{
                                fontSize: 9, padding: '1px 4px', borderRadius: 2,
                                background: v.type === 'container' ? 'rgba(59,130,246,.12)' : 'rgba(234,179,8,.12)',
                                color: v.type === 'container' ? '#60a5fa' : '#eab308',
                                fontWeight: 500, flexShrink: 0,
                              }}>{v.type === 'container' ? 'CTR' : 'VM'}</span>
                              <span style={{ fontSize: 9, color: '#4a5568', flexShrink: 0 }}>{v.architecture}</span>
                              <span style={{ fontSize: 9, color: '#4a5568', flexShrink: 0, minWidth: 40, textAlign: 'right' }}>{fmtSize(v.size)}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* ── Selected + Alias ── */}
        <div style={{ display: 'flex', gap: 8, flexShrink: 0, marginBottom: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, color: '#8896a6', marginBottom: 2 }}>Selected image</div>
            <div style={{
              padding: '5px 10px', borderRadius: 5, background: '#0a0e17',
              border: '1px solid #1e2a3d', color: selectedImage ? '#60a5fa' : '#4a5568',
              fontSize: 11, fontFamily: "'JetBrains Mono',monospace", overflow: 'hidden',
              textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>{selectedImage || 'Click a variant above'}</div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, color: '#8896a6', marginBottom: 2 }}>Local alias <span style={{ color: '#4a5568' }}>(optional)</span></div>
            <input value={selectedAlias} onChange={e => setSelectedAlias(e.target.value)}
              placeholder="my-alias"
              onKeyDown={e => { if (e.key === 'Enter' && selectedImage && !pulling) doPull() }}
              style={{
                width: '100%', padding: '5px 10px', borderRadius: 5,
                background: '#0a0e17', border: '1px solid #1e2a3d', color: '#e2e8f0',
                fontSize: 11, outline: 'none', boxSizing: 'border-box',
                fontFamily: "'JetBrains Mono',monospace",
              }}
              onFocus={e => (e.target.style.borderColor = '#3b82f6')}
              onBlur={e => (e.target.style.borderColor = '#1e2a3d')}
            />
          </div>
        </div>

        {/* ── Error ── */}
        {error && <div style={{ color: '#ef4444', fontSize: 10, marginBottom: 8, flexShrink: 0 }}>{error}</div>}

        {/* ── Actions ── */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexShrink: 0 }}>
          <button onClick={onClose} disabled={pulling}
            style={{
              padding: '6px 14px', borderRadius: 6, border: '1px solid #1e2a3d',
              background: 'transparent', color: '#8896a6', fontSize: 11,
              cursor: pulling ? 'default' : 'pointer',
            }}
            onMouseEnter={e => { if (!pulling) e.currentTarget.style.background = '#1e2a3a' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >Cancel</button>
          <button onClick={doPull} disabled={pulling || !selectedImage}
            style={{
              padding: '6px 14px', borderRadius: 6, border: 'none',
              background: pulling || !selectedImage ? '#4a5568' : '#3b82f6',
              color: '#fff', fontSize: 11, fontWeight: 600,
              cursor: pulling || !selectedImage ? 'default' : 'pointer',
            }}
          >{pulling ? '⏳ Pulling...' : '⬇ Pull Image'}</button>
        </div>
      </div>
    </div>
  )
}
