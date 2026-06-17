import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import type { WinManager } from '../store/WindowManager'
import { api } from '../hooks/useApi'

interface Props { wm: WinManager; winId: string; appProps?: Record<string, any> }
interface ContainerItem { name: string; status: string; ipv4: string; os: string }

export default function TerminalApp({ wm, winId, appProps }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const inst = useRef<{ t: Terminal; f: FitAddon; ws: WebSocket } | null>(null)
  const [containers, setContainers] = useState<ContainerItem[]>([])
  const [container, setContainer] = useState<string>((appProps?.container as string) || '')
  const [status, setStatus] = useState<'pick' | 'connecting' | 'active'>(
    appProps?.container ? 'connecting' : 'pick'
  )
  const [isLocalhost, setIsLocalhost] = useState(false)
  const [reconn, setReconn] = useState(0)

  // Load container list for picker
  useEffect(() => {
    if (status !== 'pick') return
    api<{ containers: ContainerItem[] }>('GET', '/api/containers').then(d =>
      setContainers((d?.containers || []).filter(c => c.status === 'Running'))
    )
  }, [status])

  // Connect when container is set
  useEffect(() => {
    if ((!container && !isLocalhost) || !el.current) return
    if (status === 'active') return

    setStatus('connecting')

    const t = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontSize: 13,
      fontFamily: "'JetBrains Mono','Fira Code',monospace",
      rows: 24,
      cols: 80,
      scrollback: 5000,
      convertEol: true,
      allowTransparency: true,
      theme: {
        background: '#060a10', foreground: '#c9d1d9', cursor: '#c9d1d9',
        selectionBackground: '#1c2333', black: '#060a10', red: '#ef4444', green: '#22c55e',
        yellow: '#eab308', blue: '#3b82f6', magenta: '#a78bfa', cyan: '#22d3ee',
        white: '#c9d1d9', brightBlack: '#4a5568',
      },
    })
    const f = new FitAddon()
    t.loadAddon(f)
    t.open(el.current)

    const label = isLocalhost ? 'localhost (host)' : container

    const ts = new Date().toLocaleTimeString()
    t.write(`\r\n\x1b[1;34m┌─────────────────────────────────────┐\x1b[0m\r\n`)
    t.write(`\x1b[1;34m│\x1b[0m  \x1b[1;32m●\x1b[0m Connected to \x1b[1;33m${label}\x1b[0m`)
    t.write(`\r\n\x1b[1;34m│\x1b[0m  \x1b[90m${ts}\x1b[0m`)
    t.write(`\r\n\x1b[1;34m└─────────────────────────────────────┘\x1b[0m\r\n\r\n`)

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsPath = isLocalhost ? '/api/ws/host' : '/api/ws/terminal/' + encodeURIComponent(container)
    const ws = new WebSocket(proto + '//' + location.host + wsPath)
    ws.binaryType = 'arraybuffer'

    ws.onopen = () => {
      t.focus()
      setStatus('active')
      setTimeout(() => {
        try {
          f.fit()
          const d = f.proposeDimensions()
          if (d && d.rows > 0 && d.cols > 0 && ws.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify({ type: 'resize', rows: d.rows, cols: d.cols }))
        } catch (e) {}
      }, 100)
    }

    ws.onmessage = ev => {
      if (ev.data instanceof ArrayBuffer) t.write(new Uint8Array(ev.data))
      else if (typeof ev.data === 'string') t.write(ev.data)
    }

    ws.onclose = () => {
      const label = isLocalhost ? 'localhost (host)' : container
      t.write(`\r\n\x1b[1;31m━━━ [disconnected from ${label}] ━━━\x1b[0m\r\n`)
      inst.current = null
    }

    ws.onerror = () => t.write(`\r\n\x1b[1;31m━━━ [connection error] ━━━\x1b[0m\r\n`)

    t.onData(data => {
      if (ws.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: 'input', data }))
    })

    inst.current = { t, f, ws }
    wm.updateProps(winId, { container })

    // Fit
    setTimeout(() => { try { f.fit() } catch (e) {} }, 50)

    // ResizeObserver — fit immediately, throttle only the WebSocket send
    let resizeTimer: ReturnType<typeof setTimeout> | null = null
    const ro = new ResizeObserver(() => {
      try {
        f.fit()
      } catch (e) {}
      // Throttle WS send — backend PTY resize after drag settles
      if (resizeTimer) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        try {
          const d = f.proposeDimensions()
          if (d && d.rows > 0 && d.cols > 0 && ws.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify({ type: 'resize', rows: d.rows, cols: d.cols }))
        } catch (e) {}
      }, 80)
    })
    if (el.current) ro.observe(el.current)

    return () => {
      ro.disconnect()
      if (resizeTimer) clearTimeout(resizeTimer)
      ws.close()
      t.dispose()
      inst.current = null
    }
  }, [container, isLocalhost, reconn]) // reconnect when container or reconn changes

  const select = (name: string) => {
    setIsLocalhost(false)
    setContainer(name)
    setStatus('connecting')
  }
  const connectLocalhost = () => {
    setIsLocalhost(true)
    setContainer('localhost')
    setStatus('connecting')
  }
  const disconnect = () => {
    inst.current?.ws.close()
    inst.current?.t.dispose()
    inst.current = null
    setStatus('pick')
    setContainer('')
    setIsLocalhost(false)
  }
  const reconnect = () => {
    if (container || isLocalhost) {
      inst.current?.ws.close()
      inst.current?.t.dispose()
      inst.current = null
      setReconn(k => k + 1)
    }
  }

  // ── Render: PICKER ──
  if (status === 'pick') {
    return (
      <div style={s.wrap}>
        <div style={s.bar}>
          <span></span>
          <span style={{ flex: 1, fontSize: 12, color: '#9ca3af' }}>Terminal</span>
        </div>
        <div style={s.body}>
          <div style={{ color: '#9ca3af', fontSize: 12, marginBottom: 12 }}>
            Select a container, or connect to the host:
          </div>
          {/* Localhost button */}
          <button onClick={connectLocalhost} style={{ ...s.item, borderColor: '#3b82f6', marginBottom: 12 }}>
            <span style={{ color: '#60a5fa', fontSize: 14 }}>🐚</span>
            <span style={{ fontWeight: 600 }}>Localhost (Host Machine)</span>
            <span style={{ color: '#6b7280', fontSize: 11, flex: 1 }}>bash on LXC host</span>
            <span style={{ color: '#3b82f6', fontSize: 10, background: '#1e3a5f', padding: '2px 8px', borderRadius: 4 }}>host</span>
          </button>
          <div style={{ borderBottom: '1px solid #1f2937', marginBottom: 12 }} />
          <div style={{ color: '#9ca3af', fontSize: 11, marginBottom: 8 }}>Running containers:</div>
          {containers.length === 0 ? (
            <div style={{ color: '#6b7280', textAlign: 'center', padding: 20 }}>Loading containers...</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {containers.map(c => (
                <button key={c.name} onClick={() => select(c.name)} style={s.item}>
                  <span style={{ color: '#22c55e', fontSize: 10 }}>●</span>
                  <span style={{ fontWeight: 600 }}>{c.name}</span>
                  <span style={{ color: '#6b7280', fontSize: 11, flex: 1 }}>{c.os || ''}</span>
                  <span style={{ color: '#4b5563', fontSize: 11, fontFamily: 'monospace' }}>{c.ipv4 || ''}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── Render: CONNECTING / ACTIVE ──
  return (
    <div style={s.wrap}>
      <div style={s.bar}>
        <span></span>
        <span style={{ flex: 1, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          {status === 'active' && <span style={{ color: '#22c55e', fontSize: 10 }}>●</span>}
          {status === 'connecting' && <span style={{ color: '#facc15', fontSize: 10 }}>◌</span>}
          {isLocalhost ? '🐚 localhost (host)' : container}
          {status === 'connecting' && <span style={{ color: '#6b7280', fontSize: 11 }}>connecting...</span>}
        </span>
        <button onClick={reconnect} style={s.btn} title="Reconnect">↻</button>
        <button onClick={disconnect} style={s.btn} title="Close Terminal">✕</button>
      </div>
      <div ref={el} style={{ flex: 1, minHeight: 0, background: '#060a10' }} />
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  wrap: { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0a0e17' },
  bar: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', background: '#111827', borderBottom: '1px solid #1f2937', minHeight: 36 },
  btn: { background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 14, lineHeight: 1 },
  body: { flex: 1, minHeight: 0, padding: 16, overflow: 'auto' },
  item: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: '#111827', border: '1px solid #1f2937', borderRadius: 8, cursor: 'pointer', color: '#c9d1d9', textAlign: 'left', width: '100%', fontSize: 13 },
}
