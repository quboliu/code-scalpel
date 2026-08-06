'use client'

import { Code2 } from 'lucide-react'
import type { Locale } from '@/lib/i18n'
import type { CodeSelectionRange } from '@/components/codeset-workspace/CodesetRightRail'
import { ErrorState } from '@/components/hf/ErrorState'

import {
    TabBar,
    BreadcrumbNav,
    AnalysisView,
    CodeMirrorViewer,
    ReferencesPanel,
    humanizeBytes,
} from '@/components/file-browser'

import type { FileBrowserPageState } from './use-file-browser-page'
import { ContentLoadingSkeleton } from './FileBrowserLoadingStates'

interface FileBrowserViewportProps {
    t: (key: string) => string
    locale: Locale
    projectId: string
    tabs: FileBrowserPageState['tabs']
    activeTabId: string | null
    activeTab: FileBrowserPageState['activeTab']
    handleTabActivate: (id: string) => void
    handleTabClose: (id: string) => void
    handleTabDoubleClick: (id: string) => void
    closeOtherTabs: (id: string) => void
    closeTabsToRight: (id: string) => void
    closeAllTabs: () => void
    reorderTabs: (fromId: string, toId: string) => void
    selectedPath: string | null
    viewMode: FileBrowserPageState['viewMode']
    fileGraphLoading: boolean
    fileGraphData: FileBrowserPageState['fileGraphData']
    contentLoading: boolean
    contentError: unknown
    contentRefetch: () => void
    contentData: FileBrowserPageState['contentData']
    targetLine: number | null
    targetColumn: number | null
    /** T7-I #6：待恢复的现场与滚动/锚点上报，透传给 CodeMirrorViewer（sceneKey 用 activeTabId）。 */
    restoreScene?: { key: string; scrollTop: number; anchor: number | null } | null
    onSceneChange?: (scene: { scrollTop: number; anchor: number | null }) => void
    declarationsData: FileBrowserPageState['declarationsData']
    onCursorChange: (line: number, col: number) => void
    onSelectionChange: (selection: CodeSelectionRange | null) => void
    onGoToDefinition: (file: string, line: number, column?: number) => void
    onFindReferences: (entityId: string, entityName: string, entityKind: string) => void
    fileName: string | null
    languageLabel: string | null
    fileSize: number | null
    totalLines: number | null
    cursorLine: number
    cursorColumn: number
    showReferences: boolean
    referencesTarget: FileBrowserPageState['referencesTarget']
    clearReferences: () => void
    /** 空态「打开命令面板」入口：页面传入真实的 setCommandPaletteOpen(true)。 */
    onOpenCommandPalette: () => void
}

