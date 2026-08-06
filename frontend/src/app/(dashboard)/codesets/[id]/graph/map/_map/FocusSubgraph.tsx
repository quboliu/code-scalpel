'use client'

// 紧凑焦点子图覆盖层（ADR 0023 关系层 / Codex P1 根本解）。
// 点击地图节点 → 把"源 + 一跳邻居"重新**紧凑布局**成设计图式干净子图（白卡片 + 类型色 + 正交连线 +
// 方向箭头），覆盖在（压暗的）地理地图之上——地图退为背景/上下文。这是对齐 `图样式/` 观感的解：
// 地理地图负责"在哪"，焦点子图负责"读得懂调用关系"。两个范式各司其职，不推倒地图框架。

import { useTranslations } from 'next-intl'

import { MAP_Z_INDEX } from './MapLibreView'
import { REL_EDGE_COLORS } from './lib/style'

export type FocusNeighbor = { id: string; name: string; kind: string; rel: string }
export type FocusGraph = {
    source: { id: string; name: string; kind: string }
    incoming: FocusNeighbor[] // s -> source（谁指向我：调用方/被实现/被返回/被内嵌）
    outgoing: FocusNeighbor[] // source -> t（我指向谁：被调用/返回类型/实现接口/内嵌类型）
}

const KIND_COLOR: Record<string, string> = {
    Function: '#3b82f6',
    Method: '#22c55e',
    Struct: '#8b5cf6',
    Class: '#8b5cf6',
    Interface: '#8b5cf6',
    NamedType: '#8b5cf6',
    TypeAlias: '#8b5cf6',
    Enum: '#8b5cf6',
    Constant: '#f59e0b',
    Variable: '#f59e0b',
}
const kindColor = (k: string) => KIND_COLOR[k] ?? '#94a3b8'
const KIND_ICON: Record<string, string> = {
    Function: 'ƒ', Method: 'ƒ',
    Interface: '◇', Struct: '▢', Class: '▢', NamedType: '▢', TypeAlias: '▢', Enum: '▢',
    Constant: '◆', Variable: '◆',
}
const kindIcon = (k: string) => KIND_ICON[k] ?? '•'

function relColor(rel: string, dir: 'in' | 'out'): string {
    if (rel === 'CALLS') return dir === 'in' ? REL_EDGE_COLORS.CALLS_IN : REL_EDGE_COLORS.CALLS_OUT
    if (rel === 'RETURNS') return REL_EDGE_COLORS.RETURNS
    if (rel === 'IMPLEMENTS') return REL_EDGE_COLORS.IMPLEMENTS
    if (rel === 'EMBEDS') return REL_EDGE_COLORS.EMBEDS
    return REL_EDGE_COLORS.OTHER
}

const CARD_W = 184
const CARD_H = 42
const VGAP = 12
const COL_GAP = 116
const CAP = 12 // 每侧最多显示，超出折叠为 "+N"

const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

// 卡片（白底 + 类型左色条 + 类型彩描边 + 名 + 类型）。点邻居卡片 → onPick 再聚焦。
function SubCard({
    x, y, name, kind, id, accent, sourceId, onPick, bold,
}: {
    x: number; y: number; name: string; kind: string; id: string; accent: string
    sourceId: string; onPick: (id: string) => void; bold?: boolean
}) {
    const isSrc = id === sourceId
    return (
        <g
            style={{ cursor: isSrc ? 'default' : 'pointer' }}
            onClick={(e) => {
                e.stopPropagation()
                if (!isSrc) onPick(id)
            }}
        >
            <rect x={x} y={y} width={CARD_W} height={CARD_H} rx={8} fill="#ffffff" stroke={accent} strokeWidth={bold ? 2.6 : 1.4} />
            <rect x={x} y={y} width={5} height={CARD_H} rx={2.5} fill={kindColor(kind)} />
            <text x={x + 16} y={y + 18} fontSize={12} fontWeight={bold ? 700 : 600} fill="#0f172a">
                {truncate(name, 22)}
            </text>
            <text x={x + 16} y={y + 33} fontSize={9.5} fill="#64748b">
                {kindIcon(kind)} {kind}
            </text>
        </g>
    )
}

// 正交连线：源↔邻居，从卡片边缘出入，末端带方向箭头。
function SubEdge({
    from, to, color, dir,
}: { from: [number, number]; to: [number, number]; color: string; dir: 'in' | 'out' }) {
    const midX = (from[0] + to[0]) / 2
    const d = `M ${from[0]} ${from[1]} H ${midX} V ${to[1]} H ${to[0]}`
    return <path d={d} fill="none" stroke={color} strokeWidth={1.6} opacity={0.85} markerEnd={`url(#arrow-${dir})`} />
}

