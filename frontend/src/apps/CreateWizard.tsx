import { useEffect, useState } from 'react'
import { api, fmtBytes } from '../hooks/useApi'
import type { WinManager } from '../store/WindowManager'

interface Props { wm: WinManager; winId?: string; appProps?: Record<string, any> }

interface Remote {
  name: string; url: string; protocol: string; public: boolean; global: boolean
}

interface ImageVariant {
  alias: string; architecture: string; type: string; size: number
}

interface ImageGroup {
  name: string; distro: string; variants: ImageVariant[]
}

interface LocalImage {
  fingerprint: string; aliases: string[]; architecture: string; type: string; size: number
}

type FilterType = 'all' | 'container' | 'virtual-machine'

const STEPS = [
  [1, '📦 Choose Image'],
  [2, '⚙️ Configure'],
  [3, '🚀 Create'],
] as const

export default function CreateWizard({ wm, winId }: Props) {
  const [step, setStep] = useState(1)
  // ── Source tab ──
  const [sourceTab, setSourceTab] = useState<'local' | 'remote'>('local')
  // ── Remote browser ──
  const [remotes, setRemotes] = useState<Remote[]>([])
  const [remote, setRemote] = useState('')
  const [groups, setGroups] = useState<ImageGroup[]>([])
  const [loadingImages, setLoadingImages] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedVariant, setSelectedVariant] = useState<ImageVariant | null>(null)
  const [sort, setSort] = useState('name')
  // ── Local cache ──
  const [localImages, setLocalImages] = useState<LocalImage[]>([])
  const [selectedLocal, setSelectedLocal] = useState<LocalImage | null>(null)
  // ── Type filter ──
  const [typeFilter, setTypeFilter] = useState<FilterType>('all')
  // ── Config ──
  const [name, setName] = useState('')
  const [start, setStart] = useState(true)
  const [cpuCores, setCpuCores] = useState('')
  const [memoryVal, setMemoryVal] = useState('')
  const [memoryUnit, setMemoryUnit] = useState('GiB')
  const [diskVal, setDiskVal] = useState('')
  const [diskUnit, setDiskUnit] = useState('GiB')
  // ── Result ──
  const [creating, setCreating] = useState(false)
  const [result, setResult] = useState<{ name: string; image: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Load remotes + cached images
  useEffect(() => {
    api<{ remotes: Remote[] }>('GET', '/api/images/remotes').then(d => {
      if (d?.remotes) {
        const filtered = d.remotes.filter(r => r.name !== 'local')
        setRemotes(filtered)
        if (!remote && filtered.length > 0) setRemote(filtered[0].name)
      }
    })
    api<{ images: LocalImage[] }>('GET', '/api/images').then(d => {
      if (d?.images) setLocalImages(d.images)
    })
  }, [])

  const fetchRemoteImages = async () => {
    if (!remote) return
    setLoadingImages(true)
    setSelectedVariant(null)
    const params = new URLSearchParams({ sort })
    if (search) params.set('search', search)
    const d = await api<{ groups: ImageGroup[]; total_groups: number }>('GET', `/api/images/remotes/${remote}/images?${params}`)
    if (d?.groups) setGroups(d.groups)
    setLoadingImages(false)
  }

  useEffect(() => { if (sourceTab === 'remote') fetchRemoteImages() }, [remote, sort, sourceTab])

  const getImageRef = () => {
    if (sourceTab === 'local' && selectedLocal) {
      const alias = selectedLocal.aliases?.[0] || selectedLocal.fingerprint.substring(0, 12)
      return alias
    }
    if (selectedVariant) return `${remote}:${selectedVariant.alias}`
    return ''
  }

  const getImageLabel = () => {
    if (sourceTab === 'local' && selectedLocal) {
      return selectedLocal.aliases?.[0] || selectedLocal.fingerprint.substring(0, 12)
    }
    if (selectedVariant) return `${remote}:${selectedVariant.alias}`
    return ''
  }

  const getImageArch = () => {
    if (sourceTab === 'local' && selectedLocal) return selectedLocal.architecture
    return selectedVariant?.architecture || ''
  }

  const getImageType = () => {
    if (sourceTab === 'local' && selectedLocal) return selectedLocal.type
    return selectedVariant?.type || ''
  }

  const doCreate = async () => {
    if (!name.trim() || !getImageRef()) return
    setCreating(true)
    setError(null)
    const memory = memoryVal ? `${memoryVal}${memoryUnit}` : null
    const disk = diskVal ? `${diskVal}${diskUnit}` : null
    const r = await api<any>('POST', '/api/containers/create', {
      name: name.trim(), image_ref: getImageRef(), start,
      cpu: cpuCores || null, memory, disk,
    })
    if (r?.status === 'ok') {
      setResult({ name: r.name, image: r.image })
    } else {
      setError(r?.error || 'Failed to create container')
    }
    setCreating(false)
  }

  const reset = () => {
    setStep(1); setResult(null); setError(null); setName(''); setSelectedVariant(null); setSelectedLocal(null)
    setCpuCores(''); setMemoryVal(''); setDiskVal('')
  }

  const viewContainer = () => {
    if (winId) wm.close(winId)
    wm.open('containers', 'Container Manager', '📦', { w: 960, h: 600 })
  }

  const btn = (active?: boolean, color = '#3b82f6') => ({
    padding: '4px 10px', borderRadius: 4, border: '1px solid ' + (active ? color : '#1a2538'),
    background: active ? (color === '#22c55e' ? '#163a2a' : color === '#eab308' ? '#3a3000' : '#1e3a5f') : 'transparent',
    color: active ? (color === '#22c55e' ? '#4ade80' : color === '#eab308' ? '#eab308' : '#60a5fa') : '#8896a6',
    fontSize: 10, cursor: 'pointer',
  })

  const filteredLocalImages = localImages.filter(img => {
    if (typeFilter === 'all') return true
    return img.type === typeFilter
  })

  const filteredRemoteGroups = groups.map(g => ({
    ...g,
    variants: g.variants.filter(v => typeFilter === 'all' || v.type === typeFilter)
  })).filter(g => g.variants.length > 0)

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', color: '#e2e8f0', fontSize: 12 }}>
      {/* Steps indicator */}
      <div style={{ display: 'flex', gap: 0, padding: '8px 12px', background: '#0a0e17', borderBottom: '1px solid #1a2538', flexShrink: 0 }}>
        {STEPS.map((stepItem) => {
          const [s, label] = stepItem
          return (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{
                width: 20, height: 20, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 9, fontWeight: 700,
                background: step === s ? '#3b82f6' : step > s ? '#22c55e' : '#1a2538',
                color: step >= s ? '#fff' : '#4a5568',
              }}>{step > s ? '✓' : s}</div>
              <span style={{ color: step >= s ? '#e2e8f0' : '#4a5568', fontSize: 10, fontWeight: step === s ? 600 : 400 }}>{label}</span>
              {s < 3 && <span style={{ color: '#1a2538', margin: '0 6px' }}>→</span>}
            </div>
          )
        })}
      </div>

      {error && (
        <div style={{ padding: '4px 8px', background: 'rgba(239,68,68,.1)', color: '#ef4444', fontSize: 10, borderBottom: '1px solid rgba(239,68,68,.2)' }}>
          ❌ {error} <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 10, marginLeft: 8 }}>✕</button>
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
        {/* STEP 1: Choose Image */}
        {step === 1 && !result && (
          <div>
            {/* ── Source tabs ── */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <button onClick={() => setSourceTab('local')} style={btn(sourceTab === 'local', '#22c55e')} >🗄️ From Local Cache</button>
              <button onClick={() => setSourceTab('remote')} style={btn(sourceTab === 'remote', '#3b82f6')} >🌐 From Remote</button>
            </div>

            {/* ── Type filter ── */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 8, alignItems: 'center' }}>
              <span style={{ color: '#4a5568', fontSize: 10 }}>Type:</span>
              {(['all', 'container', 'virtual-machine'] as const).map(t => (
                <button key={t} onClick={() => setTypeFilter(t)} style={btn(typeFilter === t, t === 'container' ? '#22c55e' : '#eab308')}>
                  {t === 'all' ? 'All' : t === 'container' ? '📦 Container' : '💻 VM'}
                </button>
              ))}
            </div>

            {/* ── LOCAL CACHE ── (responsive) */}
            {sourceTab === 'local' && (
              <div style={{ border: '1px solid #1a2538', borderRadius: 4, maxHeight: 320, overflow: 'auto', marginBottom: 8 }}>
                {filteredLocalImages.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>
                    {localImages.length === 0 ? '🚫 No cached images — pull from Remote first' : 'No images match filter'}
                  </div>
                ) : filteredLocalImages.map(img => {
                  const alias = img.aliases?.[0] || img.fingerprint.substring(0, 12)
                  const sel = selectedLocal?.fingerprint === img.fingerprint
                  return (
                    <div key={img.fingerprint} onClick={() => setSelectedLocal(sel ? null : img)}
                      style={{ display: 'grid', gridTemplateColumns: '20px 1fr auto', gap: 4, padding: '4px 8px', cursor: 'pointer', background: sel ? '#1e3a5f' : 'transparent', borderBottom: '1px solid #0d1520', alignItems: 'center' }}
                      onMouseEnter={e => { if (!sel) e.currentTarget.style.background = '#111b2b' }}
                      onMouseLeave={e => { if (!sel) e.currentTarget.style.background = 'transparent' }}
                    >
                      <span style={{ color: sel ? '#60a5fa' : '#4a5568', fontSize: 12 }}>{sel ? '◉' : '○'}</span>
                      <span style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{alias}</span>
                      <span style={{ fontSize: 9, color: '#4a5568', textAlign: 'right', minWidth: 40 }}>{fmtBytes(img.size)}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {/* ── REMOTE ── (responsive) */}
            {sourceTab === 'remote' && (
              <>
                <div style={{ marginBottom: 8, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ color: '#4a5568', fontSize: 10 }}>Remote:</span>
                  {remotes.map(r => (
                    <button key={r.name} onClick={() => setRemote(r.name)} style={btn(remote === r.name)}>{r.name}</button>
                  ))}
                  <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                    {['name', 'version'].map(s => (
                      <button key={s} onClick={() => setSort(s)} style={{ ...btn(sort === s), padding: '2px 6px', fontSize: 9 }}>
                        {s === 'name' ? 'A-Z' : '# Vers'}
                      </button>
                    ))}
                  </span>
                </div>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="🔍 Search images... (e.g. ubuntu, alpine, 24.04)"
                  onKeyDown={e => { if (e.key === 'Enter') fetchRemoteImages() }}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none', boxSizing: 'border-box', marginBottom: 8 }}
                />
                {loadingImages ? (
                  <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>Loading images...</div>
                ) : (
                  <div style={{ maxHeight: 260, overflow: 'auto', border: '1px solid #1a2538', borderRadius: 4 }}>
                    {filteredRemoteGroups.length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', color: '#4a5568' }}>No images found</div>
                    ) : filteredRemoteGroups.map(g => (
                      <div key={g.name}>
                        <div style={{ padding: '3px 8px', background: '#111b2b', borderBottom: '1px solid #0d1520', color: '#e2e8f0', fontSize: 10, fontWeight: 600 }}>
                          {g.name} <span style={{ color: '#4a5568', fontWeight: 400 }}>({g.variants.length})</span>
                        </div>
                        {g.variants.map((v, i) => {
                          const sel = selectedVariant?.alias === v.alias && selectedVariant?.architecture === v.architecture
                          return (
                            <div key={i} onClick={() => setSelectedVariant(sel ? null : v)}
                              style={{ display: 'grid', gridTemplateColumns: '20px 1fr auto', gap: 4, padding: '2px 8px', cursor: 'pointer', background: sel ? '#1e3a5f' : 'transparent', borderBottom: '1px solid #0d1520', alignItems: 'center' }}
                              onMouseEnter={e => { if (!sel) e.currentTarget.style.background = '#111b2b' }}
                              onMouseLeave={e => { if (!sel) e.currentTarget.style.background = 'transparent' }}
                            >
                              <span style={{ color: sel ? '#60a5fa' : '#4a5568', fontSize: 12 }}>{sel ? '◉' : '○'}</span>
                              <span style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.alias}</span>
                              <span style={{ fontSize: 9, color: '#4a5568', textAlign: 'right', minWidth: 30 }}>{v.size > 1073741824 ? (v.size / 1073741824).toFixed(1) + 'GB' : (v.size / 1048576).toFixed(0) + 'MB'}</span>
                            </div>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            <div style={{ marginTop: 8, textAlign: 'right' }}>
              <button onClick={() => getImageRef() && setStep(2)} disabled={!getImageRef()}
                style={{ padding: '6px 20px', borderRadius: 6, border: 'none', background: getImageRef() ? '#3b82f6' : '#1a2538', color: getImageRef() ? '#fff' : '#4a5568', fontSize: 11, cursor: getImageRef() ? 'pointer' : 'default', fontWeight: 600 }}
              >Next →</button>
            </div>
          </div>
        )}

        {/* ── Success screen (replaces step 1 after deploy) ── */}
        {step === 1 && result && (
          <div style={{ textAlign: 'center', padding: 30 }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>✅</div>
            <div style={{ color: '#22c55e', fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Container Created!</div>
            <div style={{ fontSize: 12, color: '#8896a6', marginBottom: 4 }}>
              <span style={{ fontWeight: 600, color: '#e2e8f0' }}>{result.name}</span> from {result.image}
            </div>
            <div style={{ fontSize: 11, color: '#4a5568', marginBottom: 20 }}>Auto-start: ✅ Yes</div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={viewContainer}
                style={{ padding: '8px 24px', borderRadius: 6, border: 'none', background: '#3b82f6', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >📦 View Container</button>
              <button onClick={reset}
                style={{ padding: '8px 24px', borderRadius: 6, border: '1px solid #1e2a3d', background: 'transparent', color: '#e2e8f0', fontSize: 12, cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
              >🆕 Create Another</button>
              <button onClick={() => winId ? wm.close(winId) : wm.close('')}
                style={{ padding: '8px 24px', borderRadius: 6, border: '1px solid #1a2538', background: 'transparent', color: '#8896a6', fontSize: 12, cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#e2e8f0'; e.currentTarget.style.borderColor = '#1e2a3d' }}
                onMouseLeave={e => { e.currentTarget.style.color = '#8896a6'; e.currentTarget.style.borderColor = '#1a2538' }}
              >✕ Close</button>
            </div>
          </div>
        )}

        {/* STEP 2: Configure */}
        {step === 2 && (
          <div style={{ maxWidth: 400, margin: '0 auto' }}>
            {/* Selected image summary */}
            <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 4, padding: '6px 10px', background: '#111b2b', borderRadius: 4, marginBottom: 12, fontSize: 10 }}>
              <span style={{ color: '#4a5568' }}>Image:</span><span style={{ color: '#e2e8f0' }}>{getImageLabel()}</span>
              <span style={{ color: '#4a5568' }}>Type:</span><span style={{ color: '#e2e8f0' }}>{getImageType() === 'container' ? '📦 Container' : '💻 VM'}</span>
              <span style={{ color: '#4a5568' }}>Arch:</span><span style={{ color: '#e2e8f0' }}>{getImageArch()}</span>
            </div>

            {/* Container name */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 10, color: '#4a5568', marginBottom: 4 }}>Container Name <span style={{ color: '#ef4444' }}>*</span></div>
              <input value={name} onChange={e => setName(e.target.value)}
                placeholder="e.g. my-container"
                style={{ width: '100%', padding: '6px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            {/* Resource config */}
            <div style={{ background: '#111b2b', borderRadius: 4, padding: 10, marginBottom: 12 }}>
              <div style={{ fontSize: 10, color: '#eab308', fontWeight: 600, marginBottom: 8 }}>⚙️ Resource Allocation</div>

              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10, color: '#4a5568', marginBottom: 4 }}>CPU Cores</div>
                <input value={cpuCores} onChange={e => setCpuCores(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Leave empty for default"
                  style={{ width: '100%', padding: '5px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10, color: '#4a5568', marginBottom: 4 }}>Memory</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={memoryVal} onChange={e => setMemoryVal(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Size"
                    style={{ flex: 1, padding: '5px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none' }}
                  />
                  <select value={memoryUnit} onChange={e => setMemoryUnit(e.target.value)}
                    style={{ padding: '5px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none' }}
                  >
                    <option value="MiB">MB</option>
                    <option value="GiB">GB</option>
                  </select>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#4a5568', marginBottom: 4 }}>Root Disk Size</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={diskVal} onChange={e => setDiskVal(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Size"
                    style={{ flex: 1, padding: '5px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none' }}
                  />
                  <select value={diskUnit} onChange={e => setDiskUnit(e.target.value)}
                    style={{ padding: '5px 8px', borderRadius: 4, background: '#0a0e17', border: '1px solid #1a2538', color: '#e2e8f0', fontSize: 11, outline: 'none' }}
                  >
                    <option value="GiB">GB</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Start checkbox */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={start} onChange={e => setStart(e.target.checked)} style={{ accentColor: '#22c55e' }} />
                <span style={{ fontSize: 11 }}>▶ Start container after creation</span>
              </label>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
              <button onClick={() => setStep(1)} style={{ padding: '6px 20px', borderRadius: 6, border: '1px solid #1a2538', background: 'transparent', color: '#8896a6', fontSize: 11, cursor: 'pointer' }}>← Back</button>
              <button onClick={() => setStep(3)} disabled={!name.trim()}
                style={{ padding: '6px 20px', borderRadius: 6, border: 'none', background: name.trim() ? '#3b82f6' : '#1a2538', color: name.trim() ? '#fff' : '#4a5568', fontSize: 11, cursor: name.trim() ? 'pointer' : 'default', fontWeight: 600 }}
              >Next →</button>
            </div>
          </div>
        )}

        {/* STEP 3: Review & Create */}
        {step === 3 && !creating && !result && (
          <div style={{ maxWidth: 420, margin: '0 auto' }}>
            <div style={{ background: '#111b2b', borderRadius: 6, padding: 12, marginBottom: 16 }}>
              <div style={{ fontSize: 10, color: '#4a5568', marginBottom: 8, fontWeight: 600 }}>📋 Deployment Summary</div>

              {/* Image info */}
              <div style={{ fontSize: 10, color: '#8896a6', marginBottom: 4 }}>Image</div>
              <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 3, fontSize: 11, marginBottom: 10, padding: '4px 6px', background: '#0a0e17', borderRadius: 4 }}>
                <span style={{ color: '#4a5568' }}>Source:</span><span>{getImageLabel()}</span>
                <span style={{ color: '#4a5568' }}>Type:</span><span>{getImageType() === 'container' ? '📦 Container' : '💻 Virtual Machine'}</span>
                <span style={{ color: '#4a5568' }}>Arch:</span><span>{getImageArch()}</span>
              </div>

              {/* Container info */}
              <div style={{ fontSize: 10, color: '#8896a6', marginBottom: 4 }}>Container</div>
              <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 3, fontSize: 11, marginBottom: 10, padding: '4px 6px', background: '#0a0e17', borderRadius: 4 }}>
                <span style={{ color: '#4a5568' }}>Name:</span><span style={{ fontWeight: 600 }}>{name.trim()}</span>
                <span style={{ color: '#4a5568' }}>Auto-start:</span><span>{start ? '✅ Yes' : '❌ No'}</span>
              </div>

              {/* Resource allocation */}
              <div style={{ fontSize: 10, color: '#8896a6', marginBottom: 4 }}>Resource Allocation</div>
              <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 3, fontSize: 11, padding: '4px 6px', background: '#0a0e17', borderRadius: 4 }}>
                <span style={{ color: '#4a5568' }}>CPU:</span><span>{cpuCores ? `${cpuCores} core${parseInt(cpuCores) > 1 ? 's' : ''}` : 'Default (unlimited)'}</span>
                <span style={{ color: '#4a5568' }}>Memory:</span><span>{memoryVal ? `${memoryVal} ${memoryUnit}` : 'Default (unlimited)'}</span>
                <span style={{ color: '#4a5568' }}>Disk:</span><span>{diskVal ? `${diskVal} ${diskUnit}` : 'Default (from image)'}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
              <button onClick={() => setStep(2)} style={{ padding: '6px 20px', borderRadius: 6, border: '1px solid #1a2538', background: 'transparent', color: '#8896a6', fontSize: 11, cursor: 'pointer' }}>← Back</button>
              <button onClick={doCreate}
                style={{ padding: '7px 28px', borderRadius: 6, border: 'none', background: '#22c55e', color: '#fff', fontSize: 11, cursor: 'pointer', fontWeight: 700 }}
              >🚀 Deploy Container</button>
            </div>
          </div>
        )}

        {/* ── Creating / Loading ── */}
        {step === 3 && creating && (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>⏳</div>
            <div style={{ fontSize: 14, color: '#e2e8f0', fontWeight: 600, marginBottom: 4 }}>Creating Container...</div>
            <div style={{ fontSize: 11, color: '#8896a6', marginBottom: 16 }}>
              Deploying <span style={{ fontWeight: 600, color: '#e2e8f0' }}>{name}</span> from {getImageLabel()}
            </div>
            <div style={{ width: 240, height: 4, background: '#1a2538', borderRadius: 2, margin: '0 auto', overflow: 'hidden' }}>
              <div style={{
                width: '40%', height: '100%', background: 'linear-gradient(90deg, #3b82f6, #22c55e)',
                borderRadius: 2, animation: 'loadProgress 1.2s ease-in-out infinite',
              }} />
            </div>
            <div style={{ fontSize: 10, color: '#4a5568', marginTop: 8 }}>Please wait...</div>
          </div>
        )}

        {/* ── Success on step 3 (after deploy) ── */}
        {step === 3 && !creating && result && (
          <div style={{ textAlign: 'center', padding: 30 }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>✅</div>
            <div style={{ color: '#22c55e', fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Container Created Successfully!</div>
            <div style={{ fontSize: 12, color: '#8896a6', marginBottom: 4 }}>
              <span style={{ fontWeight: 600, color: '#e2e8f0' }}>{result.name}</span> from {result.image}
            </div>
            <div style={{ fontSize: 11, color: '#4a5568', marginBottom: 20 }}>Auto-start: ✅ Yes</div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={viewContainer}
                style={{ padding: '8px 24px', borderRadius: 6, border: 'none', background: '#3b82f6', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >📦 View Container</button>
              <button onClick={reset}
                style={{ padding: '8px 24px', borderRadius: 6, border: '1px solid #1e2a3d', background: 'transparent', color: '#e2e8f0', fontSize: 12, cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#1e2a3a' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
              >🆕 Create Another</button>
              <button onClick={() => winId ? wm.close(winId) : wm.close('')
                } style={{ padding: '8px 24px', borderRadius: 6, border: '1px solid #1a2538', background: 'transparent', color: '#8896a6', fontSize: 12, cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#e2e8f0'; e.currentTarget.style.borderColor = '#1e2a3d' }}
                onMouseLeave={e => { e.currentTarget.style.color = '#8896a6'; e.currentTarget.style.borderColor = '#1a2538' }}
              >✕ Close</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}