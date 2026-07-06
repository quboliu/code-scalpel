'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { resolveApiBase } from '@/lib/api'
import { getRuntimeConfig } from '@/lib/runtime-config'

export type HocuspocusProvider = {
    awareness?: any
    destroy: () => void
    on?: (event: string, callback: (payload: any) => void) => void
    off?: (event: string, callback: (payload: any) => void) => void
}

type HocuspocusProviderConstructor = new (options: {
    url: string
    name: string
    token: string
}) => HocuspocusProvider

export interface SpaceCollabHandle {
    provider: HocuspocusProvider | null
    awareness: any | null
    status: 'idle' | 'connecting' | 'connected' | 'error' | 'disabled'
    peers: { userId: string; cursor?: any }[]
    disconnect: () => void
}

type CollabStatus = SpaceCollabHandle['status']

type CollabTokenResponse =
    | string
    | {
        token?: string
    }

// 同源默认:hocuspocusUrl 未配置时,按当前页面 origin 推导 ws(s)://<host>/collab,
// 经边缘反代(Caddy :8000 的 /collab)路由到 hocuspocus。消灭 ws://localhost:1234 的
// per-host 硬编码——远程访问时协同随页面 origin 自动跟随。仅在不经边缘的直连调试场景
// 才需显式设 CS_HOCUSPOCUS_URL。
function defaultHocuspocusUrl(): string {
    if (typeof window !== 'undefined') {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        return `${proto}//${window.location.host}/collab`
    }
    return 'ws://localhost:1234'
}

function createHocuspocusProvider(options: {
    url: string
    name: string
    token: string
}) {
    const providerModule = require('@hocuspocus/provider') as {
        HocuspocusProvider: HocuspocusProviderConstructor
    }
    return new providerModule.HocuspocusProvider(options)
}

function readAuthToken() {
    if (typeof window === 'undefined') return null
    return window.localStorage.getItem('token')
}

async function fetchCollabToken(codesetId: string, itemId: string, signal: AbortSignal) {
    const token = readAuthToken()
    const headers: HeadersInit = {}

    if (token) {
        ;(headers as Record<string, string>).Authorization = `Bearer ${token}`
    }

    const response = await fetch(`${resolveApiBase()}/projects/${codesetId}/space/items/${itemId}/collab-token`, {
        signal,
        headers,
    })

    if (!response.ok) {
        throw new Error(`collab-token request failed: ${response.status}`)
    }

    const data = await response.json() as CollabTokenResponse
    if (typeof data === 'string') return data
    if (data.token) return data.token

    throw new Error('collab-token response missing token')
}

function normalizeStatus(input: unknown): CollabStatus {
    if (input === 'connected') return 'connected'
    if (input === 'connecting') return 'connecting'
    if (input === 'disconnected') return 'idle'
    if (input === 'error') return 'error'
    return 'idle'
}

function extractPeers(awareness: any): { userId: string; cursor?: any }[] {
    const states = awareness?.getStates?.()
    if (!states || typeof states.forEach !== 'function') return []

    const localClientId = awareness.clientID
    const peers: { userId: string; cursor?: any }[] = []

    states.forEach((state: any, clientId: number) => {
        if (clientId === localClientId) return
        const userId = state?.user?.id ?? state?.userId ?? String(clientId)
        peers.push({
            userId: String(userId),
            cursor: state?.cursor,
        })
    })

    return peers
}

export function useSpaceCollab(opts: {
    codesetId: string
    itemId: string | null
    enabled: boolean
}): SpaceCollabHandle {
    const { codesetId, itemId, enabled } = opts
    const providerRef = useRef<HocuspocusProvider | null>(null)
    const [provider, setProvider] = useState<HocuspocusProvider | null>(null)
    const [awareness, setAwareness] = useState<any | null>(null)
    const [status, setStatus] = useState<CollabStatus>('disabled')
    const [peers, setPeers] = useState<{ userId: string; cursor?: any }[]>([])

    const disconnect = useCallback(() => {
        providerRef.current?.destroy()
        providerRef.current = null
        setProvider(null)
        setAwareness(null)
        setPeers([])
        setStatus(enabled && itemId ? 'idle' : 'disabled')
    }, [enabled, itemId])

    useEffect(() => {
        if (!enabled || !itemId) {
            disconnect()
            setStatus('disabled')
            return
        }

        const abortController = new AbortController()
        let active = true
        let currentProvider: HocuspocusProvider | null = null

        setStatus('connecting')
        setProvider(null)
        setAwareness(null)
        setPeers([])

        void fetchCollabToken(codesetId, itemId, abortController.signal)
            .then((token) => {
                if (!active) return

                currentProvider = createHocuspocusProvider({
                    url: getRuntimeConfig().hocuspocusUrl ?? defaultHocuspocusUrl(),
                    name: itemId,
                    token,
                })

                const nextAwareness = currentProvider.awareness ?? null

                const handleStatus = (payload: any) => {
                    setStatus(normalizeStatus(payload?.status ?? payload))
                }
                const handleAwarenessUpdate = () => {
                    setPeers(extractPeers(nextAwareness))
                }

                currentProvider.on?.('status', handleStatus)
                currentProvider.on?.('connect', () => setStatus('connected'))
                currentProvider.on?.('disconnect', () => setStatus('idle'))
                currentProvider.on?.('synced', () => setStatus('connected'))
                nextAwareness?.on?.('update', handleAwarenessUpdate)

                providerRef.current = currentProvider
                setProvider(currentProvider)
                setAwareness(nextAwareness)
                setPeers(extractPeers(nextAwareness))

                currentProvider.on?.('destroy', () => {
                    currentProvider?.off?.('status', handleStatus)
                    nextAwareness?.off?.('update', handleAwarenessUpdate)
                })
            })
            .catch((error) => {
                if (abortController.signal.aborted || !active) return
                console.error('Space collab connection failed', error)
                setStatus('error')
                setProvider(null)
                setAwareness(null)
                setPeers([])
            })

        return () => {
            active = false
            abortController.abort()
            currentProvider?.destroy()
            if (providerRef.current === currentProvider) {
                providerRef.current = null
            }
        }
    }, [codesetId, disconnect, enabled, itemId])

    return {
        provider,
        awareness,
        status,
        peers,
        disconnect,
    }
}
