'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X, Maximize2, Minimize2, FileCode, AlertTriangle, Loader2 } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

interface CodeViewerDrawerProps {
    projectId: string
    filePath: string | null
    expanded: boolean
    onClose: () => void
    onExpand: () => void
    onCollapse: () => void
    locale: string
}

/**
 * 从原型 CodeViewer.tsx 移植的"底部抽屉 + 全屏 Modal"代码查看器。
 *
 * 状态：
 *   filePath === null     —— 不渲染
 *   expanded === false    —— 从底部滑入的 40vh 抽屉
 *   expanded === true     —— Radix Dialog 升级为 90vw × 90vh 全屏
 *
 * 内容：等宽字体 + 行号 + 可滚动；首版不带语法高亮（依赖最小），后续 P5 接 prism。
 */
export function CodeViewerDrawer({
    projectId, filePath, expanded, onClose, onExpand, onCollapse, locale,
}: CodeViewerDrawerProps) {
    const isZh = locale === 'zh'

    const { data, isLoading, error } = useQuery({
        queryKey: ['file-content', projectId, filePath],
        queryFn: () => api.files.content(projectId, filePath!),
        enabled: !!filePath,
        staleTime: 5 * 60 * 1000,
    })

    if (!filePath) return null

    const body = (
        <div className="flex h-full flex-col">
            <header className="flex shrink-0 items-center gap-2 border-b border-border/40 bg-card/80 px-3 py-2 backdrop-blur">
                <FileCode className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                <span className="flex-1 truncate font-mono text-xs text-foreground" title={filePath}>
                    {filePath}
                </span>
                {data && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-muted-foreground font-mono">
                        {guessLanguage(filePath)} · {data.line_count ?? data.content?.split('\n').length ?? 0} {isZh ? '行' : 'lines'}
                    </span>
                )}
                <button
                    type="button"
                    aria-label={expanded ? (isZh ? '收起' : 'Collapse') : (isZh ? '全屏' : 'Expand')}
                    onClick={expanded ? onCollapse : onExpand}
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                    type="button"
                    aria-label={isZh ? '关闭' : 'Close'}
                    onClick={onClose}
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </header>

            <div className="flex-1 overflow-auto bg-background/60">
                {isLoading && (
                    <div className="flex h-full items-center justify-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-xs">{isZh ? '加载中…' : 'Loading…'}</span>
                    </div>
                )}
                {error && (
                    <div className="flex h-full items-center justify-center gap-2 px-4 text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span className="text-xs">
                            {isZh ? '加载失败：' : 'Failed to load: '}
                            {error instanceof Error ? error.message : String(error)}
                        </span>
                    </div>
                )}
                {!isLoading && !error && data && (
                    <CodeBlock content={data.content || ''} />
                )}
            </div>
        </div>
    )

    if (expanded) {
        return (
            <Dialog open={true} onOpenChange={(open) => { if (!open) onClose() }}>
                <DialogContent
                    className={cn(
                        'flex max-h-[90vh] flex-col p-0',
                        'w-[min(1200px,90vw)] max-w-none',
                        '!h-[90vh]',
                    )}
                >
                    {body}
                </DialogContent>
            </Dialog>
        )
    }

    return (
        <div
            className="absolute bottom-0 left-0 right-0 z-30 h-[40vh] min-h-[240px] animate-slide-up-drawer border-t border-border/40 bg-card/95 shadow-2xl backdrop-blur"
        >
            {body}
        </div>
    )
}

function guessLanguage(filePath: string): string {
    const ext = filePath.split('.').pop()?.toLowerCase()
    const map: Record<string, string> = {
        go: 'go', ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'jsx',
        py: 'python', rs: 'rust', rb: 'ruby', java: 'java', cpp: 'cpp', c: 'c',
        sh: 'bash', yml: 'yaml', yaml: 'yaml', json: 'json', md: 'markdown',
        html: 'html', css: 'css', sql: 'sql',
    }
    return ext ? map[ext] || ext : 'text'
}

function CodeBlock({ content }: { content: string }) {
    // 拆行展示 + 行号；不引入 prism，保持依赖最小。后续 P5 可替换为 prism-react-renderer。
    const lines = useMemo(() => content.split('\n'), [content])
    return (
        <pre className="m-0 flex font-mono text-[12px] leading-[18px] tabular-nums">
            <code aria-hidden className="select-none border-r border-border/30 bg-background/40 px-2 py-3 text-right text-muted-foreground/70">
                {lines.map((_, i) => (
                    <span key={i} className="block">{i + 1}</span>
                ))}
            </code>
            <code className="flex-1 overflow-x-auto whitespace-pre px-3 py-3 text-foreground/90">
                {content}
            </code>
        </pre>
    )
}