export function FileBrowserViewport({
    t,
    locale,
    projectId,
    tabs,
    activeTabId,
    activeTab,
    handleTabActivate,
    handleTabClose,
    handleTabDoubleClick,
    closeOtherTabs,
    closeTabsToRight,
    closeAllTabs,
    reorderTabs,
    selectedPath,
    viewMode,
    fileGraphLoading,
    fileGraphData,
    contentLoading,
    contentError,
    contentRefetch,
    contentData,
    targetLine,
    targetColumn,
    restoreScene,
    onSceneChange,
    declarationsData,
    onCursorChange,
    onSelectionChange,
    onGoToDefinition,
    onFindReferences,
    fileName,
    languageLabel,
    fileSize,
    totalLines,
    cursorLine,
    cursorColumn,
    showReferences,
    referencesTarget,
    clearReferences,
    onOpenCommandPalette,
}: FileBrowserViewportProps) {
    return (
        <div className="flex min-w-0 flex-1 flex-col">
            <TabBar
                tabs={tabs}
                activeTabId={activeTabId}
                locale={locale}
                onActivate={handleTabActivate}
                onClose={handleTabClose}
                onDoubleClick={handleTabDoubleClick}
                onCloseOthers={closeOtherTabs}
                onCloseToRight={closeTabsToRight}
                onCloseAll={closeAllTabs}
                onReorder={reorderTabs}
            />

            <BreadcrumbNav path={selectedPath} locale={locale} />

            <div className="min-h-0 flex-1 flex flex-col overflow-hidden bg-[var(--fb-bg)]">
                <div className="min-h-0 flex-1 overflow-hidden">
                {!selectedPath ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 text-[var(--fb-text-muted)]">
                        <Code2 className="h-12 w-12 opacity-20" aria-hidden="true" />
                        <p className="text-[14px]">{t('files.pickFile')}</p>
                        <div className="flex flex-col items-center gap-1 text-[12px]">
                            <span>Ctrl+P — {locale === 'zh' ? '快速打开' : 'Quick Open'}</span>
                            <span>Ctrl+B — {locale === 'zh' ? '切换侧栏' : 'Toggle Sidebar'}</span>
                            <span>Ctrl+Shift+P — {locale === 'zh' ? '命令面板' : 'Command Palette'}</span>
                        </div>
                        <button
                            type="button"
                            onClick={onOpenCommandPalette}
                            className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3 py-1.5 text-[12px] font-medium text-[var(--fb-text)] transition-colors hover:bg-[var(--fb-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fb-border-focus)] motion-reduce:transition-none"
                        >
                            {locale === 'zh' ? '打开命令面板' : 'Open Command Palette'}
                        </button>
                    </div>
                ) : viewMode === 'analysis' ? (
                    fileGraphLoading ? (
                        <div className="p-6 text-[13px] text-[var(--fb-text-muted)]">{locale === 'zh' ? '正在加载图谱数据...' : 'Loading graph data...'}</div>
                    ) : fileGraphData && fileGraphData.nodes && fileGraphData.nodes.length > 0 ? (
                        <AnalysisView data={fileGraphData} locale={locale} />
                    ) : (
                        <div className="flex h-full items-center justify-center">
                            <div className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-6 text-center text-[13px] text-[var(--fb-text-muted)]">
                                {locale === 'zh' ? '该文件没有找到实体节点。请确保该文件已被分析。' : 'No entity nodes found for this file. Make sure it has been analyzed.'}
                            </div>
                        </div>
                    )
                ) : contentLoading ? (
                    <ContentLoadingSkeleton ariaLabel={t('files.loadingContentAriaLabel')} />
                ) : contentError ? (
                    <div className="flex h-full items-center justify-center p-6">
                        <div className="w-full max-w-md">
                            <ErrorState
                                variant="page"
                                title={t('files.contentLoadError')}
                                description={t('files.contentLoadErrorDescription')}
                                error={contentError}
                                onRetry={contentRefetch}
                                retryLabel={t('files.retry')}
                            />
                        </div>
                    </div>
                ) : contentData ? (
                    contentData.is_binary ? (
                        <div className="flex h-full items-center justify-center">
                            <div className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-6 text-center">
                                <p className="text-[14px] font-medium text-[var(--fb-text)]">{t('files.binaryTitle')}</p>
                                <p className="mt-1 text-[12px] text-[var(--fb-text-muted)]">{t('files.binaryHint')}</p>
                            </div>
                        </div>
                    ) : (
                        <CodeMirrorViewer
                            content={contentData.content}
                            fileName={activeTab?.name || ''}
                            extension={contentData.extension || ''}
                            targetLine={targetLine}
                            targetColumn={targetColumn}
                            truncated={contentData.truncated}
                            locale={locale}
                            projectId={projectId}
                            declarations={declarationsData || undefined}
                            sceneKey={activeTabId}
                            restoreScene={restoreScene}
                            onSceneChange={onSceneChange}
                            onCursorChange={onCursorChange}
                            onSelectionChange={onSelectionChange}
                            onGoToDefinition={onGoToDefinition}
                            onFindReferences={onFindReferences}
                        />
                    )
                ) : (
                    <div className="flex h-full items-center justify-center text-[13px] text-[var(--fb-text-muted)]">{t('files.noContent')}</div>
                )}
                </div>

                <div className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3 text-[11px] text-[var(--fb-text-muted)]">
                    <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[var(--fb-text)]">{fileName || (locale === 'zh' ? '未选择文件' : 'No file selected')}</span>
                        {contentData?.truncated && (
                            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
                                {locale === 'zh' ? '已截断' : 'Truncated'}
                            </span>
                        )}
                    </div>
                    <div className="hidden shrink-0 items-center gap-3 sm:flex">
                        {languageLabel && <span className="uppercase">{languageLabel}</span>}
                        {typeof fileSize === 'number' && <span>{humanizeBytes(fileSize)}</span>}
                        {totalLines !== null && <span>{totalLines} {locale === 'zh' ? '行' : 'lines'}</span>}
                        {selectedPath && <span>Ln {cursorLine}, Col {cursorColumn}</span>}
                        <span>UTF-8</span>
                    </div>
                </div>

            {showReferences && referencesTarget && (
                <ReferencesPanel
                    projectId={projectId}
                    entityId={referencesTarget.entityId}
                    entityName={referencesTarget.entityName}
                    entityKind={referencesTarget.entityKind}
                    locale={locale}
                    onClose={clearReferences}
                    onNavigate={onGoToDefinition}
                />
            )}
            </div>
        </div>
    )
}
