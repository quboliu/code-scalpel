'use client'

import type { CSSProperties } from 'react'
import { Minimize2 } from 'lucide-react'
import { CodesetRightRail } from '@/components/codeset-workspace/CodesetRightRail'

import {
    CommandPalette,
    FILE_BROWSER_THEME_VARS,
} from '@/components/file-browser'

import { useFileBrowserPage } from './_components/use-file-browser-page'
import { FileBrowserSidebar } from './_components/FileBrowserSidebar'
import { FileBrowserViewport } from './_components/FileBrowserViewport'

export default function FileBrowserPage() {
    const fb = useFileBrowserPage()
    const {
        t, locale, immersive, toggleImmersive, projectId,
        tabs, activeTabId, sidebarVisible, sidebarView, viewMode,
        commandPaletteOpen, quickOpenOpen, cursorLine, cursorColumn,
        referencesTarget, showReferences,
        closeOtherTabs, closeTabsToRight, closeAllTabs, reorderTabs,
        setSidebarView, setCommandPaletteOpen, setQuickOpenOpen,
        clearReferences,
        expanded, filter, setFilter, graphFilterOn, setGraphFilterOn,
        rightRail, setRightRail, codeSelection, setCodeSelection,
        selectedPath, targetLine, targetColumn,
        treeData, treeLoading, treeError, treeRefetch,
        contentData, contentLoading, contentError, contentRefetch,
        declarationsData,
        fileGraphData, fileGraphLoading,
        graphFilePaths,
        toggleExpand,
        handleFileSelect, handleFileDoubleClick,
        handleTabActivate, handleTabClose, handleTabDoubleClick,
        handleCursorChange,
        handleGoToLine, handleGoToDefinition, handleSearchNavigate,
        handleFindReferences, handleQuickOpenSelect,
        commands,
        activeTab, fileName, totalLines, languageLabel, fileSize,
    } = fb

    return (
        <div
            className="relative flex flex-1 flex-col overflow-hidden bg-[var(--fb-bg)]"
            style={FILE_BROWSER_THEME_VARS as CSSProperties}
        >
            {immersive ? (
                <button
                    type="button"
                    onClick={toggleImmersive}
                    aria-label={locale === 'zh' ? '退出沉浸模式' : 'Exit immersive mode'}
                    title={locale === 'zh' ? '退出沉浸模式' : 'Exit immersive mode'}
                    className="absolute right-3 top-3 z-30 inline-flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-white/90 text-gray-500 shadow-sm backdrop-blur transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                >
                    <Minimize2 className="h-3.5 w-3.5" />
                </button>
            ) : null}

            <div className="flex min-h-0 flex-1">
                {sidebarVisible && (
                    <FileBrowserSidebar
                        t={t}
                        locale={locale}
                        projectId={projectId}
                        sidebarView={sidebarView}
                        setSidebarView={setSidebarView}
                        treeData={treeData}
                        treeLoading={treeLoading}
                        treeError={treeError}
                        treeRefetch={treeRefetch}
                        expanded={expanded}
                        selectedPath={selectedPath}
                        filter={filter}
                        setFilter={setFilter}
                        graphFilterOn={graphFilterOn}
                        setGraphFilterOn={setGraphFilterOn}
                        graphFilePaths={graphFilePaths}
                        toggleExpand={toggleExpand}
                        handleFileSelect={handleFileSelect}
                        handleFileDoubleClick={handleFileDoubleClick}
                        handleGoToLine={handleGoToLine}
                        handleFindReferences={handleFindReferences}
                        handleSearchNavigate={handleSearchNavigate}
                    />
                )}

                <FileBrowserViewport
                    t={t}
                    locale={locale}
                    projectId={projectId}
                    tabs={tabs}
                    activeTabId={activeTabId}
                    activeTab={activeTab}
                    handleTabActivate={handleTabActivate}
                    handleTabClose={handleTabClose}
                    handleTabDoubleClick={handleTabDoubleClick}
                    closeOtherTabs={closeOtherTabs}
                    closeTabsToRight={closeTabsToRight}
                    closeAllTabs={closeAllTabs}
                    reorderTabs={reorderTabs}
                    selectedPath={selectedPath}
                    viewMode={viewMode}
                    fileGraphLoading={fileGraphLoading}
                    fileGraphData={fileGraphData}
                    contentLoading={contentLoading}
                    contentError={contentError}
                    contentRefetch={contentRefetch}
                    contentData={contentData}
                    targetLine={targetLine}
                    targetColumn={targetColumn}
                    declarationsData={declarationsData}
                    onCursorChange={handleCursorChange}
                    onSelectionChange={setCodeSelection}
                    onGoToDefinition={handleGoToDefinition}
                    onFindReferences={handleFindReferences}
                    fileName={fileName}
                    languageLabel={languageLabel}
                    fileSize={fileSize}
                    totalLines={totalLines}
                    cursorLine={cursorLine}
                    cursorColumn={cursorColumn}
                    showReferences={showReferences}
                    referencesTarget={referencesTarget}
                    clearReferences={clearReferences}
                />

                {rightRail ? (
                    <CodesetRightRail
                        projectId={projectId}
                        activePath={selectedPath || ''}
                        selection={codeSelection}
                        onClose={() => setRightRail(null)}
                    />
                ) : null}
            </div>

            <CommandPalette
                open={commandPaletteOpen}
                mode="commands"
                commands={commands}
                fileRoot={treeData?.root || null}
                locale={locale}
                onClose={() => setCommandPaletteOpen(false)}
                onSelectFile={handleQuickOpenSelect}
            />

            {/* Quick Open */}
            <CommandPalette
                open={quickOpenOpen}
                mode="files"
                commands={[]}
                fileRoot={treeData?.root || null}
                locale={locale}
                onClose={() => setQuickOpenOpen(false)}
                onSelectFile={handleQuickOpenSelect}
            />
        </div>
    )
}
