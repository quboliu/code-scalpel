'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
    createProject,
    listProjects,
    pushHistory,
    updateProject,
    deleteProject,
    type DrawProject,
} from '../lib/persistence'
import type { EngineId } from '../lib/engines/types'

/**
 * 项目 state 管理 hook：
 * - 启动时载入项目列表
 * - 当前 active project 跟随用户切换 / 新建
 * - source / engine 变化时 debounce 1s 自动持久化（updateProject + pushHistory）
 */
export function useDrawProject(options: {
    /** 当前 source（来自 useEngine） */
    source: string
    /** 当前 engine */
    engine: EngineId
    /** active project 切换时回调，让外层把 source / engine 切到 project 上 */
    onActiveProjectLoad: (p: DrawProject) => void
}) {
    const [projects, setProjects] = useState<DrawProject[]>([])
    const [activeId, setActiveId] = useState<string | null>(null)
    const [ready, setReady] = useState(false)
    const lastSavedRef = useRef<{ source: string; engine: EngineId } | null>(null)
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const onLoadRef = useRef(options.onActiveProjectLoad)
    onLoadRef.current = options.onActiveProjectLoad

    // 启动加载
    useEffect(() => {
        ;(async () => {
            const list = await listProjects()
            setProjects(list)
            setReady(true)
        })().catch(() => setReady(true))
    }, [])

    // 自动保存：source 或 engine 变化 → debounce 1s → updateProject + pushHistory
    useEffect(() => {
        if (!ready || !activeId) return
        const last = lastSavedRef.current
        if (last && last.source === options.source && last.engine === options.engine) return
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
        saveTimerRef.current = setTimeout(async () => {
            try {
                const updated = await updateProject(activeId, {
                    source: options.source,
                    engine: options.engine,
                })
                if (updated) {
                    lastSavedRef.current = { source: options.source, engine: options.engine }
                    setProjects((prev) =>
                        [updated, ...prev.filter((p) => p.id !== updated.id)].sort(
                            (a, b) => b.updatedAt - a.updatedAt,
                        ),
                    )
                    // 历史记录（小记一笔，author 这里不区分；AIChat 推动时会自己再调）
                    await pushHistory(activeId, options.source, 'user')
                }
            } catch {
                /* swallow */
            }
        }, 1000)
        return () => {
            if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
        }
    }, [options.source, options.engine, activeId, ready])

    const select = useCallback(
        async (id: string) => {
            const p = projects.find((x) => x.id === id)
            if (!p) return
            setActiveId(id)
            lastSavedRef.current = { source: p.source, engine: p.engine }
            onLoadRef.current(p)
        },
        [projects],
    )

    const create = useCallback(
        async (name: string, engine: EngineId, source: string) => {
            const p = await createProject({ name, engine, source })
            setProjects((prev) => [p, ...prev])
            setActiveId(p.id)
            lastSavedRef.current = { source, engine }
            onLoadRef.current(p)
            return p
        },
        [],
    )

    const remove = useCallback(
        async (id: string) => {
            await deleteProject(id)
            setProjects((prev) => prev.filter((p) => p.id !== id))
            if (activeId === id) {
                setActiveId(null)
                lastSavedRef.current = null
            }
        },
        [activeId],
    )

    const rename = useCallback(
        async (id: string, name: string) => {
            const updated = await updateProject(id, { name })
            if (updated) {
                setProjects((prev) =>
                    prev.map((p) => (p.id === id ? updated : p)).sort((a, b) => b.updatedAt - a.updatedAt),
                )
            }
        },
        [],
    )

    const saveNow = useCallback(async () => {
        if (!activeId) return null
        const updated = await updateProject(activeId, {
            source: options.source,
            engine: options.engine,
        })
        if (!updated) return null
        lastSavedRef.current = { source: options.source, engine: options.engine }
        setProjects((prev) =>
            [updated, ...prev.filter((p) => p.id !== updated.id)].sort(
                (a, b) => b.updatedAt - a.updatedAt,
            ),
        )
        await pushHistory(activeId, options.source, 'user')
        return updated
    }, [activeId, options.source, options.engine])

    return {
        projects,
        activeId,
        ready,
        select,
        create,
        remove,
        rename,
        saveNow,
    }
}
