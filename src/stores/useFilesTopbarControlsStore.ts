import { create } from 'zustand'
import type { ViewMode } from '@/components/file-browser/types'

interface FilesTopbarControlsSnapshot {
    visible: boolean
    selectedPath: string | null
    sidebarVisible: boolean
    viewMode: ViewMode
    notesOpen: boolean
    toggleSidebar: (() => void) | null
    setMode: ((mode: ViewMode) => void) | null
    toggleNotes: (() => void) | null
}

interface FilesTopbarControlsState extends FilesTopbarControlsSnapshot {
    setControls: (controls: Partial<FilesTopbarControlsSnapshot>) => void
    reset: () => void
}

const initialSnapshot: FilesTopbarControlsSnapshot = {
    visible: false,
    selectedPath: null,
    sidebarVisible: true,
    viewMode: 'code',
    notesOpen: false,
    toggleSidebar: null,
    setMode: null,
    toggleNotes: null,
}

export const useFilesTopbarControlsStore = create<FilesTopbarControlsState>((set) => ({
    ...initialSnapshot,
    setControls: (controls) => set(controls),
    reset: () => set(initialSnapshot),
}))
