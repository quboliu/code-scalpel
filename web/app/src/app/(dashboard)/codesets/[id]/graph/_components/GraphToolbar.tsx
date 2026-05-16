'use client'

import { useState } from 'react'
import { RotateCcw, Search, Flame, HelpCircle, BarChart3, Sparkles, TableIcon, Download, LayoutGrid, Undo2, Redo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type KGNode, getNodeTypeStyle } from '../_lib/types'
import type { LayoutType } from '@/components/kg-graph'

const LAYOUT_OPTIONS: { value: LayoutType; label: string; labelZh: string }[] = [
    { value: 'dagre-TB', label: 'Hierarchy (↓)', labelZh: '层次 (↓)' },
    { value: 'dagre-LR', label: 'Hierarchy (→)', labelZh: '层次 (→)' },
    { value: 'force', label: 'Force', labelZh: '力导向' },
    { value: 'circular', label: 'Circular', labelZh: '环形' },
    { value: 'radial', label: 'Radial', labelZh: '辐射' },
    { value: 'grid', label: 'Grid', labelZh: '网格' },
]

type GraphToolbarProps = {
    searchQuery: string
    onSearchQueryChange: (query: string) => void
    onSearch: () => void
    searchResults: KGNode[]
    onSelectSearchResult: (node: KGNode) => void
    packageOptions: string[]
    selectedPackage: string
    onPackageChange: (pkg: string) => void
    onReset: () => void
    hasProfiles: boolean
    heatMode: boolean
    onToggleHeat: () => void
    insightsPanelOpen: boolean
    /** V2 React Flow 引擎下不传——Insights 浮层依赖 G6 数据流，V2 暂未移植 */
    onToggleInsights?: () => void
    onExplain?: () => void
    explainLoading?: boolean
    catalogOpen?: boolean
    onToggleCatalog?: () => void
    /** Layout controls */
    currentLayout?: LayoutType
    onLayoutChange?: (layout: LayoutType) => void
    /** Export */
    onExport?: (format: 'png' | 'svg') => void
    /** Minimap */
    minimapEnabled?: boolean
    onToggleMinimap?: () => void
    /** Undo/Redo */
    onUndo?: () => void
    onRedo?: () => void
    canUndo?: boolean
    canRedo?: boolean
    /**
     * V2 React Flow 引擎下隐藏 package filter + layout 下拉。
     * 这两个 G6 时代的控件在 V2 下 silent failure（V2GraphView 用 stateRef.current.allNodes
     * 不读 gs.packageFilter；graphRendererRef 是 G6 ref，setLayout 调用 no-op）。
     * V2 的过滤入口是 ProjectOverview 里的 PACKAGES tag；layout 由 ELK 全自动。
     */
    hideFilters?: boolean
    t: (key: string) => string
    locale: string
}

