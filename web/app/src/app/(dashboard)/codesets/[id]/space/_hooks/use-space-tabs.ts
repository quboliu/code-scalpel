'use client'

import { useEffect, useState } from 'react'
import { getBaseName } from '../_lib/path'

type SpaceTab = {
    id: string
    name: string
    path: string
}

interface OpenTabInput {
    path: string
    name?: string
}

function normalizeForPrefix(path: string): string {
    return `${path.replace(/\/+$/, '')}/`
}

export function useSpaceTabs(defaultPath = '') {
    const [tabs, setTabs] = useState<SpaceTab[]>([])
    const [activeTabPath, setActiveTabPath] = useState('')

    const normalizePath = (path: string) => path.trim()

    const makeTab = (path: string): SpaceTab => {
        const normalized = normalizePath(path)
        return {
            id: normalized,
            path: normalized,
            name: getBaseName(normalized) || normalized,
        }
    }

    const openTab = ({ path, name }: OpenTabInput) => {
        const normalized = normalizePath(path)
        if (!normalized) return
        setTabs((prev) => {
            const found = prev.find((t) => t.path === normalized)
            const nextName = name ?? getBaseName(normalized)
            if (found) {
                if (found.name === nextName) return prev
                return prev.map((tab) => (tab.path === normalized ? { ...tab, name: nextName } : tab))
            }
            return [...prev, { ...makeTab(normalized), name: nextName || normalized }]
        })
        setActiveTabPath(normalized)
    }

    const closeTab = (path: string) => {
        setTabs((prev) => {
            const normalized = normalizePath(path)
            const next = prev.filter((t) => t.path !== normalized)
            if (activeTabPath === normalized) {
                setActiveTabPath(next[0]?.path ?? '')
            }
            return next
        })
    }

    const renameTabPath = (fromPath: string, toPath: string, toName?: string) => {
        const from = normalizePath(fromPath)
        const to = normalizePath(toPath)
        if (!from || !to || from === to) return

        setTabs((prev) =>
            prev.map((tab) => {
                if (tab.path !== from) return tab
                return {
                    id: to,
                    path: to,
                    name: toName || tab.name,
                }
            }),
        )

        setActiveTabPath((current) => (current === from ? to : current))
    }

    const renameTabPathPrefix = (fromPath: string, toPath: string) => {
        const from = normalizePath(fromPath)
        const to = normalizePath(toPath)
        if (!from || !to || from === to) return

        const fromPrefix = normalizeForPrefix(from)
        const toPrefix = normalizeForPrefix(to)

        setTabs((prev) =>
            prev.map((tab) => {
                if (tab.path === from) {
                    return {
                        ...tab,
                        id: to,
                        path: to,
                    }
                }
                if (tab.path.startsWith(fromPrefix)) {
                    const suffix = tab.path.slice(fromPrefix.length)
                    return {
                        ...tab,
                        id: `${toPrefix}${suffix}`,
                        path: `${toPrefix}${suffix}`,
                    }
                }
                return tab
            }),
        )

        setActiveTabPath((current) => {
            if (current === from) return to
            if (current.startsWith(fromPrefix)) {
                return `${toPrefix}${current.slice(fromPrefix.length)}`
            }
            return current
        })
    }

    const setTabName = (path: string, name: string) => {
        const normalized = normalizePath(path)
        setTabs((prev) => prev.map((tab) => (tab.path === normalized ? { ...tab, name } : tab)))
    }

    const setActiveTab = (path: string) => {
        setActiveTabPath(normalizePath(path))
    }

    const syncFromPath = (path: string) => {
        const normalized = normalizePath(path)
        if (!normalized) return
        if (!tabs.some((t) => t.path === normalized)) {
            openTab({ path: normalized })
            return
        }
        if (activeTabPath !== normalized) {
            setActiveTabPath(normalized)
        }
    }

    const hasTabs = tabs.length > 0

    useEffect(() => {
        if (!hasTabs && defaultPath) {
            openTab({ path: defaultPath })
        }
    }, [defaultPath, hasTabs])

    return {
        tabs,
        activeTabPath,
        openTab,
        closeTab,
        setActiveTab,
        setTabName,
        renameTabPath,
        renameTabPathPrefix,
        syncFromPath,
    }
}