export function FocusSubgraph({
    graph,
    onClose,
    onPick,
}: {
    graph: FocusGraph
    onClose: () => void
    onPick: (id: string) => void
}) {
    const t = useTranslations('map')
    const inc = graph.incoming.slice(0, CAP)
    const out = graph.outgoing.slice(0, CAP)
    const incMore = graph.incoming.length - inc.length
    const outMore = graph.outgoing.length - out.length
    const rows = Math.max(inc.length, out.length, 1)

    const W = CARD_W * 3 + COL_GAP * 2 + 48
    const H = rows * (CARD_H + VGAP) + 64
    const srcX = (W - CARD_W) / 2
    const srcY = (H - CARD_H) / 2
    const leftX = srcX - COL_GAP - CARD_W
    const rightX = srcX + CARD_W + COL_GAP
    const colY = (i: number, n: number) => H / 2 - (n * (CARD_H + VGAP) - VGAP) / 2 + i * (CARD_H + VGAP)

    const incCol = inc.map((n, i) => ({ n, y: colY(i, inc.length) }))
    const outCol = out.map((n, i) => ({ n, y: colY(i, out.length) }))

    return (
        <div
            data-testid="focus-subgraph"
            data-source={graph.source.name}
            data-incoming={graph.incoming.length}
            data-outgoing={graph.outgoing.length}
            className="absolute inset-0 flex flex-col"
            style={{ background: 'rgba(248,250,252,0.78)', backdropFilter: 'blur(1px)', zIndex: MAP_Z_INDEX.focusSubgraph }}
            onClick={onClose}
        >
            <div className="flex items-center justify-between px-4 py-2 text-sm" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-2">
                    <span style={{ color: kindColor(graph.source.kind) }}>{kindIcon(graph.source.kind)}</span>
                    <span className="font-semibold text-gray-800">{graph.source.name}</span>
                    <span className="text-gray-400">{graph.source.kind}</span>
                    <span className="ml-2 text-xs text-gray-500">
                        <span style={{ color: REL_EDGE_COLORS.CALLS_IN }}>{t('focus.inCount', { count: graph.incoming.length })}</span>
                        {' · '}
                        <span style={{ color: REL_EDGE_COLORS.CALLS_OUT }}>{t('focus.outCount', { count: graph.outgoing.length })}</span>
                    </span>
                </div>
                <button
                    className="rounded px-2 py-0.5 text-xs text-gray-500 hover:bg-gray-200 hover:text-gray-700"
                    onClick={onClose}
                >
                    ✕ {t('focus.close')}
                </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-3" onClick={(e) => e.stopPropagation()}>
                <svg width={W} height={H} style={{ maxWidth: '100%', maxHeight: '100%' }}>
                    <defs>
                        <marker id="arrow-out" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                            <path d="M0,0 L8,4 L0,8 z" fill={REL_EDGE_COLORS.CALLS_OUT} />
                        </marker>
                        <marker id="arrow-in" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                            <path d="M0,0 L8,4 L0,8 z" fill={REL_EDGE_COLORS.CALLS_IN} />
                        </marker>
                    </defs>
                    {/* 连线绘于卡片之下 */}
                    {incCol.map(({ n, y }, i) => (
                        <SubEdge
                            key={`ie${i}`}
                            from={[leftX + CARD_W, y + CARD_H / 2]}
                            to={[srcX, srcY + CARD_H / 2]}
                            color={relColor(n.rel, 'in')}
                            dir="in"
                        />
                    ))}
                    {outCol.map(({ n, y }, i) => (
                        <SubEdge
                            key={`oe${i}`}
                            from={[srcX + CARD_W, srcY + CARD_H / 2]}
                            to={[rightX, y + CARD_H / 2]}
                            color={relColor(n.rel, 'out')}
                            dir="out"
                        />
                    ))}
                    {/* 列标题 */}
                    {inc.length > 0 && (
                        <text x={leftX + CARD_W / 2} y={colY(0, inc.length) - 12} fontSize={10} fontWeight={600} fill="#2563eb" textAnchor="middle">
                            {t('focus.incomingTitle', { count: graph.incoming.length })}
                        </text>
                    )}
                    {out.length > 0 && (
                        <text x={rightX + CARD_W / 2} y={colY(0, out.length) - 12} fontSize={10} fontWeight={600} fill="#ea580c" textAnchor="middle">
                            {t('focus.outgoingTitle', { count: graph.outgoing.length })}
                        </text>
                    )}
                    {/* 卡片 */}
                    {incCol.map(({ n, y }, i) => (
                        <SubCard key={`ic${i}`} x={leftX} y={y} name={n.name} kind={n.kind} id={n.id} accent={relColor(n.rel, 'in')} sourceId={graph.source.id} onPick={onPick} />
                    ))}
                    {outCol.map(({ n, y }, i) => (
                        <SubCard key={`oc${i}`} x={rightX} y={y} name={n.name} kind={n.kind} id={n.id} accent={relColor(n.rel, 'out')} sourceId={graph.source.id} onPick={onPick} />
                    ))}
                    <SubCard x={srcX} y={srcY} name={graph.source.name} kind={graph.source.kind} id={graph.source.id} accent="#ea580c" sourceId={graph.source.id} onPick={onPick} bold />
                    {incMore > 0 && (
                        <text x={leftX + CARD_W / 2} y={colY(inc.length - 1, inc.length) + CARD_H + 16} fontSize={10} fill="#94a3b8" textAnchor="middle">
                            {t('focus.more', { count: incMore })}
                        </text>
                    )}
                    {outMore > 0 && (
                        <text x={rightX + CARD_W / 2} y={colY(out.length - 1, out.length) + CARD_H + 16} fontSize={10} fill="#94a3b8" textAnchor="middle">
                            {t('focus.more', { count: outMore })}
                        </text>
                    )}
                </svg>
            </div>
        </div>
    )
}
