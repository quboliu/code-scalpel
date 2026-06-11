export type EdgeSpan = 'l1' | 'l2' | 'l3'
export type EdgeSemantic = 'structure' | 'call' | 'type' | 'data_flow' | 'control_flow' | 'other'

export interface EdgeGeometryInput {
    sourceX: number
    sourceY: number
    targetX: number
    targetY: number
    sourceId: string
    targetId: string
    span: EdgeSpan
    semantic: EdgeSemantic
    lane: number
}

export interface EdgeStyleSpec {
    color: string
    dash?: string
    width: number
}

const SEMANTIC_STYLE: Record<EdgeSemantic, EdgeStyleSpec> = {
    structure: { color: '#7c3aed', dash: '8 5', width: 1.2 },
    call: { color: '#2563eb', width: 1.5 },
    type: { color: '#0891b2', dash: '5 4', width: 1.3 },
    data_flow: { color: '#f97316', dash: '3 4', width: 1.3 },
    control_flow: { color: '#16a34a', dash: '2 5', width: 1.2 },
    other: { color: '#94a3b8', width: 1 },
}

export function semanticClass(edgeType?: string): EdgeSemantic {
    const t = (edgeType || '').toUpperCase()
    if (['CONTAINS', 'DEFINES', 'DECLARES'].includes(t)) return 'structure'
    if (['CALLS', 'LAUNCHES', 'DEFERS'].includes(t)) return 'call'
    if (['IMPLEMENTS', 'EXTENDS', 'EMBEDS', 'OVERRIDES', 'ALIASES', 'UNDERLYING', 'FIELD_OF_TYPE', 'CONSTRAINS', 'TYPE_PARAM_OF', 'PROMOTES'].includes(t)) return 'type'
    if (['READS', 'WRITES', 'SENDS_TO', 'RECEIVES_FROM', 'CAPTURES', 'SELECTS'].includes(t)) return 'data_flow'
    if (['CFG_NEXT', 'CFG_TRUE', 'CFG_FALSE'].includes(t)) return 'control_flow'
    return 'other'
}

export function styleForSemantic(semantic: EdgeSemantic, weight = 1): EdgeStyleSpec {
    const base = SEMANTIC_STYLE[semantic] || SEMANTIC_STYLE.other
    return { ...base, width: Math.max(base.width, weight) }
}

export function deterministicLane(source: string, target: string, semantic: string, index: number): number {
    const seed = `${source}|${target}|${semantic}|${index}`
    let hash = 0
    for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0
    const magnitude = Math.abs(hash % 4)
    const sign = hash % 2 === 0 ? 1 : -1
    return magnitude * sign
}

export function edgePath(input: EdgeGeometryInput): string {
    switch (input.span) {
        case 'l1':
            return l1Arc(input)
        case 'l3':
            return l3Bezier(input)
        default:
            return l2Manhattan(input)
    }
}

function l1Arc(input: EdgeGeometryInput): string {
    const { sourceX, sourceY, targetX, targetY, lane } = input
    const dx = targetX - sourceX
    const dy = targetY - sourceY
    const offset = 80 + Math.abs(lane) * 18
    const nx = dy === 0 ? 0 : -Math.sign(dy) * offset
    const ny = dx === 0 ? -offset : Math.sign(dx) * offset
    const cx = sourceX + dx / 2 + nx
    const cy = sourceY + dy / 2 + ny
    return `M ${sourceX} ${sourceY} Q ${cx} ${cy} ${targetX} ${targetY}`
}

function l2Manhattan(input: EdgeGeometryInput): string {
    const { sourceX, sourceY, targetX, targetY, sourceId, targetId, lane } = input
    const offset = lane * 12
    if (sourceId.localeCompare(targetId) <= 0) {
        const midX = (sourceX + targetX) / 2 + offset
        return `M ${sourceX} ${sourceY} L ${midX} ${sourceY} L ${midX} ${targetY} L ${targetX} ${targetY}`
    }
    const midY = (sourceY + targetY) / 2 + offset
    return `M ${sourceX} ${sourceY} L ${sourceX} ${midY} L ${targetX} ${midY} L ${targetX} ${targetY}`
}

function l3Bezier(input: EdgeGeometryInput): string {
    const { sourceX, sourceY, targetX, targetY, semantic, lane } = input
    const curvature = semanticCurvature(semantic) + lane * 0.015
    const dx = targetX - sourceX
    const dy = targetY - sourceY
    const cx1 = sourceX + dx * 0.35 - dy * curvature
    const cy1 = sourceY + dy * 0.35 + dx * curvature
    const cx2 = sourceX + dx * 0.65 - dy * curvature
    const cy2 = sourceY + dy * 0.65 + dx * curvature
    return `M ${sourceX} ${sourceY} C ${cx1} ${cy1} ${cx2} ${cy2} ${targetX} ${targetY}`
}

function semanticCurvature(semantic: EdgeSemantic): number {
    switch (semantic) {
        case 'call':
            return 0.08
        case 'type':
            return 0.05
        case 'data_flow':
            return -0.06
        case 'control_flow':
            return 0.1
        case 'structure':
            return 0.02
        default:
            return 0.04
    }
}
