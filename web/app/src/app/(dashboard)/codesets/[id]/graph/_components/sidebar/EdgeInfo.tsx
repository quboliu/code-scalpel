'use client'

import { X, ArrowRight } from 'lucide-react'
import { type EdgeDetailData, getNodeTypeStyle, shortenLabel } from '../../_lib/types'

interface EdgeInfoProps {
    edgeDetail: EdgeDetailData
    onClose: () => void
    onClickSource: () => void
    onClickTarget: () => void
    locale: string
}

/**
 * 选中边的详情视图。替代旧 EdgeDetailCard，作为 Info Tab 内容。
 */
export function EdgeInfo({ edgeDetail, onClose, onClickSource, onClickTarget, locale }: EdgeInfoProps) {
    const isZh = locale === 'zh'
    const { edge, sourceNode, targetNode } = edgeDetail
    return (
        <div className="flex flex-col gap-3 p-4">
            <header className="relative">
                <button
                    type="button"
                    aria-label={isZh ? '关闭' : 'Close'}
                    onClick={onClose}
                    className="absolute right-0 top-0 flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {isZh ? '边' : 'Edge'}
                </p>
                <h3 className="mt-0.5 font-serif text-xl text-foreground">
                    {edge.label || (isZh ? '调用关系' : 'Relation')}
                </h3>
            </header>

            <section className="rounded-lg border border-border/40 bg-background/30 p-3">
                <NodeRef
                    label={isZh ? '起点' : 'Source'}
                    node={sourceNode}
                    onClick={onClickSource}
                />
                <div className="my-2 flex items-center justify-center text-muted-foreground">
                    <ArrowRight className="h-3.5 w-3.5" />
                </div>
                <NodeRef
                    label={isZh ? '终点' : 'Target'}
                    node={targetNode}
                    onClick={onClickTarget}
                />
            </section>
        </div>
    )
}

function NodeRef({
    label, node, onClick,
}: {
    label: string
    node: { id: string; displayLabel?: string; label: string; type?: string } | null
    onClick: () => void
}) {
    if (!node) {
        return (
            <div className="text-xs text-muted-foreground">{label}: <span className="font-mono">?</span></div>
        )
    }
    const style = getNodeTypeStyle(node.type)
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex w-full flex-col items-start gap-1 rounded-md border border-border/40 bg-background/40 px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
            <div className="flex w-full items-center gap-2">
                <span
                    className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: style.color, background: `${style.color}22`, border: `1px solid ${style.color}55` }}
                >
                    {node.type || 'node'}
                </span>
                <span className="flex-1 min-w-0 truncate text-sm text-foreground">
                    {shortenLabel(node.displayLabel || node.label)}
                </span>
            </div>
        </button>
    )
}
