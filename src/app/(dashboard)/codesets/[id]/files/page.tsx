'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import {
    Group,
    Panel,
    Separator,
    useDefaultLayout,
    type Layout,
    type LayoutStorage,
} from 'react-resizable-panels'
import { CodesetRightRail } from '@/components/codeset-workspace/CodesetRightRail'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'

import {
    CommandPalette,
    FILE_BROWSER_THEME_VARS,
    type ThemeVars,
} from '@/components/file-browser'
import { ResponsivePaneDrawer } from '@/components/hf/ResponsivePaneDrawer'
import { useFilesTopbarControlsStore } from '@/stores/useFilesTopbarControlsStore'

import { useFileBrowserPage } from './_components/use-file-browser-page'
import { FileBrowserSidebar } from './_components/FileBrowserSidebar'
import { FileBrowserViewport } from './_components/FileBrowserViewport'

/** 桌面侧栏宽度约束（px，v4 Panel 数值即像素）与持久化分组 id。
    注意：App Router page 只允许 default 与 route segment exports，这些常量保持模块私有。 */
const FILES_SIDEBAR_MIN_PX = 200
const FILES_SIDEBAR_MAX_PX = 420
const FILES_SIDEBAR_DEFAULT_PX = 260
const FILES_PAGE_LAYOUT_GROUP_ID = 'cs:files:page-layout:v1'

/** T7-I `?` 帮助 dialog 的快捷键清单：[键位, 中文, English]。
    六语 key 待统一收编（见 requests/lane-c-i18n.md），此处延续本页 locale 二元文案模式。
    （模块私有：page.tsx 不可导出普通常量。） */
const FILES_HELP_SHORTCUTS: ReadonlyArray<readonly [string, string, string]> = [
    ['Ctrl/Cmd+Shift+P', '命令面板', 'Command Palette'],
    ['Ctrl/Cmd+P', '快速打开文件', 'Quick Open'],
    ['Ctrl/Cmd+B', '切换侧栏', 'Toggle Sidebar'],
    ['Ctrl/Cmd+W', '关闭当前标签', 'Close Active Tab'],
    ['Ctrl/Cmd+Tab', '切换标签', 'Switch Tabs'],
    ['↑ ↓ ← → · Home · End', '文件树导航', 'File Tree Navigation'],
    ['Enter · Space', '打开文件 / 展开目录', 'Open File / Toggle Folder'],
    ['?', '打开本帮助', 'Open This Help'],
    ['Esc', '关闭浮层', 'Close Overlays'],
]

/**
 * T7-H：仅在文件浏览器页根把 --fb-* 中性色映射到现有 shadcn token（暗主题随之继承）；
 * 共享的 FILE_BROWSER_THEME_VARS 不改（Profile 阅读器在用），这里以它为底色逐键覆盖。
 * 彩色语义键（选中蓝、指示蓝、告警琥珀底纹等）保留字面值，维持当前亮色设计语言。
 * （模块私有：page.tsx 不可导出普通常量，可观测性经页面根 style 验证。）
 */
const FILES_PAGE_THEME_VARS: ThemeVars = {
    ...FILE_BROWSER_THEME_VARS,
    '--fb-bg': 'hsl(var(--background))',
    '--fb-bg-secondary': 'hsl(var(--muted))',
    '--fb-bg-tertiary': 'hsl(var(--accent))',
    '--fb-bg-input': 'hsl(var(--background))',
    '--fb-bg-hover': 'hsl(var(--accent))',
    '--fb-bg-warning': 'hsl(var(--warning) / 0.08)',
    '--fb-bg-ctx-hover': 'hsl(var(--accent))',
    '--fb-border': 'hsl(var(--border))',
    '--fb-text': 'hsl(var(--foreground))',
    '--fb-text-heading': 'hsl(var(--foreground))',
    '--fb-text-muted': 'hsl(var(--muted-foreground))',
    '--fb-text-active': 'hsl(var(--foreground))',
    '--fb-text-inactive': 'hsl(var(--muted-foreground))',
    '--fb-text-divider': 'hsl(var(--border))',
    '--fb-text-warning': 'hsl(var(--warning))',
}

