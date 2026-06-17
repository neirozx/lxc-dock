import { FC } from 'react'
import ContainerManager from '../apps/ContainerManager'
import TerminalApp from '../apps/TerminalApp'
import SystemMonitor from '../apps/SystemMonitor'
import SnapshotsManager from '../apps/SnapshotsManager'
import LogViewer from '../apps/LogViewer'
import ImageManager from '../apps/ImageManager'
import FileManager from '../apps/FileManager'
import CreateWizard from '../apps/CreateWizard'
import type { WinManager } from '../store/WindowManager'

export interface AppDef {
  id: string
  title: string
  icon: string
  w: number
  h: number
  component: FC<{ wm: WinManager; winId: string; appProps?: Record<string, any> }>
}

const registry: AppDef[] = [
  {
    id: 'containers',
    title: 'Container Manager',
    icon: '📦',
    w: 960,
    h: 600,
    component: ContainerManager,
  },
  {
    id: 'terminal',
    title: 'Terminal',
    icon: '',
    w: 800,
    h: 420,
    component: TerminalApp,
  },
  {
    id: 'monitor',
    title: 'System Monitor',
    icon: '📊',
    w: 600,
    h: 400,
    component: SystemMonitor,
  },
  {
    id: 'snapshots',
    title: 'Snapshots Manager',
    icon: '📸',
    w: 720,
    h: 520,
    component: SnapshotsManager,
  },
  {
    id: 'logs',
    title: 'Log Viewer',
    icon: '📋',
    w: 800,
    h: 480,
    component: LogViewer,
  },
  {
    id: 'images',
    title: 'Image Manager',
    icon: '🗂️',
    w: 700,
    h: 440,
    component: ImageManager,
  },
  {
    id: 'files',
    title: 'File Manager',
    icon: '📂',
    w: 840,
    h: 520,
    component: FileManager,
  },
  {
    id: 'create-wizard',
    title: 'Create Container',
    icon: '🆕',
    w: 680,
    h: 540,
    component: CreateWizard,
  },
]

export function getApps(): AppDef[] {
  return registry
}

export function getApp(id: string): AppDef | undefined {
  return registry.find(a => a.id === id)
}
