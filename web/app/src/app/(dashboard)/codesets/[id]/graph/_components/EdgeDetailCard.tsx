'use client'

import { X } from 'lucide-react'
import { type EdgeDetailData, getEdgeTypeStyle, getNodeTypeStyle, shortenLabel } from '../_lib/types'

type EdgeDetailCardProps = {
    edgeDetail: EdgeDetailData
    onClose: () => void
    onClickSource: () => void
    onClickTarget: () => void
    locale: string
}

export function EdgeDetailCard({ edgeDetail, onClose, onClickSource, onClickTarget, locale }: EdgeDetailCardProps) {
    return (
        <div className="absolute right-3 top-3 z-30 w-64 rounded-lg border bg-background/95 p-3 shadow-lg backdrop-blur-sm">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-foreground">
                    {locale === 'zh' ? '边属性' : 'Edge Properties'}
                </h3>
                <button
                    type="button"
                    className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    onClick={onClose}
                >
                    <X className="h-3 w-3" />
                </button>
            </div>
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs">
                    <span className="w-12 shrink-0 text-muted-foreground">{locale === 'zh' ? '类型' : 'Type'}</span>
                    <span
                        className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium"
                        style={{ backgroundColor: getEdgeTypeStyle(edgeDetail.edge.label).color + '20', color: getEdgeTypeStyle(edgeDetail.edge.label).color }}
                    >
                        {edgeDetail.edge.label || '—'}
                    </span>
                </div>
                <div className="flex items-start gap-2 text-xs">
                    <span className="w-12 shrink-0 text-muted-foreground pt-0.5">{locale === 'zh' ? '来源' : 'Source'}</span>
                    {edgeDetail.sourceNode ? (
                        <button
                            type="button"
                            className="flex items-center gap-1.5 min-w-0 text-left text-foreground hover:text-primary transition-colors"
                            onClick={onClickSource}
                        >
                            <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: getNodeTypeStyle(edgeDetail.sourceNode.type || '').color }} />
                            <span className="truncate">{edgeDetail.sourceNode.displayLabel || edgeDetail.sourceNode.label}</span>
                        </button>
                    ) : (
                        <span className="text-muted-foreground font-mono text-[10px] truncate">{edgeDetail.edge.source}</span>
                    )}
                </div>
                <div className="flex items-start gap-2 text-xs">
                    <span className="w-12 shrink-0 text-muted-foreground pt-0.5">{locale === 'zh' ? '目标' : 'Target'}</span>
                    {edgeDetail.targetNode ? (
                        <button
                            type="button"
                            className="flex items-center gap-1.5 min-w-0 text-left text-foreground hover:text-primary transition-colors"
                            onClick={onClickTarget}
                        >
                            <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: getNodeTypeStyle(edgeDetail.targetNode.type || '').color }} />
                            <span className="truncate">{edgeDetail.targetNode.displayLabel || edgeDetail.targetNode.label}</span>
                        </button>
                    ) : (
                        <span className="text-muted-foreground font-mono text-[10px] truncate">{edgeDetail.edge.target}</span>
                    )}
                </div>
                <div className="border-t pt-2 text-[10px] text-muted-foreground font-mono">
                    {shortenLabel(edgeDetail.sourceNode?.displayLabel || edgeDetail.edge.source)} → {shortenLabel(edgeDetail.targetNode?.displayLabel || edgeDetail.edge.target)}
                </div>
            </div>
        </div>
    )
}
