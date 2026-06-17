import { useEffect, useState, useRef, useCallback } from 'react'
import { api, fmtBytes } from '../hooks/useApi'
import type { WinManager } from '../store/WindowManager'

interface Props { wm: WinManager; winId?: string; appProps?: Record<string, any> }

interface FileEntry {
  name: string
  is_dir: boolean
  size: number
  mode: string
  mtime: number
}

interface ArchiveEntry {
  name: string
  size: number
  is_dir: boolean
}

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp']
const ARCHIVE_EXTS = ['.zip', '.tar', '.tar.gz', '.tar.xz', '.tar.bz2', '.tgz', '.tbz2', '.gz', '.xz', '.bz2']

const ICONS: Record<string, string> = {
  '.ts': '🔷', '.tsx': '⚛️', '.js': '🟨', '.jsx': '⚛️',
  '.py': '🐍', '.json': '📋', '.yaml': '📋', '.yml': '📋',
  '.md': '📝', '.txt': '📄', '.log': '📋', '.conf': '⚙️',
  '.sh': '💻', '.bash': '💻', '.env': '🔒', '.gitignore': '🙈',
  '.png': '🖼️', '.jpg': '🖼️', '.jpeg': '🖼️', '.gif': '🖼️',
  '.svg': '🖼️', '.ico': '🖼️', '.webp': '🖼️',
  '.zip': '📦', '.tar': '📦', '.gz': '📦', '.xz': '📦',
  '.pdf': '📕', '.toml': '📋', '.css': '🎨', '.html': '🌐',
  '.lock': '🔒', '.pem': '🔑', '.key': '🔑', '.pub': '🔑',
}

function getExt(n: string) { const i = n.lastIndexOf('.'); return i >= 0 ? n.substring(i).toLowerCase() : '' }
function isImage(n: string) { return IMAGE_EXTS.includes(getExt(n)) }
function isArchive(n: string) { return ARCHIVE_EXTS.some(e => n.toLowerCase().endsWith(e)) }

// ── style shortcuts ──
const C = {
  dark: '#080c14',
  panel: '#0c1120',
  border: '#141d30',
  header: '#0f1628',
  text: '#e2e8f0',
  dim: '#4a5a7a',
  muted: '#2d3a55',
  accent: '#3b82f6',
  accentBg: '#1a2745',
  hoverBg: '#101a2e',
  selBg: '#1a2d4a',
  green: '#22c55e',
  yellow: '#eab308',
  red: '#ef4444',
  blue: '#60a5fa',
  fontMono: "'JetBrains Mono',monospace",
}

const rowBase: React.CSSProperties = {
  display: 'grid', gap: 0, padding: '3px 10px', cursor: 'pointer',
  borderBottom: '1px solid #0d1520', alignItems: 'center', minHeight: 24, fontSize: 11,
}

function btn(label: string, onClick: () => void, color = '#8896a6', disabled = false) {
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ padding: '2px 6px', borderRadius: 3, border: '1px solid ' + C.border, background: 'transparent', color: disabled ? C.dim : color, fontSize: 9, cursor: disabled ? 'default' : 'pointer', lineHeight: 1.4, whiteSpace: 'nowrap', flexShrink: 0 }}
    >{label}</button>
  )
}

