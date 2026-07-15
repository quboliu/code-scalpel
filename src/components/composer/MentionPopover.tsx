'use client'

import { Fragment } from 'react'
import { AtSign, Slash } from 'lucide-react'
import type { CommandRow } from './commandGroups'
import { candidateSubtitle, referenceKindPresentation } from './referencePresentation'
import type { ReferenceKindConfig } from './types'
import type { GroupedCandidate } from './useCandidates'

export type { CommandRow } from './commandGroups'

/**
 * MentionPopover — the inline `@`/`/` candidate popover (ADR 0015 §九, fast path).
 *
 * Two modes share one chrome:
 *  - `@` (reference): rows grouped by kind, focused row carries a compact
 *    one-line preview (engine / tag / sub from item.meta).
 *  - `/` (command): built-in + skill commands, 按类别分组渲染（组头），
 *    页相关 skill 排最前（排序在 commandGroups.buildCommandRows 里做好，
 *    本组件只在 groupKey 相邻变化处插组头，不重排）。
 *
 * Selection / keyboard nav is owned by the parent <Composer/>; this component is
 * presentational + emits onSelect(index). 组头不占索引位 —— onSelect(index) 的
 * index 始终是 commands 扁平数组下标，故 ↑↓/Enter 跨组导航行为不变。
 * A trailing "浏览全部…" escape-hatch row opens BrowseModal (reference mode only).
 */

type Props =
    | {
          mode: 'reference'
          referenceKinds: ReferenceKindConfig[]
          candidates: GroupedCandidate[]
          loading: boolean
          highlight: number
          onSelect: (index: number) => void
          onBrowseAll: () => void
          browseAllLabel: string
          otherReferencesLabel: string
          emptyLabel: string
          loadingLabel: string
      }
    | {
          mode: 'command'
          commands: CommandRow[]
          loading: boolean
          highlight: number
          onSelect: (index: number) => void
          emptyLabel: string
          loadingLabel: string
      }

export function MentionPopover(props: Props) {
    return (
        <div className="absolute bottom-full left-0 right-0 z-50 mb-1 max-h-72 overflow-auto rounded-md border border-border bg-popover text-popover-foreground shadow-md">
            {props.mode === 'reference'
                ? renderReference(props)
                : renderCommand(props)}
        </div>
    )
}

function renderReference(props: Extract<Props, { mode: 'reference' }>) {
    const { candidates, loading, highlight, onSelect, referenceKinds } = props

    return (
        <>
            {loading && candidates.length === 0 ? (
                <div className="px-3 py-2 text-xs text-muted-foreground">{props.loadingLabel}</div>
            ) : candidates.length === 0 ? (
                <div className="px-3 py-2 text-xs text-muted-foreground">{props.emptyLabel}</div>
            ) : (
                candidates.map((c, idx) => {
                    const active = idx === highlight
                    const sub = candidateSubtitle(c.item)
                    const showSection = Boolean(
                        c.sectionLabel && (idx === 0 || candidates[idx - 1]?.sectionKey !== c.sectionKey),
                    )
                    const showLegacySeparator = Boolean(
                        !c.sectionKey && idx > 0 && candidates[idx - 1]?.sectionKey,
                    )
                    const paradigmCount = c.item.reference?.kind === 'asset'
                        ? c.item.reference.paradigmCount
                        : null
                    const presentation = referenceKindPresentation(referenceKinds, c.kind, {
                        iconClassName: 'h-3.5 w-3.5 text-muted-foreground',
                    })
                    return (
                        <Fragment key={`${c.kind}:${c.item.id}:${idx}`}>
                            {showSection ? (
                                <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    {c.sectionLabel}
                                </div>
                            ) : null}
                            {showLegacySeparator ? (
                                <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    {props.otherReferencesLabel}
                                </div>
                            ) : null}
                            <button
                                type="button"
                                onMouseDown={(e) => {
                                    // mousedown 而非 click，避免 textarea 失焦先于 select
                                    e.preventDefault()
                                    onSelect(idx)
                                }}
                                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted ${
                                    active ? 'bg-muted' : ''
                                }`}
                            >
                                <span className="shrink-0">{presentation.icon}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate">{c.item.name}</span>
                                    {/* 焦点行紧凑预览：只在高亮行展开 sub，避免列表噪声 */}
                                    {active && sub ? (
                                        <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>
                                    ) : null}
                                </span>
                                {paradigmCount != null ? (
                                    <span className="shrink-0 rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                                        ✦{paradigmCount}
                                    </span>
                                ) : null}
                                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                                    {presentation.label}
                                </span>
                            </button>
                        </Fragment>
                    )
                })
            )}
            {/* 「浏览全部…」逃生口（ADR 0015 §九，第二级） */}
            <button
                type="button"
                onMouseDown={(e) => {
                    e.preventDefault()
                    props.onBrowseAll()
                }}
                className="flex w-full items-center gap-2 border-t border-border px-3 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
            >
                <AtSign className="h-3.5 w-3.5" />
                {props.browseAllLabel}
            </button>
        </>
    )
}

function renderCommand(props: Extract<Props, { mode: 'command' }>) {
    const { commands, loading, highlight, onSelect } = props
    if (loading && commands.length === 0) {
        return <div className="px-3 py-2 text-xs text-muted-foreground">{props.loadingLabel}</div>
    }
    if (commands.length === 0) {
        return <div className="px-3 py-2 text-xs text-muted-foreground">{props.emptyLabel}</div>
    }
    return (
        <>
            {commands.map((cmd, idx) => {
                // 在组切换处插组头（与上一行 groupKey 不同时）。组头不占 highlight 索引。
                const showHeader = idx === 0 || commands[idx - 1].groupKey !== cmd.groupKey
                return (
                    <div key={cmd.key}>
                        {showHeader ? (
                            <div className="px-3 pb-0.5 pt-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                {cmd.groupLabel}
                            </div>
                        ) : null}
                        <button
                            type="button"
                            onMouseDown={(e) => {
                                e.preventDefault()
                                onSelect(idx)
                            }}
                            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted ${
                                idx === highlight ? 'bg-muted' : ''
                            }`}
                        >
                            <span className="shrink-0">
                                {cmd.icon ?? <Slash className="h-3.5 w-3.5 text-muted-foreground" />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate">/{cmd.name}</span>
                                {cmd.description ? (
                                    <span className="block truncate text-[11px] text-muted-foreground">
                                        {cmd.description}
                                    </span>
                                ) : null}
                            </span>
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                                {cmd.source}
                            </span>
                        </button>
                    </div>
                )
            })}
        </>
    )
}
