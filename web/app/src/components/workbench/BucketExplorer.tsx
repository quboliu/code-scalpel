'use client'

/**
 * BucketExplorer —— Workbench IDE 外壳的左侧资源管理器。
 *
 * 对标 VSCode / Antigravity 的 Explorer：把「我的草稿盘（MyBucket）」扁平
 * 列出。数据来自 GET /studio/assets（api.studio.listAssets），同时覆盖未发布
 * 草稿与已发布资产（diagram + doc 统一模型）。
 *
 * 点击节点 → 跳对应编辑器：
 *   - diagram → /workbench/draw#load-diagram=<id>
 *   - doc     → /workbench/doc?doc=<id>
 * 路由约定与 studio/page.tsx 的 openAsset 保持一致。
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AlertCircle, FileText, Network, PanelLeftClose, RefreshCw, Search } from 'lucide-react'
import { api, type StudioAsset } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 100

// 把 StudioAsset 映射成「正在打开」的判定：解析当前 URL 上的 id。
function useActiveAssetId(): { kind: StudioAsset['kind']; id: string } | null {
    const pathname = usePathname()
    const [marker, setMarker] = useState<string>('')

    useEffect(() => {
        // hash（draw）与 search（doc）变化不一定触发 pathname 重渲染，这里补一拍。
        if (typeof window === 'undefined') return
        setMarker(window.location.hash + window.location.search)
        const onChange = () => setMarker(window.location.hash + window.location.search)
        window.addEventListener('hashchange', onChange)
        return () => window.removeEventListener('hashchange', onChange)
    }, [pathname])

    return useMemo(() => {
        if (typeof window === 'undefined') return null
        const hash = window.location.hash
        // draw hash 有两种形态：刚跳转时 #load-diagram=<id>，加载后会被
        // useServerDiagramDraft 规范化为 #diagram=<id>。两者都视为「正在打开该图」。
        const drawMatch = hash.match(/(?:^|[#&])(?:load-)?diagram=([^&]+)/)
        if (drawMatch) return { kind: 'diagram', id: decodeURIComponent(drawMatch[1]) }
        const params = new URLSearchParams(window.location.search)
        const doc = params.get('doc')
        if (doc) return { kind: 'doc', id: doc }
        return null
        // marker 变化即重算
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [marker])
}

const DRAW_PATH = '/workbench/draw'

export function BucketExplorer({ onCollapse }: { onCollapse?: () => void } = {}) {
    const router = useRouter()
    const pathname = usePathname()
    const { t } = useI18n()
    const active = useActiveAssetId()

    const [search, setSearch] = useState('')
    const [debounced, setDebounced] = useState('')
    const [items, setItems] = useState<StudioAsset[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)

    useEffect(() => {
        const timer = window.setTimeout(() => setDebounced(search.trim()), 250)
        return () => window.clearTimeout(timer)
    }, [search])

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setError(null)

        api.studio
            .listAssets({ type: 'all', status: 'all', q: debounced || undefined, page: 1, page_size: PAGE_SIZE })
            .then((res) => {
                if (cancelled) return
                setItems(Array.isArray(res.items) ? res.items : [])
            })
            .catch((err) => {
                if (cancelled) return
                setError(err instanceof Error ? err.message : String(err))
                setItems([])
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [debounced, revision])

    const openAsset = useCallback(
        (asset: StudioAsset) => {
            if (asset.kind === 'diagram') {
                const nextHash = `load-diagram=${encodeURIComponent(asset.id)}`
                // 已在 draw 页时，仅 hash 变化的 router.push 不会触发原生 hashchange，
                // draw 的 useServerDiagramDraft 监听器收不到 → 切不过去。
                // 此处直接写 window.location.hash 触发 hashchange，让 hook 加载新图。
                if (pathname === DRAW_PATH && typeof window !== 'undefined') {
                    // 点击同一张图（hash 已是 #diagram=<id> 或 #load-diagram=<id>）则不重复加载。
                    if (active?.kind === 'diagram' && active.id === asset.id) return
                    window.location.hash = nextHash
                    return
                }
                router.push(`${DRAW_PATH}#${nextHash}`)
                return
            }
            router.push(`/workbench/doc?doc=${encodeURIComponent(asset.id)}`)
        },
        [router, pathname, active],
    )

    const retry = useCallback(() => setRevision((v) => v + 1), [])

    const hasFilter = debounced.length > 0

    return (
        <div className="flex h-full min-h-0 flex-col">
            {/* 标题栏 */}
            <div className="flex h-9 items-center justify-between border-b border-border/60 px-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('workbench.explorer.title')}
                </span>
                <div className="flex items-center gap-0.5">
                    <button
                        type="button"
                        onClick={retry}
                        aria-label={t('workbench.explorer.retry')}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                    >
                        <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
                    </button>
                    {onCollapse ? (
                        <button
                            type="button"
                            onClick={onCollapse}
                            aria-label={t('workbench.explorer.collapse')}
                            title={t('workbench.explorer.collapse')}
                            className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                        >
                            <PanelLeftClose className="h-3.5 w-3.5" />
                        </button>
                    ) : null}
                </div>
            </div>

            {/* 搜索框 */}
            <div className="px-2 py-2">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label={t('workbench.explorer.searchLabel')}
                        placeholder={t('workbench.explorer.searchPlaceholder')}
                        className="h-8 w-full rounded-md border border-input bg-muted/35 pl-8 pr-2 text-xs outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-1 focus:ring-ring/40"
                    />
                </div>
            </div>

            {/* 文件树主体 */}
            <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-3">
                {loading && items.length === 0 ? (
                    <p className="px-3 py-4 text-xs text-muted-foreground">{t('workbench.explorer.loading')}</p>
                ) : error ? (
                    <div className="px-3 py-4 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5 text-destructive">
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>{t('workbench.explorer.errorTitle')}</span>
                        </div>
                        <button
                            type="button"
                            onClick={retry}
                            className="mt-2 rounded border border-border/60 px-2 py-1 text-[11px] hover:bg-muted/70"
                        >
                            {t('workbench.explorer.retry')}
                        </button>
                    </div>
                ) : items.length === 0 ? (
                    <div className="px-3 py-6 text-xs text-muted-foreground">
                        <p className="font-medium text-foreground/80">
                            {t(hasFilter ? 'workbench.explorer.emptyFiltered' : 'workbench.explorer.empty')}
                        </p>
                        {!hasFilter ? <p className="mt-1 leading-5">{t('workbench.explorer.emptyHint')}</p> : null}
                    </div>
                ) : (
                    <ul className="space-y-px">
                        {items.map((asset) => (
                            <ExplorerRow
                                key={`${asset.kind}-${asset.id}`}
                                asset={asset}
                                active={active?.kind === asset.kind && active?.id === asset.id}
                                onOpen={() => openAsset(asset)}
                                t={t}
                            />
                        ))}
                    </ul>
                )}
            </div>
        </div>
    )
}

function ExplorerRow({
    asset,
    active,
    onOpen,
    t,
}: {
    asset: StudioAsset
    active: boolean
    onOpen: () => void
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    const isDiagram = asset.kind === 'diagram'
    const title = asset.title.trim() || t('workbench.explorer.untitled')
    const badge = isDiagram
        ? asset.engine || t('workbench.explorer.kind.diagram')
        : t('workbench.explorer.kind.doc')

    return (
        <li>
            <button
                type="button"
                onClick={onOpen}
                title={title}
                className={cn(
                    'group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors',
                    active
                        ? 'bg-accent text-accent-foreground'
                        : 'text-foreground/85 hover:bg-muted/70 hover:text-foreground',
                )}
            >
                {isDiagram ? (
                    <Network className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                )}
                <span className="min-w-0 flex-1 truncate">{title}</span>
                {asset.has_unpublished_changes ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
                ) : null}
                <span className="shrink-0 truncate rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground max-w-[80px]">
                    {badge}
                </span>
            </button>
        </li>
    )
}