export function GraphToolbar({
    searchQuery,
    onSearchQueryChange,
    onSearch,
    searchResults,
    onSelectSearchResult,
    packageOptions,
    selectedPackage,
    onPackageChange,
    onReset,
    hasProfiles,
    heatMode,
    onToggleHeat,
    insightsPanelOpen,
    onToggleInsights,
    onExplain,
    explainLoading,
    catalogOpen,
    onToggleCatalog,
    currentLayout = 'dagre-TB',
    onLayoutChange,
    onExport,
    minimapEnabled,
    onToggleMinimap,
    onUndo,
    onRedo,
    canUndo,
    canRedo,
    hideFilters = false,
    t,
    locale,
}: GraphToolbarProps) {
    const [showHelp, setShowHelp] = useState(false)

    return (
        <div className="flex items-center gap-2 border-b bg-muted/30 px-4 py-2">
            <div className="relative flex-1 max-w-xs">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="text"
                    placeholder={t('graph.searchPlaceholder')}
                    className="h-8 w-full rounded-md border bg-background pl-8 pr-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    value={searchQuery}
                    onChange={(e) => onSearchQueryChange(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') onSearch() }}
                />
                {searchResults.length > 0 && (
                    <div className="absolute left-0 top-full z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border bg-card shadow-lg">
                        {searchResults.map((node) => (
                            <button
                                key={node.id}
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
                                onClick={() => onSelectSearchResult(node)}
                            >
                                <span
                                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                                    style={{ backgroundColor: getNodeTypeStyle(node.type).color }}
                                />
                                <span className="truncate flex-1">{node.label}</span>
                                <span className="shrink-0 text-[10px] text-muted-foreground">{node.type}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {!hideFilters && (
                <select
                    className="h-8 rounded-md border bg-background px-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    value={selectedPackage}
                    onChange={(e) => onPackageChange(e.target.value)}
                >
                    <option value="">{t('graph.allPackages')}</option>
                    {packageOptions.map((pkg) => (
                        <option key={pkg} value={pkg}>
                            {pkg}
                        </option>
                    ))}
                </select>
            )}

            {/* Layout selector (G6 only —— V2 用 ELK 全自动) */}
            {!hideFilters && onLayoutChange && (
                <select
                    className="h-8 rounded-md border bg-background px-2 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    value={currentLayout}
                    onChange={e => onLayoutChange(e.target.value as LayoutType)}
                    title={locale === 'zh' ? '布局方式' : 'Layout'}
                >
                    {LAYOUT_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>
                            {locale === 'zh' ? opt.labelZh : opt.label}
                        </option>
                    ))}
                </select>
            )}

            <Button variant="outline" size="sm" onClick={onReset}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                {t('graph.resetView')}
            </Button>

            {/* Undo / Redo */}
            {onUndo && (
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onUndo} disabled={!canUndo}
                    title={locale === 'zh' ? '撤销' : 'Undo'}>
                    <Undo2 className="h-4 w-4" />
                </Button>
            )}
            {onRedo && (
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onRedo} disabled={!canRedo}
                    title={locale === 'zh' ? '重做' : 'Redo'}>
                    <Redo2 className="h-4 w-4" />
                </Button>
            )}

            {hasProfiles && (
                <Button
                    variant={heatMode ? 'destructive' : 'outline'}
                    size="sm"
                    onClick={onToggleHeat}
                    className={heatMode ? 'bg-orange-500 hover:bg-orange-600 text-white' : ''}
                >
                    <Flame className="mr-1.5 h-3.5 w-3.5" />
                    {locale === 'zh' ? '热力' : 'Heat'}
                </Button>
            )}

            {onExplain && (
                <Button
                    variant="outline"
                    size="sm"
                    onClick={onExplain}
                    disabled={explainLoading}
                >
                    <Sparkles className={`mr-1.5 h-3.5 w-3.5 text-amber-500 ${explainLoading ? 'animate-pulse' : ''}`} />
                    {locale === 'zh' ? '解说' : 'Explain'}
                </Button>
            )}

            {onToggleInsights && (
                <Button
                    variant={insightsPanelOpen ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={onToggleInsights}
                >
                    <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
                    Insights
                </Button>
            )}

            {onToggleCatalog && (
                <Button
                    variant={catalogOpen ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={onToggleCatalog}
                >
                    <TableIcon className="mr-1.5 h-3.5 w-3.5" />
                    {locale === 'zh' ? '目录' : 'Catalog'}
                </Button>
            )}

            {/* Minimap toggle */}
            {onToggleMinimap && (
                <Button
                    variant={minimapEnabled ? 'secondary' : 'ghost'}
                    size="icon"
                    className="h-8 w-8"
                    onClick={onToggleMinimap}
                    title={locale === 'zh' ? '小地图' : 'Minimap'}
                >
                    <LayoutGrid className="h-4 w-4" />
                </Button>
            )}

            {/* Export */}
            {onExport && (
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onExport('png')}
                    title={locale === 'zh' ? '导出 PNG' : 'Export PNG'}
                >
                    <Download className="h-4 w-4" />
                </Button>
            )}

            {/* Help button with popover */}
            <div className="relative">
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setShowHelp(!showHelp)}
                    onBlur={() => setTimeout(() => setShowHelp(false), 200)}
                >
                    <HelpCircle className="h-4 w-4" />
                </Button>
                {showHelp && (
                    <div className="absolute right-0 top-full z-30 mt-1 w-56 rounded-lg border bg-card p-3 shadow-lg">
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {t('graph.controls')}
                        </p>
                        <ul className="space-y-1.5">
                            <li className="text-xs text-muted-foreground">{t('graph.instructions.singleClick')}</li>
                            <li className="text-xs text-muted-foreground">{t('graph.instructions.rightClick')}</li>
                            <li className="text-xs text-muted-foreground">{t('graph.instructions.doubleClick')}</li>
                            <li className="text-xs text-muted-foreground">{t('graph.instructions.zoom')}</li>
                            <li className="text-xs text-muted-foreground">{t('graph.instructions.drag')}</li>
                        </ul>
                    </div>
                )}
            </div>
        </div>
    )
}
