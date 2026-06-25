'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, type DiagramSetDetail } from '@/lib/api'
import {
    createDiagramSet,
    updateDiagramSet,
    type DiagramSetRow,
} from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
import {
    ENGINE_REGISTRY,
    getEngine,
    type RegisteredEngineId,
} from '@/app/(dashboard)/workbench/draw/lib/engines/registry'

export type DrawSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

type DiagramLike =
    | Pick<DiagramSetRow, 'id' | 'name' | 'engine' | 'source'>
    | Pick<DiagramSetDetail, 'id' | 'name' | 'engine' | 'source'>

type SavedSnapshot = {
    id: string
    name: string
    engine: RegisteredEngineId
    source: string
}

type Options = {
    engineId: RegisteredEngineId
    source: string
    loadProject: (engine: RegisteredEngineId, source: string) => void
}

const DEFAULT_DRAFT_NAME = '未命名图'
const SAVE_DEBOUNCE_MS = 1000

export function useServerDiagramDraft({ engineId, source, loadProject }: Options) {
    const [activeId, setActiveId] = useState<string | null>(null)
    const [name, setName] = useState(DEFAULT_DRAFT_NAME)
    const [saveStatus, setSaveStatus] = useState<DrawSaveStatus>('idle')
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    const activeIdRef = useRef<string | null>(null)
    const latestRef = useRef({ engineId, source, name })
    const lastSavedRef = useRef<SavedSnapshot | null>(null)
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const createPromiseRef = useRef<Promise<DiagramSetRow | null> | null>(null)
    const updatePromiseRef = useRef<Promise<DiagramSetRow | null> | null>(null)
    const queuedSaveRef = useRef(false)
    const saveNowRef = useRef<() => Promise<DiagramSetRow | null>>(async () => null)
    const hashLoadingRef = useRef(false)
    const hashLoadSeqRef = useRef(0)
    const mountedRef = useRef(true)

    useEffect(() => {
        latestRef.current = { engineId, source, name }
    }, [engineId, source, name])

    useEffect(() => {
        mountedRef.current = true
        return () => {
            mountedRef.current = false
            if (saveTimerRef.current) {
                clearTimeout(saveTimerRef.current)
                saveTimerRef.current = null
            }
        }
    }, [])

    const bindSavedDiagram = useCallback(
        (row: DiagramLike, opts: { loadIntoEngine: boolean } = { loadIntoEngine: false }) => {
            if (!isRegisteredEngineId(row.engine)) {
                throw new Error(`unsupported diagram engine: ${row.engine}`)
            }

            const snapshot: SavedSnapshot = {
                id: row.id,
                name: cleanName(row.name),
                engine: row.engine,
                source: row.source,
            }
            activeIdRef.current = row.id
            lastSavedRef.current = snapshot
            setActiveId(row.id)
            setName(snapshot.name)
            setErrorMessage(null)
            setSaveStatus('saved')
            replaceDiagramHash(row.id)

            if (opts.loadIntoEngine) {
                loadProject(row.engine, row.source)
            }
        },
        [loadProject],
    )

    const createDraft = useCallback(async () => {
        if (activeIdRef.current) return null
        if (createPromiseRef.current) return createPromiseRef.current

        const current = latestRef.current
        if (!hasUserContent(current.engineId, current.source)) return null

        setSaveStatus('saving')
        setErrorMessage(null)

        const promise = createDiagramSet({
            name: cleanName(current.name),
            engine: current.engineId,
            source: current.source,
        })
            .then((row) => {
                if (mountedRef.current) {
                    bindSavedDiagram(row)
                }
                return row
            })
            .catch((err) => {
                if (mountedRef.current) {
                    setSaveStatus('error')
                    setErrorMessage(err instanceof Error ? err.message : String(err))
                }
                throw err
            })
            .finally(() => {
                createPromiseRef.current = null
            })

        createPromiseRef.current = promise
        return promise
    }, [bindSavedDiagram])

    const saveNow = useCallback(async () => {
        if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current)
            saveTimerRef.current = null
        }

        const id = activeIdRef.current
        if (!id) {
            return createDraft()
        }
        if (updatePromiseRef.current) {
            queuedSaveRef.current = true
            return updatePromiseRef.current
        }

        const current = latestRef.current
        const nextName = cleanName(current.name)
        const last = lastSavedRef.current
        if (
            last &&
            last.id === id &&
            last.name === nextName &&
            last.engine === current.engineId &&
            last.source === current.source
        ) {
            if (mountedRef.current) setSaveStatus('saved')
            return null
        }

        setSaveStatus('saving')
        setErrorMessage(null)

        const promise = updateDiagramSet(id, {
            name: nextName,
            engine: current.engineId,
            source: current.source,
        })
            .then((row) => {
                if (mountedRef.current && activeIdRef.current === id) {
                    bindSavedDiagram(row)
                }
                return row
            })
            .catch((err) => {
                if (mountedRef.current) {
                    setSaveStatus('error')
                    setErrorMessage(err instanceof Error ? err.message : String(err))
                }
                throw err
            })
            .finally(() => {
                updatePromiseRef.current = null
                if (queuedSaveRef.current && mountedRef.current && activeIdRef.current === id) {
                    queuedSaveRef.current = false
                    void saveNowRef.current().catch(() => undefined)
                }
            })

        updatePromiseRef.current = promise
        return promise
    }, [bindSavedDiagram, createDraft])

    useEffect(() => {
        saveNowRef.current = saveNow
    }, [saveNow])

    useEffect(() => {
        const applyHash = () => {
            const id = readDiagramIdFromHash()
            if (!id) return
            if (activeIdRef.current === id) {
                replaceDiagramHash(id)
                return
            }

            const seq = hashLoadSeqRef.current + 1
            hashLoadSeqRef.current = seq
            hashLoadingRef.current = true
            setSaveStatus('saving')
            setErrorMessage(null)

            api.diagramSets
                .get(id)
                .then((row) => {
                    if (!mountedRef.current || hashLoadSeqRef.current !== seq) return
                    bindSavedDiagram(row, { loadIntoEngine: true })
                })
                .catch((err) => {
                    if (!mountedRef.current || hashLoadSeqRef.current !== seq) return
                    setSaveStatus('error')
                    setErrorMessage(err instanceof Error ? err.message : String(err))
                })
                .finally(() => {
                    if (hashLoadSeqRef.current === seq) {
                        hashLoadingRef.current = false
                    }
                })
        }

        applyHash()
        window.addEventListener('hashchange', applyHash)
        return () => window.removeEventListener('hashchange', applyHash)
    }, [bindSavedDiagram])

    useEffect(() => {
        if (hashLoadingRef.current) return
        if (activeIdRef.current) return
        if (!hasUserContent(engineId, source)) return
        void createDraft().catch(() => undefined)
    }, [createDraft, engineId, source])

    useEffect(() => {
        if (hashLoadingRef.current) return
        if (!activeId) return

        const currentName = cleanName(name)
        const last = lastSavedRef.current
        if (
            last &&
            last.id === activeId &&
            last.name === currentName &&
            last.engine === engineId &&
            last.source === source
        ) {
            return
        }

        if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current)
        }
        setSaveStatus('saving')
        saveTimerRef.current = setTimeout(() => {
            saveTimerRef.current = null
            void saveNow().catch(() => undefined)
        }, SAVE_DEBOUNCE_MS)

        return () => {
            if (saveTimerRef.current) {
                clearTimeout(saveTimerRef.current)
                saveTimerRef.current = null
            }
        }
    }, [activeId, engineId, name, saveNow, source])

    const canSave = useMemo(() => {
        if (saveStatus === 'saving') return false
        return activeId !== null || hasUserContent(engineId, source)
    }, [activeId, engineId, saveStatus, source])

    return {
        activeId,
        name,
        setName,
        saveStatus,
        errorMessage,
        canSave,
        saveNow,
    }
}

function cleanName(value: string): string {
    const trimmed = value.trim()
    if (!trimmed) return DEFAULT_DRAFT_NAME
    return trimmed.slice(0, 255)
}

function hasUserContent(engineId: RegisteredEngineId, source: string): boolean {
    const defaultSource = getEngine(engineId).defaultSource
    return source.trim().length > 0 && source.trim() !== defaultSource.trim()
}

function readDiagramIdFromHash(): string | null {
    if (typeof window === 'undefined') return null
    const raw = window.location.hash.replace(/^#/, '')
    if (!raw) return null
    const params = new URLSearchParams(raw)
    return params.get('diagram') || params.get('load-diagram')
}

function replaceDiagramHash(id: string) {
    if (typeof window === 'undefined') return
    const next = `${window.location.pathname}${window.location.search}#diagram=${encodeURIComponent(id)}`
    window.history.replaceState(null, '', next)
}

function isRegisteredEngineId(value: string): value is RegisteredEngineId {
    return Object.prototype.hasOwnProperty.call(ENGINE_REGISTRY, value)
}
