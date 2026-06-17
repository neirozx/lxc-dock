import { useRef, useCallback, type ReactNode } from 'react'
import type { WinState, WinManager } from '../store/WindowManager'

interface Props {
  win: WinState
  wm: WinManager
  children: ReactNode
}

type DragState = { sx: number; sy: number; wx: number; wy: number }
type ResizeState = { sx: number; sy: number; sw: number; sh: number; dir: string; wx: number; wy: number }

export default function Window({ win, wm, children }: Props) {
  const dragRef = useRef<DragState | null>(null)
  const resizeRef = useRef<ResizeState | null>(null)

  // ── DRAG (mouse + touch) ──
  const dragStart = useCallback((clientX: number, clientY: number, target: EventTarget) => {
    wm.focus(win.id)
    if ((target as HTMLElement).closest('.win-btn')) return
    dragRef.current = { sx: clientX, sy: clientY, wx: win.x, wy: win.y }
  }, [win, wm])

  const dragMove = useCallback((clientX: number, clientY: number) => {
    if (!dragRef.current) return
    const dx = clientX - dragRef.current.sx
    const dy = clientY - dragRef.current.sy
    wm.updatePos(win.id, dragRef.current.wx + dx, dragRef.current.wy + dy)
  }, [win, wm])

  const dragEnd = useCallback(() => {
    dragRef.current = null
  }, [])

  // ── RESIZE (mouse + touch) ──
  const resizeStart = useCallback((clientX: number, clientY: number, dir: string) => {
    resizeRef.current = { sx: clientX, sy: clientY, sw: win.w, sh: win.h, dir, wx: win.x, wy: win.y }
  }, [win])

  const resizeMove = useCallback((clientX: number, clientY: number) => {
    if (!resizeRef.current) return
    const { sx, sy, sw, sh, dir, wx, wy } = resizeRef.current
    const dx = clientX - sx
    const dy = clientY - sy
    let nw = sw, nh = sh, nx = wx, ny = wy
    const minW = 260, minH = 120
    if (dir.includes('e')) nw = Math.max(minW, sw + dx)
    if (dir.includes('w')) { nw = Math.max(minW, sw - dx); nx = wx + (sw - nw) }
    if (dir.includes('s')) nh = Math.max(minH, sh + dy)
    if (dir.includes('n')) { nh = Math.max(minH, sh - dy); ny = wy + (sh - nh) }
    wm.updateSize(win.id, nw, nh)
    if (nx !== wx || ny !== wy) wm.updatePos(win.id, nx, ny)
  }, [wm])

  const resizeEnd = useCallback(() => {
    resizeRef.current = null
  }, [])

  // ── Mouse event handlers ──
  const onMouseDown = useCallback((e: React.MouseEvent) => {
    dragStart(e.clientX, e.clientY, e.target)
    const onMove = (ev: MouseEvent) => dragMove(ev.clientX, ev.clientY)
    const onUp = () => { dragEnd(); document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [dragStart, dragMove, dragEnd])

  const onResizeMouse = useCallback((e: React.MouseEvent, dir: string) => {
    e.stopPropagation()
    resizeStart(e.clientX, e.clientY, dir)
    const onMove = (ev: MouseEvent) => resizeMove(ev.clientX, ev.clientY)
    const onUp = () => { resizeEnd(); document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [resizeStart, resizeMove, resizeEnd])

  // ── Touch event handlers ──
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0]
    dragStart(t.clientX, t.clientY, e.target)
    const onMove = (ev: TouchEvent) => { ev.preventDefault(); dragMove(ev.touches[0].clientX, ev.touches[0].clientY) }
    const onUp = () => { dragEnd(); document.removeEventListener('touchmove', onMove); document.removeEventListener('touchend', onUp) }
    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onUp)
  }, [dragStart, dragMove, dragEnd])

  const onResizeTouch = useCallback((e: React.TouchEvent, dir: string) => {
    e.stopPropagation()
    const t = e.touches[0]
    resizeStart(t.clientX, t.clientY, dir)
    const onMove = (ev: TouchEvent) => { ev.preventDefault(); resizeMove(ev.touches[0].clientX, ev.touches[0].clientY) }
    const onUp = () => { resizeEnd(); document.removeEventListener('touchmove', onMove); document.removeEventListener('touchend', onUp) }
    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onUp)
  }, [resizeStart, resizeMove, resizeEnd])

  const zIdx = 100 + win.z

  return (
    <div
      className="window"
      style={{
        position: 'fixed',
        left: win.x, top: win.y,
        width: win.w, height: win.h,
        zIndex: zIdx,
        display: win.minimized ? 'none' : 'flex',
        flexDirection: 'column',
        background: '#0f1724',
        border: '1px solid #1e2a3d',
        borderRadius: 8,
        boxShadow: '0 8px 40px rgba(0,0,0,.5)',
      }}
      onMouseDown={() => wm.focus(win.id)}
    >
      {/* Title bar */}
      <div
        className="win-titlebar"
        onMouseDown={onMouseDown}
        onTouchStart={onTouchStart}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '6px 10px', cursor: 'default', flexShrink: 0,
          background: '#162033', borderBottom: '1px solid #1e2a3d',
          userSelect: 'none', WebkitUserSelect: 'none',
          touchAction: 'none',
        }}
      >
        <span style={{ fontSize: 14 }}>{win.icon}</span>
        <span style={{ fontSize: 12, fontWeight: 600, flex: 1, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{win.title}</span>
        <button className="win-btn" onClick={() => wm.minimize(win.id)}
          onMouseEnter={e => (e.currentTarget.style.background = '#1e2a3a')}
          onMouseLeave={e => (e.currentTarget.style.background = 'none')}
          style={{ background: 'none', border: 'none', color: '#8896a6', width: 28, height: 28, borderRadius: 4, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >─</button>
        <button className="win-btn" onClick={() => wm.maximize(win.id)}
          onMouseEnter={e => (e.currentTarget.style.background = '#1e2a3a')}
          onMouseLeave={e => (e.currentTarget.style.background = 'none')}
          style={{ background: 'none', border: 'none', color: '#8896a6', width: 28, height: 28, borderRadius: 4, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >□</button>
        <button className="win-btn" onClick={() => wm.close(win.id)}
          onMouseEnter={e => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#8896a6' }}
          style={{ background: 'none', border: 'none', color: '#8896a6', width: 28, height: 28, borderRadius: 4, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >✕</button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', minHeight: 0 }}>
        {children}
      </div>

      {/* Resize handles (mouse + touch) */}
      {['n','s','w','e','nw','ne','sw','se'].map(dir => (
        <div key={dir}
          onMouseDown={e => onResizeMouse(e, dir)}
          onTouchStart={e => onResizeTouch(e, dir)}
          style={{ ...getHandleStyle(dir), touchAction: 'none' }}
        />
      ))}
    </div>
  )
}

function getHandleStyle(dir: string): React.CSSProperties {
  const base: React.CSSProperties = { position: 'absolute', zIndex: 10 }
  if (dir.includes('n')) { base.top = -3; base.left = 6; base.right = 6; base.height = 6; base.cursor = 'ns-resize' }
  if (dir.includes('s')) { base.bottom = -3; base.left = 6; base.right = 6; base.height = 6; base.cursor = 'ns-resize' }
  if (dir.includes('w')) { base.left = -3; base.top = 6; base.bottom = 6; base.width = 6; base.cursor = 'ew-resize' }
  if (dir.includes('e')) { base.right = -3; base.top = 6; base.bottom = 6; base.width = 6; base.cursor = 'ew-resize' }
  if (dir === 'nw' || dir === 'se') { base.width = 10; base.height = 10; base.cursor = 'nwse-resize' }
  if (dir === 'ne' || dir === 'sw') { base.width = 10; base.height = 10; base.cursor = 'nesw-resize' }
  if (dir === 'nw') { base.top = -3; base.left = -3 }
  if (dir === 'ne') { base.top = -3; base.right = -3 }
  if (dir === 'sw') { base.bottom = -3; base.left = -3 }
  if (dir === 'se') { base.bottom = -3; base.right = -3 }
  return base
}
