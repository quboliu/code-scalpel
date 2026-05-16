// ELK 布局适配器（简化版，参考 Understand-Anything 原型 utils/elk-layout.ts + layout.ts）。
// Day 1 PoC 首版只做"扁平节点 + ELK layered"。容器嵌套留 Day 2。
import ELK from 'elkjs/lib/elk.bundled.js'

export const NODE_WIDTH = 200
export const NODE_HEIGHT = 92
export const CONTAINER_PADDING = 32

export interface ElkInputNode {
    id: string
    width?: number
    height?: number
    /** 嵌套：子节点 ids 跟在 children 里，ELK 会把它们摆在父节点框内 */
    children?: ElkInputNode[]
}

export interface ElkInputEdge {
    id: string
    sources: string[]
    targets: string[]
}

export interface ElkInput {
    id: string
    children: ElkInputNode[]
    edges: ElkInputEdge[]
    layoutOptions?: Record<string, string>
}

export interface LaidOutPosition {
    id: string
    x: number
    y: number
    width: number
    height: number
}

/** 默认 layered layout——竖向、避免重叠、节点间距合理 */
export const ELK_DEFAULT_OPTIONS: Record<string, string> = {
    'elk.algorithm': 'layered',
    'elk.direction': 'DOWN',
    'elk.spacing.nodeNode': '40',
    'elk.layered.spacing.nodeNodeBetweenLayers': '60',
    'elk.layered.spacing.edgeNodeBetweenLayers': '30',
    'elk.padding': '[top=24,left=24,bottom=24,right=24]',
}

type ElkInstance = InstanceType<typeof ELK>
let elkInstance: ElkInstance | null = null
function getElk(): ElkInstance {
    if (!elkInstance) elkInstance = new ELK()
    return elkInstance
}

/** 跑一次 ELK 布局，返回所有节点（包括嵌套子节点）的世界坐标。 */
export async function applyElkLayout(input: ElkInput): Promise<Map<string, LaidOutPosition>> {
    const elk = getElk()
    const merged: ElkInput = {
        ...input,
        layoutOptions: { ...ELK_DEFAULT_OPTIONS, ...(input.layoutOptions ?? {}) },
    }
    const result = (await elk.layout(merged as any)) as any
    const out = new Map<string, LaidOutPosition>()
    walkLaidOut(result.children ?? [], out, 0, 0)
    return out
}

function walkLaidOut(
    children: any[],
    out: Map<string, LaidOutPosition>,
    parentX: number,
    parentY: number,
) {
    for (const c of children) {
        const x = parentX + (c.x ?? 0)
        const y = parentY + (c.y ?? 0)
        out.set(c.id, {
            id: c.id,
            x,
            y,
            width: c.width ?? NODE_WIDTH,
            height: c.height ?? NODE_HEIGHT,
        })
        if (c.children && c.children.length > 0) {
            walkLaidOut(c.children, out, x, y)
        }
    }
}
