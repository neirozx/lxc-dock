import { useState, useCallback, useEffect } from 'react'

export interface WinState {
  id: string
  appId: string
  title: string
  icon: string
  x: number
  y: number
  w: number
  h: number
  minimized: boolean
  z: number
  restore: { x: number; y: number; w: number; h: number } | null
  props?: Record<string, any>
}

let _zCounter = 10

export function useWindowManager() {
  const [windows, setWindows] = useState<WinState[]>([])
  const [nextZ, setNextZ] = useState(10)

  const open = useCallback((appId: string, title: string, icon: string, opts?: { w?: number; h?: number; props?: Record<string, any> }) => {
    const id = `${appId}-${Date.now()}`
    // Cascade position
    const base = 40 + (windows.length % 10) * 28
    const newWin: WinState = {
      id,
      appId,
      title,
      icon,
      x: base,
      y: base,
      w: opts?.w ?? 800,
      h: opts?.h ?? 500,
      minimized: false,
      z: nextZ,
      restore: null,
      props: opts?.props,
    }
    setZ()
    setWindows(prev => [...prev, newWin])
    return id
  }, [windows.length, nextZ])

  const setZ = useCallback(() => {
    _zCounter += 1
    setNextZ(_zCounter)
  }, [])

  const focus = useCallback((id: string) => {
    setZ()
    setWindows(prev => prev.map(w => w.id === id ? { ...w, z: _zCounter, minimized: false } : w))
  }, [setZ])

  const close = useCallback((id: string) => {
    setWindows(prev => prev.filter(w => w.id !== id))
  }, [])

  const minimize = useCallback((id: string) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, minimized: true } : w))
  }, [])

  const maximize = useCallback((id: string) => {
    setWindows(prev => prev.map(w => {
      if (w.id !== id) return w
      if (w.restore) {
        // Already maximized → restore saved position
        const pos = w.restore
        return { ...w, x: pos.x, y: pos.y, w: pos.w, h: pos.h, restore: null }
      }
      // Not maximized → save position and go fullscreen
      return {
        ...w,
        restore: { x: w.x, y: w.y, w: w.w, h: w.h },
        x: 2, y: 2,
        w: window.innerWidth - 4,
        h: window.innerHeight - 48,
      }
    }))
  }, [])

  const updatePos = useCallback((id: string, x: number, y: number) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, x, y } : w))
  }, [])

  const updateSize = useCallback((id: string, nw: number, nh: number) => {
    setWindows(prev => prev.map(win => win.id === id ? { ...win, w: nw, h: nh } : win))
  }, [])

  const updateProps = useCallback((id: string, props: Record<string, any>) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, props: { ...w.props, ...props } } : w))
  }, [])

  const topWindow = windows.reduce((max, w) => (!w.minimized && (max === null || w.z > max.z) ? w : max), null as WinState | null)

  return { windows, open, close, focus, minimize, maximize, updatePos, updateSize, updateProps, topWindow }
}

export type WinManager = ReturnType<typeof useWindowManager>
