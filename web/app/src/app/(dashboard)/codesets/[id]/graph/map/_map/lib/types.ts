// 地图渲染器领域类型（设计 D2/D6/D7/D8 + 修订 R2/R3）。
// 这是 proto 解码后的「前端视图」类型（不是 wire 格式；wire 格式见生成的 tile.d.ts）。
// 几何列一律 Float64Array / Int32Array，渲染层只读不每帧分配（三高：避免每帧对象分配）。
//
// 瓦片一等化「建筑蓝图」要素：decode.ts 把 proto（CardColumns/EdgeColumns/ContainerColumns）解成
// 下列 typed array 视图；aggregate.ts 合并、geometry.ts 生成圆角几何、layers.ts 渲染成
// 卡片 + 容器 tab + 正交圆角箭头边 + 标签（R3）。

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

// EdgeColumns：ELK 正交端口边路由列式（z2 区内边 / z0/z1 社区间边共用一套）。
// R3 画法：getPath = 第 i 条边的折线段（offset[i]*2 .. offset[i+1]*2 切 points），细正交线 +
// jointRounded（cornerRadius[i] 控圆角）；箭头按 arrow[i] 在 targetPort[i] 处画 IconLayer
// 三角；semanticClass[i]==='type' 走虚线变体（implements）；选中高亮按 sourceId/targetId
// 匹配（R4）。crossCommunity[i] 区分干道（z0/z1）与街道（z2）配色/粗细。
export interface EdgeColumns {
    points: Float64Array      // [x0,y0,x1,y1,...] 全部边折线拼接（含 bendpoints）
    offset: Int32Array        // 长度 = 边数 + 1；第 i 条边点区间 = points[offset[i]*2 .. offset[i+1]*2]
    sourcePortX: Float64Array // 源端口（落在源卡片/容器边界），逐边
    sourcePortY: Float64Array
    targetPortX: Float64Array // 目标端口（箭头落点）
    targetPortY: Float64Array
    arrow: Int32Array         // 目标端箭头朝向 0 none 1 +x→ 2 -x← 3 +y↓ 4 -y↑
    semanticClass: string[]   // structure/call/type/data_flow/control_flow/other
    weight: Int32Array        // 聚合流量（区内=文件对计数；区间=社区对总流量）→ R3 映射线宽
    cornerRadius: Float64Array
    crossCommunity: boolean[]
    communityA: string[]      // crossCommunity 时填，A<B 字典序
    communityB: string[]
    sourceId: string[]        // 端点 id（区内=文件 id，区间=社区 id）→ R4 选中高亮键
    targetId: string[]
}

// CardColumns：z2 文件卡片列式。
// R3 画法：圆角矩形（x/y/w/h）+ 阴影；SDF TextLayer 画 title（文件名，卡片顶部）+ subtitle
// （包名，title 下方小字）；symbolCount/areaTier 作右上角徽标；id 为选中/高亮键。
export interface CardColumns {
    id: string[]
    x: Float64Array // 卡片左上角
    y: Float64Array
    w: Float64Array
    h: Float64Array
    title: string[]       // 卡片标题（文件名）
    subtitle: string[]    // 卡片副标题（包名 / 类型）
    communityId: string[]
    level: Int32Array     // LayoutLevel（2=file）
    symbolCount: Int32Array
    areaTier: Int32Array
}

// ContainerColumns：z0/z1 容器盒（社区/包）列式。
// R3 画法：淡色块底（x/y/w/h，communityId 配色 tint）；左上角画「标签 tab」= label（社区/包名）
// + level 决定 tab 样式；nodeCount/fileCount 作 tab 副信息或角标。
export interface ContainerColumns {
    id: string[]
    x: Float64Array
    y: Float64Array
    w: Float64Array
    h: Float64Array
    level: Int32Array
    label: string[]       // 标签 tab 名字（社区/包名）
    nodeCount: Int32Array
    fileCount: Int32Array
}

// LowClarityLayer = z0/z1 永驻层（容器盒 + 社区间干道边）。任何档常画，平移兜底永不空白。
// R3 直接消费一等化列式视图（退役 R2 的 communityX.../trunks 兼容别名）。
export interface LowClarityLayer {
    containers: ContainerColumns // 容器视图（R3：圆角块底 + 图标 tab）
    edgeColumns: EdgeColumns     // 社区间干道视图（R3：端口/箭头/圆角折线）
}

export interface CellIndex {
    lod: number
    cellX: Int32Array
    cellY: Int32Array
}

// LabelSet：某档预计算标签布点。前端只画 minLod ≤ 当前 lod 的标签。
// R2 起 kind 区分：0 容器/社区名、1 卡片标题、2 边语义类文案——R3 按 kind 分别样式
// （容器名大字、卡片名中字、边文案小字贴线）。
export interface LabelSet {
    x: Float64Array
    y: Float64Array
    text: string[]
    importance: Int32Array
    minLod: Int32Array
    kind: Int32Array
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

export interface DecodedTile {
    lod: number
    cellX: number
    cellY: number
    cards: CardColumns
    edges: EdgeColumns
    labels: LabelSet
}

export interface TileBatch {
    projectId: string
    layoutVersion: string
    tiles: DecodedTile[]
}

// 箭头朝向（与后端 EdgeRoute.Arrow / proto EdgeColumns.arrow 对齐）。
export const ARROW_NONE = 0
export const ARROW_RIGHT = 1 // +x →
export const ARROW_LEFT = 2  // -x ←
export const ARROW_DOWN = 3  // +y ↓
export const ARROW_UP = 4    // -y ↑

// LabelSet.kind。
export const LABEL_CONTAINER = 0
export const LABEL_CARD = 1
export const LABEL_EDGE = 2

// LayoutLevel（与后端 layout.LayoutLevel 对齐：0=Community 2=File 3=Symbol）。
export const LEVEL_COMMUNITY = 0
export const LEVEL_FILE = 2
