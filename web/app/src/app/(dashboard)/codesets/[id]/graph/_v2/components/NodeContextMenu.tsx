'use client'

// V2 节点右键菜单：聚合常用节点操作的快捷入口。
// 跟 _legacy/components/GraphContextMenu 互不相干。
import { useEffect, useRef } from 'react'
import {
    Crosshair, FileCode, Star, StarOff, Microscope, Sparkles, ExternalLink,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { KGNode } from '../lib/types'
import type { AnalysisKind } from '../lib/analysisAdapter'

interface NodeContextMenuProps {
    /** 屏幕坐标 (clientX/Y) —— 菜单本身会 fixed 在这个位置 */
    x: number
    y: number
    node: KGNode
    /** 节点对应的文件路径（如果存在）—— 控制"查看源码"显示 */
    filePath: string | null
    isBookmarked: boolean
    onFocus: () => void
    onViewSource: (filePath: string) => void
    onToggleBookmark: () => void
    onRunAnalysis: (kind: AnalysisKind) => void
    onExplain: () => void
    onClose: () => void
    locale: string
}

interface MenuItem {
    icon: typeof Crosshair
    label: string
    onClick: () => void
    /** danger 项用红色字 */
    danger?: boolean
}

export function NodeContextMenu({
    x, y, node, filePath, isBookmarked,
    onFocus, onViewSource, onToggleBookmark, onRunAnalysis, onExplain,
    onClose, locale,
}: NodeContextMenuProps) {
    const isZh = locale === 'zh'
    const ref = useRef<HTMLDivElement>(null)

    // 点击外部 / Esc 关闭
    useEffect(() => {
        const handleMouseDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose()
        }
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        document.addEventListener('mousedown', handleMouseDown)
        document.addEventListener('keydown', handleKey)
        return () => {
            document.removeEventListener('mousedown', handleMouseDown)
            document.removeEventListener('keydown', handleKey)
        }
    }, [onClose])

    const type = (node.type || '').toLowerCase()
    const isFnLike = type === 'function' || type === 'method'

    // 按 node.type 派生可用 Analysis 项
    const analysisItems: { kind: AnalysisKind; label: string }[] = []
    if (isFnLike) {
        analysisItems.push({ kind: 'callers', label: isZh ? '查找调用者' : 'Find callers' })
        analysisItems.push({ kind: 'callees', label: isZh ? '查找被调用者' : 'Find callees' })
        analysisItems.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else if (type === 'interface') {
        analysisItems.push({ kind: 'implementations', label: isZh ? '查找实现者' : 'Find implementations' })
        analysisItems.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else if (type === 'class' || type === 'struct' || type === 'typealias') {
        analysisItems.push({ kind: 'interfacesOf', label: isZh ? '实现的接口' : 'Interfaces' })
        analysisItems.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else if (type === 'field' || type === 'variable') {
        analysisItems.push({ kind: 'fieldAccess', label: isZh ? '字段访问' : 'Field access' })
        analysisItems.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else {
        analysisItems.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    }

    // 防止菜单跑出视口下/右边界——简单 clamp（用菜单宽 ~210px、高 ~auto）
    const safeX = Math.min(x, (typeof window !== 'undefined' ? window.innerWidth : 9999) - 220)
    const safeY = Math.min(y, (typeof window !== 'undefined' ? window.innerHeight : 9999) - 360)

    return (
        <div
            ref={ref}
            role="menu"
            className="fixed z-50 min-w-[210px] overflow-hidden rounded-md border border-border bg-card shadow-xl animate-fade-slide-in"
            style={{ left: safeX, top: safeY }}
        >
            {/* 节点名 header */}
            <div className="border-b border-border/40 bg-muted/30 px-3 py-1.5">
                <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
                    {node.type || (isZh ? '节点' : 'node')}
                </p>
                <p className="truncate text-xs font-medium text-foreground" title={node.displayLabel || node.label}>
                    {node.displayLabel || node.label}
                </p>
            </div>

            <MenuButton
                icon={Crosshair}
                label={isZh ? '聚焦节点' : 'Focus'}
                onClick={() => { onFocus(); onClose() }}
            />
            {filePath && (
                <MenuButton
                    icon={FileCode}
                    label={isZh ? '查看源码' : 'View source'}
                    onClick={() => { onViewSource(filePath); onClose() }}
                />
            )}
            <MenuButton
                icon={isBookmarked ? StarOff : Star}
                label={isBookmarked ? (isZh ? '取消收藏' : 'Remove bookmark') : (isZh ? '收藏节点' : 'Bookmark')}
                onClick={() => { onToggleBookmark(); onClose() }}
            />
            <MenuButton
                icon={Sparkles}
                label={isZh ? 'AI 解释' : 'AI Explain'}
                onClick={() => { onExplain(); onClose() }}
            />

            {analysisItems.length > 0 && <Separator />}
            {analysisItems.map(item => (
                <MenuButton
                    key={item.kind}
                    icon={Microscope}
                    label={item.label}
                    onClick={() => { onRunAnalysis(item.kind); onClose() }}
                />
            ))}
        </div>
    )
}

function Separator() {
    return <div className="my-1 border-t border-border/40" aria-hidden />
}

function MenuButton({
    icon: Icon, label, onClick, danger,
}: {
    icon: typeof Crosshair
    label: string
    onClick: () => void
    danger?: boolean
}) {
    return (
        <button
            type="button"
            role="menuitem"
            onClick={onClick}
            className={cn(
                'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors',
                danger
                    ? 'text-destructive hover:bg-destructive/10'
                    : 'text-foreground/90 hover:bg-primary/10 hover:text-foreground',
            )}
        >
            <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span className="flex-1">{label}</span>
        </button>
    )
}
