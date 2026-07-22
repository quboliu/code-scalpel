import { create } from 'zustand'
import type { ViewMode } from '@/components/file-browser/types'

interface FilesTopbarControlsSnapshot {
    visible: boolean
    selectedPath: string | null
    sidebarVisible: boolean
    viewMode: ViewMode
    notesOpen: boolean
    // T7-H：移动（<md）文件侧栏抽屉的开关桥接。与桌面 sidebarVisible 完全分离——
    // 默认关闭，Ctrl/Cmd+B 的桌面语义不受影响；reset() 时一并复位。
    mobileSidebarOpen: boolean
    toggleSidebar: (() => void) | null
    setMode: ((mode: ViewMode) => void) | null
    toggleNotes: (() => void) | null
}

interface FilesTopbarControlsState extends FilesTopbarControlsSnapshot {
    setControls: (controls: Partial<FilesTopbarControlsSnapshot>) => void
    setMobileSidebarOpen: (open: boolean) => void
    reset: () => void
}

const initialSnapshot: FilesTopbarControlsSnapshot = {
    visible: false,
    selectedPath: null,
    sidebarVisible: true,
    viewMode: 'code',
    notesOpen: false,
    mobileSidebarOpen: false,
    toggleSidebar: null,
    setMode: null,
    toggleNotes: null,
}

export const useFilesTopbarControlsStore = create<FilesTopbarControlsState>((set) => ({
    ...initialSnapshot,
    setControls: (controls) => set(controls),
    setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
    reset: () => set(initialSnapshot),
}))