export default function FileManager({ wm, appProps }: Props) {
  const initialMode = appProps?.container ? 'container' : 'local'
  const [mode, setMode] = useState<'local' | 'container'>(initialMode)
  const [container, setContainer] = useState<string>(appProps?.container || '')
  const [containers, setContainers] = useState<string[]>([])
  const [path, setPath] = useState('/')
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const [viewFile, setViewFile] = useState<{ path: string; name: string; encoding: string; content: string; size: number } | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [archiveInfo, setArchiveInfo] = useState<ArchiveEntry[] | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [extractDest, setExtractDest] = useState('')

  const [previewData, setPreviewData] = useState<{ encoding: string; content: string; size: number } | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  const [showUpload, setShowUpload] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pathInputRef = useRef<HTMLInputElement>(null)
  const splitRef = useRef<HTMLDivElement>(null)
  const [splitWidth, setSplitWidth] = useState(900)
  const [editingPath, setEditingPath] = useState(false)
  const [pathInput, setPathInput] = useState('')

  useEffect(() => {
    api<{ containers: { name: string }[] }>('GET', '/api/containers').then(d => {
      if (d?.containers) {
        const names = d.containers.map(c => c.name).sort()
        setContainers(names)
        if (!container && names.length > 0) setContainer(names[0])
      }
    })
  }, [])

  const buildParams = useCallback((p: string, extra?: Record<string, string>) => {
    const params = new URLSearchParams({ path: p })
    if (mode === 'container' && container) params.set('container', container)
    if (extra) for (const [k, v] of Object.entries(extra)) params.set(k, v)
    return params
  }, [mode, container])

  const fetchDir = useCallback(async (p: string) => {
    setLoading(true); setError(null); setSelected(null)
    const d = await api<{ entries: FileEntry[] }>('GET', `/api/files/list?${buildParams(p)}`)
    if (d?.entries) setEntries(d.entries)
    else { setError('Failed to list directory'); setEntries([]) }
    setLoading(false)
  }, [buildParams])

  useEffect(() => { fetchDir(path) }, [path, fetchDir])

  const loadPreview = useCallback(async (name: string) => {
    const filePath = path === '/' ? `/${name}` : `${path}/${name}`
    setPreviewLoading(true)
    setPreviewData(null)
    const d = await api<{ encoding: string; content: string; size: number }>('GET', `/api/files/read?${buildParams(filePath)}`)
    if (d) setPreviewData(d)
    else setPreviewData(null)
    setPreviewLoading(false)
  }, [path, buildParams])

  useEffect(() => {
    const entry = entries.find(e => e.name === selected)
    if (selected && entry && !entry.is_dir && !loading) {
      loadPreview(selected)
    } else {
      setPreviewData(null)
    }
  }, [selected, entries, loading, loadPreview])

  useEffect(() => {
    if (!splitRef.current) return
    const el = splitRef.current
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) setSplitWidth(entry.contentRect.width)
    })
    ro.observe(el)
    setSplitWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  const clearSel = () => { setSelected(null); setPreviewData(null) }
  const enterDir = (name: string) => setPath(path === '/' ? `/${name}` : `${path}/${name}`)
  const goUp = () => { if (path !== '/') setPath(path.substring(0, path.lastIndexOf('/')) || '/') }
  const pathParts = path.split('/').filter(Boolean)
  const navigateTo = (idx: number) => setPath('/' + pathParts.slice(0, idx + 1).join('/'))

  const fmtDate = (ts: number) => {
    const d = new Date(ts * 1000); const now = new Date()
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    if ((now.getTime() - d.getTime()) / 86400000 < 7) return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  const getIcon = (e: FileEntry) => e.is_dir ? '📁' : ICONS[getExt(e.name)] || '📄'

  const openFile = async (name: string) => {
    const filePath = path === '/' ? `/${name}` : `${path}/${name}`
    setArchiveInfo(null); setIsEditing(false)
    if (isArchive(name)) {
      setViewFile({ path: filePath, name, encoding: 'archive', content: '', size: 0 })
      const d = await api<{ entries: ArchiveEntry[] }>('POST', '/api/files/archive/info', { path: filePath, container: mode === 'container' ? container : null })
      if (d?.entries) { setArchiveInfo(d.entries); setExtractDest(filePath.substring(0, filePath.lastIndexOf('/')+1)+name.replace(/\.(tar\.|t|)/,'').replace(/\.[^.]+$/,'')||'/tmp/extracted') }
      return
    }
    const d = await api<{ encoding: string; content: string; size: number }>('GET', `/api/files/read?${buildParams(filePath)}`)
    if (d) { setViewFile({ path: filePath, name, encoding: d.encoding, content: d.content, size: d.size }); if (d.encoding === 'text') setEditContent(d.content) }
  }

  const saveFile = async () => {
    if (!viewFile) return
    const b64 = btoa(unescape(encodeURIComponent(editContent)))
    const r = await api('POST', '/api/files/write', { path: viewFile.path, content_b64: b64, container: mode === 'container' ? container : null })
    if (r) { setIsEditing(false); setViewFile(prev => prev ? {...prev, content: editContent} : null) }
    else setError('Failed to save file')
  }

  const doExtract = async () => {
    if (!viewFile || !extractDest) return
    setExtracting(true)
    const r = await api<{ status: string }>('POST', '/api/files/archive/extract', { path: viewFile.path, destination: extractDest, container: mode === 'container' ? container : null })
    if (r?.status === 'ok') { setViewFile(null); setArchiveInfo(null); fetchDir(path) }
    else setError('Extraction failed')
    setExtracting(false)
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const bytes = new Uint8Array(buf)
      let bin = ''; for (let i=0; i<bytes.length; i++) bin += String.fromCharCode(bytes[i])
      const b64 = btoa(bin)
      const targetPath = path === '/' ? `/${file.name}` : `${path}/${file.name}`
      const r = await api('POST', '/api/files/write', { path: targetPath, content_b64: b64, container: mode === 'container' ? container : null })
      if (r) fetchDir(path); else setError('Upload failed')
    } catch(err: any) { setError(err.message||'Upload failed') }
    setShowUpload(false)
  }

  const newFolder = async () => {
    const name = prompt('Enter folder name:')
    if (!name) return
    const targetPath = path === '/' ? `/${name}` : `${path}/${name}`
    const r = await api('POST', '/api/files/mkdir', { path: targetPath, container: mode === 'container' ? container : null })
    if (r) fetchDir(path); else setError('Failed to create folder')
  }

  const newFile = async () => {
    const name = prompt('Enter file name:')
    if (!name) return
    if (name.includes('/')) { setError('File name cannot contain /'); return }
    const targetPath = path === '/' ? `/${name}` : `${path}/${name}`
    const r = await api('POST', '/api/files/touch', { path: targetPath, container: mode === 'container' ? container : null })
    if (r) fetchDir(path); else setError('Failed to create file')
  }

  const deleteSelected = async () => {
    if (!selected) return
    if (!confirm(`Delete "${selected}"?`)) return
    const targetPath = path === '/' ? `/${selected}` : `${path}/${selected}`
    const r = await api('DELETE', `/api/files/delete?${buildParams(targetPath)}`)
    if (r) { setSelected(null); fetchDir(path) } else setError('Delete failed')
  }

  // ── derived CSS vars ──
  const selEntry = selected ? entries.find(e => e.name === selected) : null
  const showPreview = selected && selEntry && !selEntry.is_dir && !loading && splitWidth >= 320
  // When preview is showing, file list gets ~30% of total width
  const fileListWidth = showPreview ? splitWidth * 0.3 : splitWidth
  const bp = fileListWidth >= 300 ? 'wide' : fileListWidth >= 150 ? 'medium' : 'narrow'
  const gridCols = bp === 'wide' ? '26px 1fr 60px 50px 72px' : bp === 'medium' ? '26px 1fr 60px' : '24px 1fr'

  return (
    <div style={{ width:'100%', height:'100%', display:'flex', flexDirection:'column', color: C.text, fontSize: 11, background: C.dark }}>

      {/* ── Toolbar ── */}
      <div style={{ display:'flex', gap:4, padding:'3px 6px', background: C.panel, borderBottom:'1px solid ' + C.border, flexShrink:0, alignItems:'center', flexWrap:'wrap' }}>
        <button onClick={() => setMode(mode==='local'?'container':'local')}
          style={{ padding:'2px 8px', borderRadius:3, border: mode==='container'?'1px solid '+C.green:'1px solid '+C.accent, background: mode==='container'?'#0f261a':'#15203a', color: mode==='container'?C.green:C.blue, fontSize:9, fontWeight:600, cursor:'pointer', lineHeight:1.5 }}
        >{mode==='local'?'🖥 Local':'📦 Container'}</button>
        {mode==='container' && (
          <select value={container} onChange={e=>setContainer(e.target.value)}
            style={{ padding:'1px 4px', borderRadius:3, background: C.dark, border:'1px solid ' + C.border, color: C.text, fontSize:9, outline:'none' }}
          >{containers.map(c=><option key={c} value={c}>{c}</option>)}</select>
        )}
        <span style={{ color: C.muted, fontSize:8 }}>|</span>
        {btn('🔄 '+(loading?'...':'Refresh'), ()=>fetchDir(path), C.dim, loading)}
        {btn('+ File', newFile, C.green)}
        {btn('+ Folder', newFolder, C.yellow)}
        {btn('+ Upload', ()=>setShowUpload(true), C.blue)}
        <span style={{ flex:1 }} />
        {btn('🗑 Delete', deleteSelected, C.red, !selected)}
      </div>

      {/* ── Path bar ── */}
      <div style={{ display:'flex', alignItems:'center', gap:2, padding:'2px 6px', background: C.panel, borderBottom:'1px solid ' + C.border, flexShrink:0 }}>
        <button onClick={goUp} disabled={path==='/'}
          style={{ background:'none', border:'none', color: path==='/'?C.dim:C.dim, cursor: path==='/'?'default':'pointer', fontSize:10, padding:'0 2px', opacity: path==='/'?0.3:1 }}
        >⬆</button>
        {editingPath ? (
          <input autoFocus ref={pathInputRef} value={pathInput} onChange={e=>setPathInput(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'){setPath(pathInput);setEditingPath(false)};if(e.key==='Escape')setEditingPath(false)}} onBlur={()=>setEditingPath(false)}
            style={{ flex:1, padding:'1px 4px', borderRadius:3, background: C.dark, border:'1px solid ' + C.accent, color: C.text, fontSize:10, outline:'none', fontFamily: C.fontMono }}
          />
        ) : (
          <div style={{ display:'flex', alignItems:'center', flex:1, overflow:'hidden' }} onClick={()=>{setPathInput(path);setEditingPath(true)}}>
            <span onClick={(e)=>{e.stopPropagation();setPath('/')}} style={{ cursor:'pointer', color: C.blue, fontSize:10, padding:'0 3px', fontWeight:600 }}>root</span>
            {pathParts.map((part,i)=>(
              <span key={i} style={{ display:'flex', alignItems:'center', minWidth:0 }}>
                <span style={{ color: C.muted, fontSize:9, marginRight:1 }}>/</span>
                <span onClick={(e)=>{e.stopPropagation();navigateTo(i)}}
                  style={{ cursor:'pointer', color: C.text, fontSize:10, padding:'0 3px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth: bp==='wide'?120:72, fontWeight: i===pathParts.length-1?500:400 }}
                >{part}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div style={{ padding:'2px 6px', background:'rgba(239,68,68,.08)', color: C.red, fontSize:9, borderBottom:'1px solid rgba(239,68,68,.15)', flexShrink:0, display:'flex', alignItems:'center', gap:6 }}>
          <span>⚠</span><span style={{ flex:1 }}>{error}</span>
          <button onClick={()=>setError(null)} style={{ background:'none', border:'none', color: C.red, cursor:'pointer', fontSize:10, padding:0 }}>✕</button>
        </div>
      )}

      {/* ── Split: file list + preview ── */}
      <div ref={splitRef} style={{ flex:1, display:'grid', gridTemplateColumns: showPreview ? 'minmax(220px, 30%) minmax(0,1fr)' : '1fr', overflow:'hidden' }}>

        {/* LEFT: File list (20%) */}
        <div style={{ display:'flex', flexDirection:'column', overflow:'hidden' }}>

          {/* header row */}
          <div style={{ display:'grid', gridTemplateColumns: gridCols, padding:'2px 8px', background: C.header, borderBottom:'1px solid ' + C.border, color: C.dim, fontSize:8, fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, flexShrink:0, alignItems:'center', minHeight:18 }}>
            <span></span>
            <span>Name</span>
            {bp !== 'narrow' && <span style={{ textAlign:'right' }}>Size</span>}
            {bp==='wide' && <><span>Type</span><span>Modified</span></>}
          </div>

          {/* file rows */}
          <div style={{ flex:1, overflow:'auto' }}>
            {loading ? (
              <div style={{ padding:16, textAlign:'center', color: C.dim, fontSize:10 }}>Loading...</div>
            ) : entries.length===0 ? (
              <div style={{ padding:16, textAlign:'center', color: C.dim, fontSize:10 }}>Empty directory</div>
            ) : (
              <div>
                {path!=='/' && (
                  <div onClick={goUp} style={{ ...rowBase, gridTemplateColumns: gridCols, padding:'3px 8px' }}
                    onMouseEnter={e=>e.currentTarget.style.background= C.hoverBg} onMouseLeave={e=>e.currentTarget.style.background='transparent'}
                  >
                    <span style={{ fontSize:12 }}>📁</span>
                    <span style={{ color: C.blue, fontWeight:500 }}>..</span>
                    {bp !== 'narrow' && <span style={{ textAlign:'right', color: C.dim }}></span>}
                    {bp==='wide' && <><span style={{ color: C.dim }}>PARENT</span><span style={{ color: C.dim }}></span></>}
                  </div>
                )}
                {entries.map((entry, idx) => {
                  const sel = selected===entry.name
                  const z = idx % 2 === 1
                  return (
                    <div key={entry.name}
                      onClick={()=>{ if(entry.is_dir) enterDir(entry.name); else setSelected(entry.name===selected?null:entry.name) }}
                      onDoubleClick={()=>{ if(!entry.is_dir) openFile(entry.name) }}
                      style={{
                        ...rowBase,
                        gridTemplateColumns: gridCols,
                        background: sel ? C.selBg : z ? '#090d19' : 'transparent',
                      }}
                      onMouseEnter={e=>{if(!sel)e.currentTarget.style.background= C.hoverBg}}
                      onMouseLeave={e=>{if(!sel)e.currentTarget.style.background= z ? '#090d19' : 'transparent'}}
                    >
                      <span style={{ fontSize:12, lineHeight:1.5 }}>{getIcon(entry)}</span>
                      <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', color: entry.is_dir ? C.blue : C.text, fontWeight: entry.is_dir ? 500 : 400 }}>{entry.name}</span>
                      {bp !== 'narrow' && <span style={{ textAlign:'right', color: C.dim }}>{entry.is_dir ? '—' : fmtBytes(entry.size)}</span>}
                      {bp==='wide' && <span style={{ color: C.dim, fontSize:9 }}>{entry.is_dir ? 'DIR' : 'FILE'}</span>}
                      {bp==='wide' && <span style={{ color: C.dim, fontSize:9 }}>{fmtDate(entry.mtime)}</span>}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Preview panel (80%) - fill height */}
        {showPreview && (
          <div style={{ borderLeft:'1px solid ' + C.border, display:'flex', flexDirection:'column', background: C.panel, overflow:'hidden', minWidth:0 }}>
            <div style={{ padding:'5px 10px', borderBottom:'1px solid ' + C.border, display:'flex', alignItems:'center', gap:5, flexShrink:0, minHeight:26 }}>
              <span style={{ fontSize:14 }}>{getIcon(selEntry!)}</span>
              <span style={{ fontSize:10, fontWeight:600, color: C.text, flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{selEntry!.name}</span>
              <span style={{ fontSize:8, color: C.dim, flexShrink:0 }}>{fmtBytes(selEntry!.size)}</span>
              <button onClick={clearSel} style={{ background:'none', border:'none', color: C.dim, cursor:'pointer', fontSize:11, padding:'0 2px', lineHeight:1, flexShrink:0 }}>✕</button>
            </div>
            <div style={{ padding:'4px 10px', borderBottom:'1px solid ' + C.border, display:'flex', gap:4, flexShrink:0, flexWrap:'wrap' }}>
              {btn('📂 Open', ()=>openFile(selEntry!.name), C.blue)}
              {previewData?.encoding==='text' && btn('✏️ Edit', async()=>{ await openFile(selEntry!.name); setIsEditing(true) }, C.yellow)}
              {btn('⬇ Download', ()=>{
                if(previewData){const a=document.createElement('a');a.href=previewData.encoding==='base64'?`data:application/octet-stream;base64,${previewData.content}`:'data:text/plain;charset=utf-8,'+encodeURIComponent(previewData.content);a.download=selEntry!.name;a.click()}
              }, C.blue, !previewData)}
              {btn('🗑 Delete', deleteSelected, C.red)}
            </div>
            <div style={{ flex:1, overflow:'auto', padding:'12px 16px', display:'flex', flexDirection:'column' }}>
              {previewLoading ? (
                <div style={{ padding:12, textAlign:'center', color: C.dim, fontSize:9 }}>Loading preview...</div>
              ) : previewData ? (
                <>
                  {previewData.encoding==='base64' && isImage(selEntry!.name) && (
                    <div style={{ padding:6, textAlign:'center' }}>
                      <img src={`data:image/${getExt(selEntry!.name).replace('.','')};base64,${previewData.content}`} alt={selEntry!.name}
                        style={{ maxWidth:'100%', maxHeight:160, borderRadius:3, objectFit:'contain' }} />
                    </div>
                  )}
                  {previewData.encoding==='text' && (
                    <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
                      <pre style={{ margin:'auto', fontSize:9, lineHeight:1.5, color: C.text, fontFamily: C.fontMono, whiteSpace:'pre-wrap', wordBreak:'break-all', background:'transparent', maxWidth:'100%', padding:'8px 16px', boxSizing:'border-box' }}>
                        {previewData.content.split('\n').slice(0, 60).join('\n')}
                        {previewData.content.split('\n').length > 60 && `\n\n/* … ${previewData.content.split('\n').length - 60} more lines … */`}
                      </pre>
                    </div>
                  )}
                  {previewData.encoding==='base64' && isArchive(selEntry!.name) && (
                    <div style={{ padding:12, textAlign:'center', color: C.dim }}>
                      <div style={{ fontSize:22, marginBottom:4 }}>📦</div>
                      <div style={{ fontSize:9, color:'#8896a6' }}>Archive file</div>
                      <div style={{ marginTop:6 }}>{btn('📦 Browse', ()=>openFile(selEntry!.name), C.yellow)}</div>
                    </div>
                  )}
                  {previewData.encoding==='base64' && !isImage(selEntry!.name) && !isArchive(selEntry!.name) && (
                    <div style={{ padding:12, textAlign:'center', color: C.dim }}>
                      <div style={{ fontSize:22, marginBottom:4 }}>📁</div>
                      <div style={{ fontSize:9 }}>Binary file</div>
                    </div>
                  )}
                </>
              ) : (
                <div style={{ padding:12, textAlign:'center', color: C.dim, fontSize:9 }}>Loading...</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Status bar ── */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'2px 10px', background: C.header, borderTop:'1px solid ' + C.border, flexShrink:0, minHeight:18, fontSize:8, color: C.dim }}>
        <span>{entries.length} item{entries.length !== 1 ? 's' : ''}</span>
        <span>{path}</span>
        {selected && selEntry ? <span>{selected} · {fmtBytes(selEntry.size)}</span> : <span></span>}
      </div>

      {/* ── Hidden file input ── */}
      <input ref={fileInputRef} type="file" style={{ display:'none' }} onChange={handleUpload} />

      {/* ── Upload dialog ── */}
      {showUpload && (
        <div style={{ position:'fixed', inset:0, zIndex:99999, background:'rgba(0,0,0,.4)', display:'flex', alignItems:'center', justifyContent:'center' }} onClick={()=>setShowUpload(false)}>
          <div onClick={e=>e.stopPropagation()} style={{ background: C.panel, border:'1px solid ' + C.border, borderRadius:6, padding:16, minWidth:260, textAlign:'center' }}>
            <div style={{ marginBottom:10, color: C.text, fontSize:12, fontWeight:600 }}>Upload File</div>
            <div style={{ fontSize:9, color: C.dim, marginBottom:12 }}>to {path}</div>
            <button onClick={()=>fileInputRef.current?.click()} style={{ padding:'6px 16px', borderRadius:4, border:'1px solid ' + C.accent, background: C.accentBg, color: C.blue, fontSize:10, cursor:'pointer' }}>📤 Choose File</button>
            <div style={{ marginTop:8 }}><button onClick={()=>setShowUpload(false)} style={{ background:'none', border:'none', color: C.dim, fontSize:9, cursor:'pointer' }}>Cancel</button></div>
          </div>
        </div>
      )}

      {/* ── File Viewer Modal ── */}
      {viewFile && (
        <div style={{ position:'fixed', inset:0, zIndex:99999, background:'rgba(0,0,0,.5)', display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={()=>{setViewFile(null);setArchiveInfo(null);setIsEditing(false)}}
        >
          <div onClick={e=>e.stopPropagation()} style={{ background: '#0c1120', border:'1px solid ' + C.border, borderRadius:6, width:'76%', maxWidth:680, maxHeight:'80vh', display:'flex', flexDirection:'column' }}>
            <div style={{ padding:'6px 10px', borderBottom:'1px solid ' + C.border, display:'flex', alignItems:'center', gap:6, flexShrink:0 }}>
              <span style={{ fontSize:11, fontWeight:600, color: C.text, flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ICONS[getExt(viewFile.name)]||'📄'} {viewFile.name}</span>
              {viewFile.encoding==='archive' && archiveInfo && <span style={{ fontSize:8, color: C.yellow }}>📦 {archiveInfo.length} entries</span>}
              <button onClick={()=>{setViewFile(null);setArchiveInfo(null);setIsEditing(false)}} style={{ background:'none', border:'none', color: C.dim, cursor:'pointer', fontSize:12 }}>✕</button>
            </div>
            <div style={{ flex:1, overflow:'auto', padding:8 }}>
              {viewFile.encoding==='base64' && isImage(viewFile.name) && (
                <div style={{ textAlign:'center' }}>
                  <img src={`data:image/${getExt(viewFile.name).replace('.','')};base64,${viewFile.content}`} alt={viewFile.name} style={{ maxWidth:'100%', maxHeight:'55vh', borderRadius:3 }} />
                </div>
              )}
              {viewFile.encoding==='archive' && archiveInfo && (
                <div>
                  <div style={{ marginBottom:6, display:'flex', gap:6, alignItems:'center' }}>
                    <input value={extractDest} onChange={e=>setExtractDest(e.target.value)} placeholder="Extract to..." style={{ flex:1, padding:'3px 6px', borderRadius:3, background: C.dark, border:'1px solid ' + C.border, color: C.text, fontSize:9, fontFamily: C.fontMono, outline:'none' }} />
                    <button onClick={doExtract} disabled={extracting} style={{ padding:'3px 10px', borderRadius:3, border:'none', background:extracting?C.dim:C.green, color:'#fff', fontSize:9, cursor:extracting?'default':'pointer', fontWeight:600 }}>{extracting?'⏳...':'📦 Extract'}</button>
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'18px 1fr 60px', gap:2, padding:'2px 6px', background: C.header, borderRadius:3, color: C.dim, fontSize:8, fontWeight:600, marginBottom:3 }}><span></span><span>Name</span><span style={{ textAlign:'right' }}>Size</span></div>
                  <div style={{ maxHeight:260, overflow:'auto' }}>
                    {archiveInfo.map((entry,i)=>(
                      <div key={i} style={{ display:'grid', gridTemplateColumns:'18px 1fr 60px', gap:2, padding:'1px 6px', color: entry.is_dir?C.blue:'#8896a6', fontSize:9, background: i%2===1?'#080c14':'transparent' }}>
                        <span>{entry.is_dir?'📁':'📄'}</span>
                        <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{entry.name}</span>
                        <span style={{ textAlign:'right' }}>{entry.is_dir?'—':fmtBytes(entry.size)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {viewFile.encoding==='text' && (
                isEditing ? (
                  <textarea value={editContent} onChange={e=>setEditContent(e.target.value)} style={{ width:'100%', minHeight:250, padding:6, borderRadius:3, background: C.dark, border:'1px solid ' + C.accent, color: C.text, fontSize:10, fontFamily: C.fontMono, outline:'none', resize:'vertical', boxSizing:'border-box' }} />
                ) : (
                  <pre style={{ margin:0, fontSize:10, lineHeight:1.5, color: C.text, fontFamily: C.fontMono, whiteSpace:'pre-wrap', wordBreak:'break-all' }}>{viewFile.content}</pre>
                )
              )}
              {viewFile.encoding==='base64' && !isImage(viewFile.name) && !viewFile.name.match(/\.(zip|tar|gz|xz|bz2)/) && (
                <div style={{ padding:16, textAlign:'center', color: C.dim }}><div style={{ fontSize:28, marginBottom:6 }}>📁</div><div style={{ fontSize:10 }}>Binary file — cannot display inline</div></div>
              )}
            </div>
            <div style={{ padding:'4px 10px', borderTop:'1px solid ' + C.border, display:'flex', gap:4, justifyContent:'flex-end', flexShrink:0 }}>
              {viewFile.encoding==='text' && !isEditing && <button onClick={()=>setIsEditing(true)} style={{ padding:'3px 10px', borderRadius:3, border:'1px solid ' + C.yellow, background:'rgba(234,179,8,.08)', color: C.yellow, fontSize:9, cursor:'pointer' }}>✏️ Edit</button>}
              {isEditing && <>
                <button onClick={saveFile} style={{ padding:'3px 10px', borderRadius:3, border:'none', background: C.green, color:'#fff', fontSize:9, cursor:'pointer', fontWeight:600 }}>💾 Save</button>
                <button onClick={()=>{setIsEditing(false);setEditContent(viewFile.content)}} style={{ padding:'3px 10px', borderRadius:3, border:'1px solid ' + C.border, background:'transparent', color: C.dim, fontSize:9, cursor:'pointer' }}>Cancel</button>
              </>}
              <button onClick={()=>{const a=document.createElement('a');a.href=viewFile.encoding==='base64'?`data:application/octet-stream;base64,${viewFile.content}`:'data:text/plain;charset=utf-8,'+encodeURIComponent(viewFile.content);a.download=viewFile.name;a.click()}} style={{ padding:'3px 10px', borderRadius:3, border:'1px solid ' + C.accent, background: C.accentBg, color: C.blue, fontSize:9, cursor:'pointer' }}>⬇ Download</button>
              <button onClick={()=>{setViewFile(null);setArchiveInfo(null);setIsEditing(false)}} style={{ padding:'3px 10px', borderRadius:3, border:'1px solid ' + C.border, background:'transparent', color: C.dim, fontSize:9, cursor:'pointer' }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}