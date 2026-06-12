// S3 地图渲染器领域类型（设计 D2/D6/D7/D8）。
// proto 解码后近零转换灌 typed array：所有几何列一律 Float64Array / Int32Array，
// 渲染层只读不每帧分配（三高：避免每帧对象分配）。

export interface GridParams {
    originX: number
    originY: number
    cellSize: number
    cols: number
    rows: number
}

export interface WorldBounds {
    minX: number
    minY: number
    maxX: number
    maxY: number
}

export interface LodThresholds {
    z1MaxPx: number
    z2MinPx: number
    z2MaxPx: number
}

export interface TrunkLine {
    id: string
    points: Float64Array // [x0,y0,x1,y1,...]
    width: number
    dominantClass: string
    totalFlow: number
    cornerRadius: number
    communityA: string
    communityB: string
}

// LowClarityLayer = z0/z1 永驻层（社区色块 + 干道）。任何时刻常画，平移兜底永不空白。
export interface LowClarityLayer {
    communityId: string[]
    communityX: Float64Array
    communityY: Float64Array
    communityW: Float64Array
    communityH: Float64Array
    communityNodeCount: Int32Array
    trunks: TrunkLine[]
}

export interface CellIndex {
    lod: number
    cellX: Int32Array
    cellY: Int32Array
}

// LabelSet：某档预计算标签布点。前端只画 minLod ≤ 当前 lod 的标签。
export interface LabelSet {
    x: Float64Array
    y: Float64Array
    text: string[]
    importance: Int32Array
    minLod: Int32Array
}

export interface MapManifest {
    projectId: string
    layoutVersion: string
    bounds: WorldBounds
    thresholds: LodThresholds
    lods: number[]
    grids: Map<number, GridParams>
    cellIndex: CellIndex[]
    lowClarity: LowClarityLayer | null
    communityLabels: LabelSet | null
    nodeCount: number
    fileCount: number
    communityCount: number
}

// NodeColumns：瓦片内地块（z1 社区地块 / z2 文件街区）列式。
export interface NodeColumns {
    id: string[]
    x: Float64Array // 地块左上角
    y: Float64Array
    w: Float64Array
    h: Float64Array
    areaTier: Int32Array
    communityId: string[]
    level: Int32Array
    symbolCount: Int32Array
}

// RoadColumns：瓦片内物化道路。offset[i]..offset[i+1] 是第 i 条路在 points 的「点」区间。
export interface RoadColumns {
    points: Float64Array // [x0,y0,x1,y1,...]
    offset: Int32Array // 长度 = 道路数 + 1
    width: Float64Array
    roadType: Int32Array // 0=street 1=ramp 2=trunk
    cornerTier: Int32Array
    semanticClass: string[]
}

export interface DecodedTile {
    lod: number
    cellX: number
    cellY: number
    nodes: NodeColumns
    roads: RoadColumns
    labels: LabelSet
}

export interface TileBatch {
    projectId: string
    layoutVersion: string
    tiles: DecodedTile[]
}

export const ROAD_STREET = 0
export const ROAD_RAMP = 1
export const ROAD_TRUNK = 2

// LayoutLevel（与后端 layout.LayoutLevel 对齐：0=Community 1=Package 2=File 3=Symbol）。
export const LEVEL_COMMUNITY = 0
export const LEVEL_FILE = 2
