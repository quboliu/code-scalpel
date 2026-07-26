'use client'

import { Files, List, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Locale } from '@/lib/i18n'
import { ErrorState } from '@/components/hf/ErrorState'

import {
    FileTree,
    SymbolOutline,
    SearchPanel,
} from '@/components/file-browser'

import type { FileBrowserPageState } from './use-file-browser-page'
import { TreeLoadingSkeleton } from './FileBrowserLoadingStates'

interface FileBrowserSidebarProps {
    t: (key: string) => string
    locale: Locale
    projectId: string
    sidebarView: FileBrowserPageState['sidebarView']
    setSidebarView: FileBrowserPageState['setSidebarView']
    treeData: FileBrowserPageState['treeData']
    treeLoading: boolean
    treeError: unknown
    treeRefetch: () => void
    expanded: Set<string>
    selectedPath: string | null
    filter: string
    setFilter: (value: string) => void
    graphFilterOn: boolean
    setGraphFilterOn: (value: boolean) => void
    graphFilePaths: Set<string>
    toggleExpand: (path: string) => void
    handleFileSelect: (path: string, name: string) => void
    handleFileDoubleClick: (path: string) => void
    handleGoToLine: (line: number) => void
    handleFindReferences: (entityId: string, entityName: string, entityKind: string) => void
    handleSearchNavigate: (file: string, line: number, name: string) => void
}

export function FileBrowserSidebar({
    t,
    locale,
    projectId,
    sidebarView,
    setSidebarView,
    treeData,
    treeLoading,
    treeError,
    treeRefetch,
    expanded,
    selectedPath,
    filter,
    setFilter,
    graphFilterOn,
    setGraphFilterOn,
    graphFilePaths,
    toggleExpand,
    handleFileSelect,
    handleFileDoubleClick,
    handleGoToLine,
    handleFindReferences,
    handleSearchNavigate,
}: FileBrowserSidebarProps) {
    const sidebarTabs = [
        { view: 'explorer' as const, icon: Files, label: locale === 'zh' ? '文件' : 'Files' },
        { view: 'search' as const, icon: Search, label: locale === 'zh' ? '搜索' : 'Search' },
        { view: 'outline' as const, icon: List, label: locale === 'zh' ? '大纲' : 'Outline' },
    ]

    return (
        // 宽度由宿主决定：桌面是 react-resizable-panels 的 Panel（200–420px 可调），
        // 移动是 ResponsivePaneDrawer 的 left drawer；此处不再自带固定宽度与右边框。
        <div className="h-full w-full overflow-hidden">
            <div className="border-b border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3 py-2">
                <div className="flex items-center gap-1 rounded-lg bg-[var(--fb-bg-tertiary)] p-0.5">
                    {sidebarTabs.map(({ view, icon: Icon, label }) => (
                        <button
                            key={view}
                            type="button"
                            onClick={() => {
                                if (sidebarView !== view) setSidebarView(view)
                            }}
                            className={cn(
                                'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium transition-colors',
                                sidebarView === view
                                    ? 'bg-white text-gray-950 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-900',
                            )}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            {sidebarView === 'explorer' ? (
                treeLoading ? (
                    <TreeLoadingSkeleton ariaLabel={t('files.loadingTreeAriaLabel')} />
                ) : treeError ? (
                    <div className="p-2">
                        <ErrorState
                            variant="inline"
                            title={t('files.treeLoadError')}
                            description={t('files.treeLoadErrorDescription')}
                            error={treeError}
                            onRetry={treeRefetch}
                            retryLabel={t('files.retry')}
                        />
                    </div>
                ) : (
                    <FileTree
                        root={treeData?.root || null}
                        expanded={expanded}
                        selectedPath={selectedPath}
                        filter={filter}
                        graphFilterOn={graphFilterOn}
                        graphFilePaths={graphFilePaths}
                        totalFiles={treeData?.total_files || 0}
                        totalDirs={treeData?.total_dirs || 0}
                        locale={locale}
                        onFilterChange={setFilter}
                        onGraphFilterChange={setGraphFilterOn}
                        onToggleExpand={toggleExpand}
                        onSelectFile={handleFileSelect}
                        onDoubleClickFile={handleFileDoubleClick}
                    />
                )
            ) : sidebarView === 'outline' ? (
                <SymbolOutline
                    projectId={projectId}
                    filePath={selectedPath}
                    locale={locale}
                    onGoToLine={handleGoToLine}
                    onFindReferences={handleFindReferences}
                />
            ) : (
                <SearchPanel
                    projectId={projectId}
                    locale={locale}
                    onNavigate={handleSearchNavigate}
                />
            )}
        </div>
    )
}