/** SSR/隐私模式安全的布局存储：不在模块顶层或 render 阶段直接碰 window.localStorage。 */
const filesPageLayoutStorage: LayoutStorage = {
    getItem: (key) => {
        try {
            return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
        } catch {
            return null
        }
    },
    setItem: (key, value) => {
        try {
            window.localStorage.setItem(key, value)
        } catch {
            // fail-open：布局持久化只是体验增强，丢失不阻塞功能（StudioShell 同款约定）
        }
    },
}

/** <md（768px）为移动：不渲染桌面侧栏，侧栏改走 ResponsivePaneDrawer。
    jsdom 无 matchMedia 时按桌面处理（StudioShell useNarrowViewport 同款惯例）。 */
function useMobileViewport(): boolean {
    const [mobile, setMobile] = useState(false)
    useEffect(() => {
        if (typeof window.matchMedia !== 'function') return
        const mq = window.matchMedia('(max-width: 767px)')
        const update = () => setMobile(mq.matches)
        update()
        mq.addEventListener('change', update)
        return () => mq.removeEventListener('change', update)
    }, [])
    return mobile
}

export default function FileBrowserPage() {
    const fb = useFileBrowserPage()
    const {
        t, locale, immersive, projectId,
        tabs, activeTabId, sidebarVisible, sidebarView, viewMode,
        commandPaletteOpen, quickOpenOpen, cursorLine, cursorColumn,
        referencesTarget, showReferences,
        closeOtherTabs, closeTabsToRight, closeAllTabs, reorderTabs,
        setSidebarView, setCommandPaletteOpen, setQuickOpenOpen,
        clearReferences,
        expanded, filter, setFilter, graphFilterOn, setGraphFilterOn,
        rightRail, setRightRail, codeSelection, setCodeSelection,
        helpOpen, setHelpOpen,
        activeTabScene, handleSceneChange,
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

    const isMobile = useMobileViewport()
    const mobileSidebarOpen = useFilesTopbarControlsStore((s) => s.mobileSidebarOpen)
    const setMobileSidebarOpen = useFilesTopbarControlsStore((s) => s.setMobileSidebarOpen)

    // 桌面侧栏宽度持久化：v4 useDefaultLayout 负责 localStorage 读写与恢复。
    const { defaultLayout, onLayoutChanged } = useDefaultLayout({
        id: FILES_PAGE_LAYOUT_GROUP_ID,
        storage: filesPageLayoutStorage,
    })
    const handleLayoutChanged = useCallback(
        (layout: Layout) => {
            // 侧栏隐藏时布局只剩 viewport 一栏；不写回，避免污染含侧栏的持久化布局
            //（StudioShell 折叠守卫同款）。
            if (!sidebarVisible) return
            onLayoutChanged(layout)
        },
        [sidebarVisible, onLayoutChanged],
    )

    // 沉浸模式下 Esc 优先级：命令面板/Quick Open 已打开时，先让浮层关闭——
    // 捕获阶段拦截并就地关闭，阻止 ImmersiveProvider 的全局 Esc 冒泡监听退出沉浸；
    // 二者都未打开时不拦截，交由 Provider 退出沉浸。
    useEffect(() => {
        if (!immersive) return
        const handler = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            if (commandPaletteOpen || quickOpenOpen) {
                e.stopImmediatePropagation()
                if (commandPaletteOpen) setCommandPaletteOpen(false)
                if (quickOpenOpen) setQuickOpenOpen(false)
            }
        }
        window.addEventListener('keydown', handler, true)
        return () => window.removeEventListener('keydown', handler, true)
    }, [immersive, commandPaletteOpen, quickOpenOpen, setCommandPaletteOpen, setQuickOpenOpen])

    const sidebar = (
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
    )

    const viewport = (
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
            restoreScene={activeTabScene}
            onSceneChange={handleSceneChange}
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
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />
    )

    return (
        <div
            className="relative flex flex-1 flex-col overflow-hidden bg-[var(--fb-bg)]"
            style={FILES_PAGE_THEME_VARS as CSSProperties}
        >
            <div className="flex min-h-0 flex-1">
                {isMobile ? (
                    // 移动：单栏代码区，侧栏只经下方 left drawer 进入，不挤压编辑器。
                    viewport
                ) : (
                    <Group
                        id={FILES_PAGE_LAYOUT_GROUP_ID}
                        orientation="horizontal"
                        className="min-h-0 flex-1"
                        defaultLayout={defaultLayout}
                        onLayoutChanged={handleLayoutChanged}
                        resizeTargetMinimumSize={{ fine: 12, coarse: 28 }}
                    >
                        {sidebarVisible ? (
                            <Panel
                                id="files-sidebar"
                                minSize={FILES_SIDEBAR_MIN_PX}
                                maxSize={FILES_SIDEBAR_MAX_PX}
                                defaultSize={FILES_SIDEBAR_DEFAULT_PX}
                                groupResizeBehavior="preserve-pixel-size"
                            >
                                <div className="h-full min-h-0 border-r border-[var(--fb-border)]">
                                    {sidebar}
                                </div>
                            </Panel>
                        ) : null}
                        {sidebarVisible ? (
                            <Separator
                                id="files-sidebar-resizer"
                                aria-label={locale === 'zh' ? '调整文件侧栏宽度' : 'Resize file sidebar'}
                                title={locale === 'zh' ? '调整文件侧栏宽度' : 'Resize file sidebar'}
                                className="w-1 bg-[var(--fb-border)] outline-none transition-colors hover:bg-[var(--fb-border-focus)] focus-visible:bg-[var(--fb-border-focus)] motion-reduce:transition-none"
                            />
                        ) : null}
                        <Panel id="files-viewport">
                            <div className="flex h-full min-h-0 min-w-0 flex-col">
                                {viewport}
                            </div>
                        </Panel>
                    </Group>
                )}

                {rightRail ? (
                    <CodesetRightRail
                        projectId={projectId}
                        activePath={selectedPath || ''}
                        selection={codeSelection}
                        onClose={() => setRightRail(null)}
                    />
                ) : null}
            </div>

            {/* 移动侧栏抽屉：复用 ResponsivePaneDrawer 的遮罩/ESC/focus trap/focus return。
                状态与桌面 sidebarVisible 分离，路由离开由 topbar store reset() 复位。 */}
            <ResponsivePaneDrawer
                open={mobileSidebarOpen}
                onOpenChange={setMobileSidebarOpen}
                side="left"
                title={locale === 'zh' ? '文件' : 'Files'}
            >
                {sidebar}
            </ResponsivePaneDrawer>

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

            {/* T7-I `?` 快捷键帮助：焦点圈定/关闭按钮/Esc 由 radix Dialog 提供；
                Esc 不泄漏给沉浸模式由 useFileBrowserPage 的捕获阶段守卫保证。 */}
            <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{locale === 'zh' ? '键盘快捷键' : 'Keyboard Shortcuts'}</DialogTitle>
                        <DialogDescription>
                            {locale === 'zh' ? '本页可用的键盘快捷键。' : 'Shortcuts available on this page.'}
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="space-y-1.5">
                        {FILES_HELP_SHORTCUTS.map(([keys, zh, en]) => (
                            <li key={keys} className="flex items-center justify-between gap-4 text-[13px]">
                                <span className="text-muted-foreground">{locale === 'zh' ? zh : en}</span>
                                <kbd className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                                    {keys}
                                </kbd>
                            </li>
                        ))}
                    </ul>
                </DialogContent>
            </Dialog>
        </div>
    )
}
