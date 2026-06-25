import { create } from 'zustand'
import type { Tab, SidebarView, CodeTheme, ViewMode } from './types'

interface FileBrowserState {
    // Tabs
    tabs: Tab[]
    activeTabId: string | null
    previewTabId: string | null

    // Panels
    sidebarVisible: boolean
    sidebarView: SidebarView
    codeTheme: CodeTheme
    viewMode: ViewMode
    minimapEnabled: boolean

    // Command palette
    commandPaletteOpen: boolean
    quickOpenOpen: boolean

    // Cursor info (from Monaco)
    cursorLine: number
    cursorColumn: number

    // References panel
    referencesTarget: { entityId: string; entityName: string; entityKind: string } | null
    showReferences: boolean

    // Actions
    openTab: (path: string, name: string, preview?: boolean) => void
    closeTab: (id: string) => void
    closeOtherTabs: (id: string) => void
    closeAllTabs: () => void
    closeTabsToRight: (id: string) => void
    reorderTabs: (fromId: string, toId: string) => void
    setActiveTab: (id: string) => void
    pinTab: (id: string) => void
    setSidebarVisible: (v: boolean) => void
    toggleSidebar: () => void
    setSidebarView: (v: SidebarView) => void
    setCodeTheme: (t: CodeTheme) => void
    toggleCodeTheme: () => void
    setViewMode: (v: ViewMode) => void
    setMinimapEnabled: (v: boolean) => void
    setCommandPaletteOpen: (v: boolean) => void
    setQuickOpenOpen: (v: boolean) => void
    setCursorPosition: (line: number, col: number) => void
    setReferencesTarget: (target: { entityId: string; entityName: string; entityKind: string } | null) => void
    clearReferences: () => void
}

function pathToId(path: string): string {
    return path
}

export const useFileBrowserStore = create<FileBrowserState>((set, get) => ({
    tabs: [],
    activeTabId: null,
    previewTabId: null,
    sidebarVisible: true,
    sidebarView: 'explorer',
    // 默认跟随站点：整站默认浅色，文件浏览器也默认浅色（#fff 与站点背景一致），
    // 避免浅色站点上出现深色孤岛。用户在工具栏切到 dark 后由 localStorage 记住。
    codeTheme: (typeof window !== 'undefined' ? window.localStorage.getItem('files.code-theme') as CodeTheme : null) || 'light',
    viewMode: 'code',
    minimapEnabled: true,
    commandPaletteOpen: false,
    quickOpenOpen: false,
    cursorLine: 1,
    cursorColumn: 1,
    referencesTarget: null,
    showReferences: false,

    openTab: (path, name, preview = false) => {
        const id = pathToId(path)
        const state = get()
        const existing = state.tabs.find(t => t.id === id)

        if (existing) {
            // Already open, just activate
            set({ activeTabId: id })
            return
        }

        if (preview && state.previewTabId) {
            // Replace existing preview tab
            set({
                tabs: state.tabs.map(t =>
                    t.id === state.previewTabId
                        ? { id, path, name, isPreview: true }
                        : t
                ),
                activeTabId: id,
                previewTabId: id,
            })
            return
        }

        const newTab: Tab = { id, path, name, isPreview: preview }
        set({
            tabs: [...state.tabs, newTab],
            activeTabId: id,
            previewTabId: preview ? id : state.previewTabId,
        })
    },

    closeTab: (id) => {
        const state = get()
        const idx = state.tabs.findIndex(t => t.id === id)
        if (idx === -1) return

        const newTabs = state.tabs.filter(t => t.id !== id)
        let newActiveId = state.activeTabId

        if (state.activeTabId === id) {
            if (newTabs.length === 0) {
                newActiveId = null
            } else if (idx >= newTabs.length) {
                newActiveId = newTabs[newTabs.length - 1].id
            } else {
                newActiveId = newTabs[idx].id
            }
        }

        set({
            tabs: newTabs,
            activeTabId: newActiveId,
            previewTabId: state.previewTabId === id ? null : state.previewTabId,
        })
    },

    closeOtherTabs: (id) => {
        const state = get()
        set({
            tabs: state.tabs.filter(t => t.id === id),
            activeTabId: id,
            previewTabId: state.previewTabId === id ? id : null,
        })
    },

    closeAllTabs: () => {
        set({ tabs: [], activeTabId: null, previewTabId: null })
    },

    closeTabsToRight: (id) => {
        const state = get()
        const idx = state.tabs.findIndex(t => t.id === id)
        if (idx === -1) return
        const kept = state.tabs.slice(0, idx + 1)
        const removedIds = new Set(state.tabs.slice(idx + 1).map(t => t.id))
        set({
            tabs: kept,
            activeTabId: removedIds.has(state.activeTabId || '') ? id : state.activeTabId,
            previewTabId: removedIds.has(state.previewTabId || '') ? null : state.previewTabId,
        })
    },

    reorderTabs: (fromId, toId) => {
        const state = get()
        if (fromId === toId) return
        const fromIdx = state.tabs.findIndex(t => t.id === fromId)
        const toIdx = state.tabs.findIndex(t => t.id === toId)
        if (fromIdx === -1 || toIdx === -1) return
        const newTabs = [...state.tabs]
        const [moved] = newTabs.splice(fromIdx, 1)
        newTabs.splice(toIdx, 0, moved)
        set({ tabs: newTabs })
    },

    setActiveTab: (id) => set({ activeTabId: id }),

    pinTab: (id) => {
        const state = get()
        set({
            tabs: state.tabs.map(t => t.id === id ? { ...t, isPreview: false } : t),
            previewTabId: state.previewTabId === id ? null : state.previewTabId,
        })
    },

    setSidebarVisible: (v) => set({ sidebarVisible: v }),
    toggleSidebar: () => set(s => ({ sidebarVisible: !s.sidebarVisible })),
    setSidebarView: (v) => {
        const state = get()
        if (state.sidebarView === v && state.sidebarVisible) {
            set({ sidebarVisible: false })
        } else {
            set({ sidebarView: v, sidebarVisible: true })
        }
    },

    setCodeTheme: (t) => {
        if (typeof window !== 'undefined') window.localStorage.setItem('files.code-theme', t)
        set({ codeTheme: t })
    },
    toggleCodeTheme: () => {
        const next = get().codeTheme === 'dark' ? 'light' : 'dark' as CodeTheme
        if (typeof window !== 'undefined') window.localStorage.setItem('files.code-theme', next)
        set({ codeTheme: next })
    },

    setViewMode: (v) => set({ viewMode: v }),
    setMinimapEnabled: (v) => set({ minimapEnabled: v }),
    setCommandPaletteOpen: (v) => set({ commandPaletteOpen: v }),
    setQuickOpenOpen: (v) => set({ quickOpenOpen: v }),
    setCursorPosition: (line, col) => set({ cursorLine: line, cursorColumn: col }),
    setReferencesTarget: (target) => set({ referencesTarget: target, showReferences: !!target }),
    clearReferences: () => set({ referencesTarget: null, showReferences: false }),
}))
