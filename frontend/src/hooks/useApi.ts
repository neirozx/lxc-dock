const BASE = ''

export async function api<T = any>(method: string, path: string, body?: any, timeoutMs?: number): Promise<T | null> {
  try {
    const opts: RequestInit = { method, headers: {} }
    if (body) {
      (opts.headers as Record<string, string>)['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
    // Use AbortController for custom timeout
    let signal: AbortSignal | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    if (timeoutMs) {
      const ctrl = new AbortController()
      timer = setTimeout(() => ctrl.abort(), timeoutMs)
      opts.signal = ctrl.signal
    }
    const r = await fetch(BASE + path, opts)
    if (timer) clearTimeout(timer)
    if (!r.ok) {
      const e = await r.json().catch(() => ({}))
      throw new Error(e.detail || r.statusText)
    }
    return await r.json()
  } catch (err: any) {
    console.error('API error:', err)
    return null
  }
}

export function fmtBytes(v: number | undefined | null): string {
  if (!v || v === 0) return '0B'
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let n = v
  for (let i = 0; i < u.length; i++) {
    if (n < 1024) return n.toFixed(1) + u[i]
    n /= 1024
  }
  return n.toFixed(1) + 'PB'
}

export function fmtAgo(sec: number | undefined | null): string {
  if (!sec || sec <= 0) return '-'
  if (sec < 60) return Math.round(sec) + 's'
  if (sec < 3600) return Math.round(sec / 60) + 'm'
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`
  return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h`
}

export interface Container {
  name: string
  status: string
  ips: string[]
  architecture: string
  pid: number
  processes: number
  memory: { usage: number; total: number; usage_percent: number }
  cpu: { usage?: number; limit?: string }
  network: { interfaces: any[]; total_rx: number; total_tx: number }
  disk: string
  snapshots: number
  uptime_seconds?: number
  created_at?: string
  ephemeral?: boolean
  config?: Record<string, string>
  load_average?: string[]
}

export interface Snapshot {
  name: string
  created_at: string
  stateful: boolean
  size: number
}

export interface ImageInfo {
  fingerprint: string
  aliases: string[]
  architecture: string
  type: string
  size: number
  created_at: string
  public: boolean
  properties: Record<string, string>
}

export interface HostInfo {
  hostname: string
  cpus: number
  load_average: string[]
  memory: { total: number; used: number; available: number }
  disk: { size: string; used: string; available: string; usage_percent: string }
  containers: { total: number; running: number; stopped: number }
}
