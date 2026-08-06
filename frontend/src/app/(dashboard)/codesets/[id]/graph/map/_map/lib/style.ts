// MapLibre 样式 + 图层（ADR 0023 修订三 / M2）。亮色基调（对标 Vercel/Stripe 亮模式 +
// 参考图建筑蓝图风）：淡 tint 城区 + 白卡片楼 + 语义彩边。LOD 用 MapLibre zoom-based
// minzoom 显隐，标签碰撞用原生 text-allow-overlap=false（不自研）。
//
// glyphs（字体 PBF）默认走 MapLibre demotiles 公共服务，可经 NEXT_PUBLIC_MAP_GLYPHS_URL
// 覆盖（自托管字体是 follow-up）。font 经 NEXT_PUBLIC_MAP_FONT 覆盖（须与 glyphs 服务一致）。

import type {
    ExpressionSpecification,
    LayerSpecification,
    StyleSpecification,
} from 'maplibre-gl'

export const SOURCE_ID = 'map'
// 聚焦关系网专用 source（点击符号时客户端按符号坐标织成 glyph→glyph 直线，端点精确落徽章中心）。
// 与主 source 分离：聚焦时 setData 注入、清除时置空，互不污染主图层。
export const FOCUS_SOURCE = 'focus'
export const SYMBOL_SAFETY_MIN_ZOOM = 8
export const SYMBOL_CORE_LAYER_ID = 'symbol-core'
export const SYMBOL_LABEL_LAYER_ID = 'symbol-label'

const GLYPHS_URL =
    process.env.NEXT_PUBLIC_MAP_GLYPHS_URL ||
    'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf'
const FONT = process.env.NEXT_PUBLIC_MAP_FONT || 'Noto Sans Regular'
const FONT_BOLD = process.env.NEXT_PUBLIC_MAP_FONT_BOLD || 'Noto Sans Bold'

// 区（包国）配色：后端按"顶层目录色系"算好每包 hex，前端直接 ['get','color']（见 map_geojson.go
// pkgColors）。不再前端维护调色板/match——顶层目录=基色相（大区路标），族内色相抖+明度散开区分邻包。

// 楼（文件卡片）。
const CARD_FILL = '#ffffff'
const ROOM_BORDER = '#cbd5e1' // slate-300（房间隔墙）
const CALL_EDGE = '#0d9488' // teal-600（函数调用边/箭头，对标设计图 teal 走线）
const FOCUS_EDGE = '#ea580c' // orange-600（点击追踪：出边/被调=它调谁）
const FOCUS_IN = '#2563eb' // blue-600（点击追踪：入边/调用方=谁调它）
const LABEL_TEXT = '#334155' // slate-700
const DISTRICT_LABEL_TEXT = '#1e293b' // slate-800
const HALO = '#ffffff'
const BG = '#f8fafc' // slate-50 亮底

// 边语义配色（移植 colors.ts）。
const EDGE_CALL = '#12b886'
const EDGE_TYPE = '#8b5cf6'
const EDGE_DATA = '#3b82f6'
const EDGE_CTRL = '#d97706'
const EDGE_STRUCT = '#94a3b8'
const EDGE_OTHER = '#cbd5e1'
const EDGE_TRUNK = '#94a3b8' // 跨社区干道
// 干道（高速）专用路色：中性 slate，读作"道路"而非语义边（高速是聚合走廊，无单一语义类）。
const ROAD_HIGHWAY = '#475569' // slate-600
const ROAD_HIGHWAY_CASING = '#cbd5e1' // 高速描边（casing，地图高速观感）

// edgeColor：跨社区干道统一灰，否则按 semanticClass 着色。
function edgeColor(): ExpressionSpecification {
    return [
        'case',
        ['get', 'crossCommunity'],
        EDGE_TRUNK,
        [
            'match',
            ['get', 'semanticClass'],
            'call',
            EDGE_CALL,
            'type',
            EDGE_TYPE,
            'data_flow',
            EDGE_DATA,
            'control_flow',
            EDGE_CTRL,
            'structure',
            EDGE_STRUCT,
            'import',
            EDGE_STRUCT,
            EDGE_OTHER,
        ],
    ] as unknown as ExpressionSpecification
}

function interpZoom(z0: number, v0: number, z1: number, v1: number): ExpressionSpecification {
    return ['interpolate', ['linear'], ['zoom'], z0, v0, z1, v1] as unknown as ExpressionSpecification
}

// tierWidth：线宽随 zoom 插值，且每个 zoom 端点的宽度再随 widthTier（干道流量档 1..6）插值。
// 给干道"流量越大越粗 + 拉近越粗"的双重缩放（真地图高速观感）。
function tierWidth(
    z0: number,
    lo0: number,
    hi0: number,
    z1: number,
    lo1: number,
    hi1: number,
): ExpressionSpecification {
    const byTier = (lo: number, hi: number): unknown[] => [
        'interpolate',
        ['linear'],
        ['get', 'widthTier'],
        1,
        lo,
        6,
        hi,
    ]
    return [
        'interpolate',
        ['linear'],
        ['zoom'],
        z0,
        byTier(lo0, hi0),
        z1,
        byTier(lo1, hi1),
    ] as unknown as ExpressionSpecification
}

// glyphSize：符号徽章 icon-size = **全局统一**、只随 zoom（不按文件/不按 loc/不按类型）→ 全图任意位置
// 同一缩放下所有徽章一样大（用户硬要求：大小必须一致）。密集文件靠原生碰撞隐藏、拉近渐显，不靠缩小徽章。
// zoom 必须最外层（MapLibre 硬约束）。lo/hi = zStart 与 zStart+5 处的徽章尺寸。
function glyphSize(zStart: number, lo: number, hi: number): ExpressionSpecification {
    return [
        'interpolate', ['linear'], ['zoom'],
        zStart, lo,
        zStart + 5, hi,
    ] as unknown as ExpressionSpecification
}

// SYM_ICON_NAMES：每类元素的"量身 logo"图标名（运行时 map.addImage 注册，见 MapLibreView.registerKindIcons）。
export const SYM_ICON_NAMES = ['sym-func', 'sym-method', 'sym-struct', 'sym-interface', 'sym-type', 'sym-const', 'sym-var'] as const

// kindIconImage：symbolKind → 圆圈+字母徽章图标名（每类一个独特字母，对标 JetBrains/VS Code 符号体系）。
function kindIconImage(): ExpressionSpecification {
    return [
        'match',
        ['get', 'symbolKind'],
        'Function', 'sym-Function',
        'Method', 'sym-Method',
        'Class', 'sym-Class',
        'Struct', 'sym-Struct',
        'Interface', 'sym-Interface',
        'Enum', 'sym-Enum',
        ['NamedType', 'TypeAlias', 'Type'], 'sym-Type',
        'Constant', 'sym-Constant',
        'Variable', 'sym-Variable',
        'sym-default',
    ] as unknown as ExpressionSpecification
}

// roadFilter：kind==edge 且 roadClass==给定级别。
function roadFilter(roadClass: string): ExpressionSpecification {
    return [
        'all',
        ['==', ['get', 'kind'], 'edge'],
        ['==', ['get', 'roadClass'], roadClass],
    ] as unknown as ExpressionSpecification
}

// bundleFilter：楼内边捆绑段（kind==bundle，scope==intra）——文件街道网格路由 + 流量累加的
// 合并走廊（map_router.go）。取代「每两点一条独立直线」作楼内常显路网。
function bundleFilter(scope: string): ExpressionSpecification {
    return [
        'all',
        ['==', ['get', 'kind'], 'bundle'],
        ['==', ['get', 'scope'], scope],
    ] as unknown as ExpressionSpecification
}

export function symbolRevealFilter(capZoom?: number): ExpressionSpecification {
    // capZoom：显隐门槛钳制上限。后端 revealZoom 按邻距算（p90 可达 18+，fit≈4-5 时
    // 要滚十几档才见符号——「楼里空/稀疏」主因）。钳制后高 rank 仍提前渐显，
    // 全量符号最迟 capZoom 出现。
    const gate = (prop: string) => {
        const base = ['coalesce', ['get', prop], SYMBOL_SAFETY_MIN_ZOOM]
        return ['>=', ['zoom'], capZoom !== undefined ? ['min', base, capZoom] : base]
    }
    return ['all', gate('minSymbolZoom'), gate('revealZoom')] as unknown as ExpressionSpecification
}

export function symbolSafetyFilter(): ExpressionSpecification {
    return symbolRevealFilter()
}

function symbolPrioritySortKey(): ExpressionSpecification {
    return ['*', -1, ['coalesce', ['get', 'visibilityRank'], 0]] as unknown as ExpressionSpecification
}

// bundleLineWidth：捆绑段线宽。zoom 最外层（MapLibre 硬约束：zoom interpolate 不可嵌进 case/match），
// 每个 zoom 端点用**数据驱动** case——stub(卡片接入桩) 恒细梯级；街道段按 widthTier(flow) 拉 trunk/branch 对比。
// 强对比：flow1 发丝级（街道支线退为底纹）、flow18 主干粗（路网读出来）。
function bundleLineWidth(zRoom: number): ExpressionSpecification {
    const byTier = (lo: number, hi: number): unknown[] => [
        'interpolate', ['linear'], ['get', 'widthTier'], 1, lo, 6, hi,
    ]
    const atZoom = (stubW: number, lo: number, hi: number): unknown[] => [
        'case', ['==', ['get', 'stub'], true], stubW, byTier(lo, hi),
    ]
    return [
        'interpolate', ['linear'], ['zoom'],
        zRoom, atZoom(0.3, 0.3, 5.0),
        zRoom + 5, atZoom(0.8, 0.8, 14.0),
    ] as unknown as ExpressionSpecification
}

// bundleColor：捆绑段按主导关系类型分色（CALLS 青走线 / RETURNS 紫 / IMPLEMENTS 靛 / EMBEDS 天蓝）。
function bundleColor(): ExpressionSpecification {
    return [
        'match',
        ['get', 'domRel'],
        'CALLS', CALL_EDGE,
        'RETURNS', REL_EDGE_COLORS.RETURNS,
        'IMPLEMENTS', REL_EDGE_COLORS.IMPLEMENTS,
        'EMBEDS', REL_EDGE_COLORS.EMBEDS,
        REL_EDGE_COLORS.OTHER,
    ] as unknown as ExpressionSpecification
}

// REL_EDGE_COLORS：点击追踪（focus）时按关系类型分色（对标设计图带标签连线）。CALLS 再按方向分
// 入/出（蓝=调用方、橙=被调）；其余关系类型各一色。MapLibreView 据此构造 line-color case 表达式。
export const REL_EDGE_COLORS = {
    CALLS_IN: '#2563eb', // 入边/调用方（谁调它）蓝
    CALLS_OUT: '#ea580c', // 出边/被调（它调谁）橙
    RETURNS: '#8b5cf6', // 返回内部类型 紫
    IMPLEMENTS: '#6366f1', // 实现接口 靛
    EMBEDS: '#0ea5e9', // 内嵌类型 天蓝
    OTHER: '#94a3b8', // 兜底 灰
} as const

// 图例数据（前端 Legend 面板用）：关系边色（bundle 走廊）+ 节点类型描边色（卡片）。与样式表达式同源。
export const BUNDLE_LEGEND = [
    { label: '调用 calls', color: CALL_EDGE },
    { label: '返回类型 returns', color: REL_EDGE_COLORS.RETURNS },
    { label: '实现接口 implements', color: REL_EDGE_COLORS.IMPLEMENTS },
    { label: '内嵌 embeds', color: REL_EDGE_COLORS.EMBEDS },
] as const

// 符号徽章图例（圆圈+字母，对齐 registerKindIcons）。
export const KIND_LEGEND = [
    { label: '函数 Function', color: '#3b82f6', letter: 'F' },
    { label: '方法 Method', color: '#22c55e', letter: 'M' },
    { label: '类 Class', color: '#f59e0b', letter: 'C' },
    { label: '结构体 Struct', color: '#8b5cf6', letter: 'S' },
    { label: '接口 Interface', color: '#06b6d4', letter: 'I' },
    { label: '枚举 Enum', color: '#ec4899', letter: 'E' },
    { label: '类型 Type', color: '#8b5cf6', letter: 'T' },
    { label: '常量 Const', color: '#f59e0b', letter: 'K' },
    { label: '变量 Var', color: '#3b82f6', letter: 'V' },
] as const

// baseStyle：无底图（只渲我们的数据），仅亮色背景 + glyphs 源。source/layer 在加载后注入。
export function baseStyle(): StyleSpecification {
    return {
        version: 8,
        glyphs: GLYPHS_URL,
        sources: {},
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': BG } }],
    }
}

// buildLayers：按世界视图 zoom（worldZoom）相对设各层 minzoom，自适应任意项目规模。
// 拉远（≈wz）只见区填充/轮廓 + 包名；拉近渐显 边 → 楼 → 文件名（原生碰撞剔除）。
export function buildLayers(wz: number): LayerSpecification[] {
    const zStreet = wz + 1
    const zLocal = wz + 2
    const zBuilding = wz + 2
    const zLabel = wz + 2 // 文件名提前一档（可读性重做：标签密度上调）
    const zRoom = wz + 3 // 关系线（bundle）层：全图仅 ~3k 边、噪声可控，提前到中景即显（可读性重做）
    const zSym = wz + 3 // 符号图标徽章：拉进一两档就显（文件省铺满 → 不用钻很深就看到符号点）
    const eColor = edgeColor()
    // 区色直接取后端算好的包 hex（顶层目录色系）。filter/opacity 的高亮逻辑不变，只换填充/描边色源。
    const dColor = ['get', 'color'] as unknown as ExpressionSpecification
    return [
        {
            id: 'district-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'district'],
            paint: {
                'fill-color': dColor,
                // 区底色淡 tint；远视稍提以让包邻里读出（评审 P1：远视对比不足），拉进压淡让卡片/连线浮起。
                'fill-opacity': interpZoom(wz, 0.16, wz + 4, 0.06),
            },
        },
        {
            id: 'district-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'district'],
            layout: { 'line-join': 'round' },
            paint: {
                // 平滑海岸线描边：饱和包色 + 加粗，让色域清晰围合。
                'line-color': dColor,
                'line-width': interpZoom(wz, 2.2, wz + 5, 6.0),
                'line-opacity': 0.8,
            },
        },
        // 选中包高亮（点色块 → 整包所有岛屿一起亮 + 加粗海岸线；其余被压暗，见包散布=内聚信号）。
        // filter 默认不匹配，MapLibreView 点击时 setFilter 到该包 packageId。
        // 选中包高亮（两层差异化）：weak = 同包所有岛（中等亮）；strong = 点中的那座岛（更亮 + 更粗描边）。
        // 其余包被压暗 → 选中岛最亮、同包其它岛次之、无关包最淡，三档清晰可分。filter 由 MapLibreView 点击时设。
        {
            id: 'district-highlight-fill', // weak：同包所有岛（按 packageId）
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'packageId'], '__nosel__'],
            paint: { 'fill-color': dColor, 'fill-opacity': 0.3 },
        },
        {
            id: 'district-highlight-outline', // weak 描边
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'packageId'], '__nosel__'],
            layout: { 'line-join': 'round' },
            paint: { 'line-color': dColor, 'line-width': interpZoom(wz, 1.8, wz + 5, 3.5), 'line-opacity': 0.85 },
        },
        {
            id: 'district-sel-strong-fill', // strong：点中的那座岛（按 islandId），更亮
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'islandId'], '__nosel__'],
            paint: { 'fill-color': dColor, 'fill-opacity': 0.62 },
        },
        {
            id: 'district-sel-strong-outline', // strong 描边：更粗，醒目
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'islandId'], '__nosel__'],
            layout: { 'line-join': 'round' },
            paint: { 'line-color': dColor, 'line-width': interpZoom(wz, 3.0, wz + 5, 6.5), 'line-opacity': 1 },
        },
        // 路网（M3-B Gabriel 骨架走廊）：干道 highway 走平面骨架边、粗细∝累加流量、常显；
        // 街道 street 沿走廊汇入干道（bundling）；小路 local 区内最深显。
        // 画序：干道描边 → 干道 → 街道 → 小路（细路画在粗高速之上，见汇入；真地图观感）。绘于楼之下。
        {
            id: 'road-highway-casing',
            type: 'line',
            source: SOURCE_ID,
            filter: roadFilter('highway'),
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': ROAD_HIGHWAY_CASING,
                // 远视(territory 主导)细+淡，中景渐显当主干路，再深退场。territory 是地图主角，路不抢戏。
                'line-width': tierWidth(wz, 1.2, 3.0, wz + 6, 4.0, 12.0),
                'line-opacity': interpZoom(wz, 0.12, wz + 2.5, 0.5),
            },
        },
        {
            id: 'road-highway',
            type: 'line',
            source: SOURCE_ID,
            filter: roadFilter('highway'),
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': ROAD_HIGHWAY,
                'line-width': tierWidth(wz, 0.6, 2.0, wz + 6, 2.6, 11.0),
                'line-opacity': interpZoom(wz, 0.1, wz + 2.5, 0.5),
            },
        },
        {
            id: 'road-street',
            type: 'line',
            source: SOURCE_ID,
            filter: roadFilter('street'),
            minzoom: zStreet,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': eColor,
                'line-width': interpZoom(zStreet, 0.4, wz + 6, 1.8),
                // 街道是跨包(跨文件)连接：中景实；拉进房间层(zRoom)前**快速退场**，把舞台让给楼内 bundle
                // （否则跨文件边在单楼视野里成"穿卡片对角线"噪声——cross 边捆绑是下一步）。
                'line-opacity': interpZoom(zStreet, 0.55, wz + 4.5, 0.04),
            },
        },
        {
            // 文件↔文件方向（Codex P0 #2）：街道(跨包文件调用)中点一个方向箭头，不点也读得出"谁调谁"。
            id: 'road-street-arrow',
            type: 'symbol',
            source: SOURCE_ID,
            filter: roadFilter('street'),
            minzoom: zStreet + 1,
            layout: {
                'symbol-placement': 'line-center',
                'text-field': '→',
                'text-font': [FONT],
                'text-size': interpZoom(zStreet + 1, 10, wz + 6, 16),
                'text-keep-upright': false,
                'text-allow-overlap': false,
                'text-rotation-alignment': 'map',
            },
            paint: {
                'text-color': eColor,
                'text-halo-color': HALO,
                'text-halo-width': 1,
                'text-opacity': interpZoom(zStreet + 1, 0.5, wz + 4.5, 0.0),
            },
        },
        {
            id: 'road-local',
            type: 'line',
            source: SOURCE_ID,
            filter: roadFilter('local'),
            minzoom: zLocal,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': eColor,
                'line-width': interpZoom(zLocal, 0.3, wz + 6, 1.2),
                // 小路是包内**文件↔文件**路：中景显；进房间层(zRoom)前退场，让楼内 bundle 当深层主角
                // （cross/同包跨文件边在单楼视野同为穿卡片对角线噪声，统一在 zRoom 前淡出）。
                'line-opacity': interpZoom(zLocal, 0.45, wz + 4.5, 0.06),
            },
        },
        // 文件子色块（省）：在包国地盘内，文件 = 子色块。淡白填充让文件比包底色亮一点（省界可辨），
        // 同包同色靠省界(描边)分。中景渐显（zBuilding）。符号色块由同一网格细分而来 → 严丝合缝填满本文件。
        {
            id: 'building-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'building'],
            minzoom: zBuilding,
            paint: { 'fill-color': CARD_FILL, 'fill-opacity': interpZoom(zBuilding, 0.12, zBuilding + 3, 0.45) },
        },
        {
            id: 'building-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'building'],
            minzoom: zBuilding,
            layout: { 'line-join': 'round' },
            paint: {
                // 省界（文件边界）：深中性描边（slate-600，更清晰），把包地盘分成文件子色块。再加粗 + 更早到满不透明，
                // 让"色块内部的文件边界"一眼可辨（用户反馈：内部边界不清、整体乱）。包界(district-outline)更粗更深 → 层级分明。
                'line-color': '#475569',
                'line-width': interpZoom(zBuilding, 0.75, zBuilding + 5, 1.8),
                'line-opacity': interpZoom(zBuilding, 0.8, zBuilding + 2, 1.0),
            },
        },
        // 选中符号所在文件高亮（问题 3a）：点徽章 → 该文件色块琥珀提亮填充（描边在最上层另画，见 building-focus-outline）。
        // filter 默认不匹配，MapLibreView 点击时 setFilter 到该 fileId。置于 building-fill 之上、连线/徽章之下作底色。
        {
            id: 'building-focus-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], '__nofocus__'],
            paint: { 'fill-color': '#fbbf24', 'fill-opacity': 0.18 },
        },
        // 符号/容器不再画色块（色块仅到文件层级）——改用 symbol 层的"圆圈+字母徽章"点（见下方）。
        // 这一改去掉了符号级 + 容器级的全部多边形与边界线（杂乱根源），并大幅降低 geojson 体积。
        // 跨文件边捆绑（scope=cross）：符号→符号沿 backbone 走廊路由 + 逐段流量累加（map_router.go），
        // 共享走廊合并成粗街道——全图连成路网（取代旧 road-call-cross 的 838 条毛线/淡背景，relEdge 保留供 focus）。
        // LOD：M3 文件路（street/local）在 zRoom 前淡出后，cross bundle 接管房间层的跨楼连接（近楼发散、走廊汇聚）。
        // 画在 intra 之下：深缩放时楼内街道在上（局部细节），跨楼走廊作全局上下文。
        {
            id: 'road-bundle-cross-casing',
            type: 'line',
            source: SOURCE_ID,
            filter: bundleFilter('cross'),
            minzoom: zRoom,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': '#ffffff',
                'line-width': ['+', bundleLineWidth(zRoom), 2.2] as unknown as ExpressionSpecification,
                'line-opacity': 0.55,
            },
        },
        {
            id: 'road-bundle-cross',
            type: 'line',
            source: SOURCE_ID,
            filter: bundleFilter('cross'),
            minzoom: wz + 4,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                // 跨包走廊 = 架构耦合信号：虚线 + 语义色更醒目。
                'line-dasharray': [2.4, 1.6],
                'line-color': bundleColor(),
                'line-width': bundleLineWidth(zRoom), // cross 段 stub=false → 全按 flow（fan 腿细/gate 走廊粗）
                'line-opacity': interpZoom(wz + 4, 0.0, zRoom + 0.5, 0.62),
            },
        },
        {
            id: 'road-bundle-cross-arrow',
            type: 'symbol',
            source: SOURCE_ID,
            filter: [
                'all',
                ['==', ['get', 'kind'], 'bundle'],
                ['==', ['get', 'scope'], 'cross'],
                ['>=', ['get', 'flow'], 2],
                ['!=', ['get', 'dir'], 0],
            ] as unknown as ExpressionSpecification,
            minzoom: zRoom,
            layout: {
                'symbol-placement': 'line-center',
                'text-field': '→',
                'text-font': [FONT],
                'text-size': interpZoom(zRoom, 14, zRoom + 4, 22),
                'text-keep-upright': false,
                'text-allow-overlap': false,
                'text-rotation-alignment': 'map',
            },
            paint: {
                'text-color': bundleColor(),
                'text-halo-color': HALO,
                'text-halo-width': 1.6,
                'text-opacity': interpZoom(zRoom, 0.6, zRoom + 2, 0.9),
            },
        },
        // 楼内边捆绑（scope=intra）：文件街道网格路由 + 流量累加的合并走廊（map_router.go）。取代
        // 「每两点一条独立直线」作楼内常显路网——共享段越粗、按主导关系分色，深缩放(zRoom)才显（LOD）。
        // road-call(每边 intra 直线)已降为 focus-only（下方）：常显由 bundle 承担、click-to-trace 仍用 relEdge。
        {
            // 白色 casing：提对比让语义色走廊从底图浮出（连线可读性五件套）。
            id: 'road-bundle-intra-casing',
            type: 'line',
            source: SOURCE_ID,
            filter: bundleFilter('intra'),
            minzoom: zRoom,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': '#ffffff',
                'line-width': ['+', bundleLineWidth(zRoom), 2.2] as unknown as ExpressionSpecification,
                'line-opacity': 0.55,
            },
        },
        {
            id: 'road-bundle-intra',
            type: 'line',
            source: SOURCE_ID,
            filter: bundleFilter('intra'),
            minzoom: zRoom,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': bundleColor(),
                // stub（卡片接入桩）vs 街道分流（评审 P1 根因 + 纠错）：stub → **恒细梯级**（不随 flow 变粗，否则糊成
                // 均质密网）；信道街道段（横向 + 纵向调用链 trunk）→ 按 flow 加宽，强 trunk/branch 对比让"路网"读出来。
                // **zoom 必须最外层**（MapLibre 不许 zoom interpolate 嵌进 case）：外 interpolate(zoom)、每个 zoom 端
                // 用数据驱动 case(stub ? 恒细 : byTier(widthTier)) —— 这是之前 case 套 tierWidth 致整层不渲的根因解。
                'line-width': bundleLineWidth(zRoom),
                'line-opacity': interpZoom(zRoom, 0.82, zRoom + 1, 0.95),
            },
        },
        {
            // 主干流向箭头：仅干流（flow>=2 且有净方向）画 →，避免每段都堆箭头。几何已按净方向定向。
            id: 'road-bundle-intra-arrow',
            type: 'symbol',
            source: SOURCE_ID,
            filter: [
                'all',
                ['==', ['get', 'kind'], 'bundle'],
                ['==', ['get', 'scope'], 'intra'],
                ['>=', ['get', 'flow'], 2],
                ['!=', ['get', 'dir'], 0],
            ] as unknown as ExpressionSpecification,
            minzoom: zRoom + 0.5,
            layout: {
                'symbol-placement': 'line-center',
                'text-field': '→',
                'text-font': [FONT],
                'text-size': interpZoom(zRoom + 0.5, 16, zRoom + 4, 26),
                'text-keep-upright': false,
                'text-allow-overlap': false,
                'text-rotation-alignment': 'map',
            },
            paint: {
                'text-color': bundleColor(),
                // 白 halo 衬底让箭头在密街上突出（评审建议：不降 flow>=2 门槛免堆叠，靠衬底突出）。
                'text-halo-color': HALO,
                'text-halo-width': 1.8,
                'text-opacity': interpZoom(zRoom + 0.5, 0.7, zRoom + 2, 0.95),
            },
        },
        // 点击态道路高亮（ADR 0024）：不另画 focus 连线，只在既有 bundle RoadSegment 上叠加高亮。
        // filter 默认不匹配，MapLibreView 点击 symbol/file/package 后按 roadSegmentId 设 filter。
        {
            id: 'road-bundle-highlight-casing',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'roadSegmentId'], '__nofocus__'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': '#fef3c7',
                'line-width': interpZoom(zRoom, 5.5, zRoom + 4, 24),
                'line-opacity': 0.9,
            },
        },
        {
            id: 'road-bundle-highlight',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'roadSegmentId'], '__nofocus__'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': bundleColor(),
                'line-width': bundleLineWidth(zRoom),
                'line-opacity': 1,
            },
        },
        {
            id: 'road-bundle-highlight-arrow',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'roadSegmentId'], '__nofocus__'],
            minzoom: zRoom,
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 360,
                'text-field': '→',
                'text-font': [FONT],
                'text-size': interpZoom(zRoom, 10, zRoom + 4, 15),
                'text-keep-upright': false,
                'text-allow-overlap': false,
                'text-rotation-alignment': 'map',
            },
            paint: {
                'text-color': bundleColor(),
                'text-halo-color': HALO,
                'text-halo-width': 1.2,
                'text-opacity': 0.72,
            },
        },
        {
            id: 'building-label',
            type: 'symbol',
            source: SOURCE_ID,
            // 文件名标在子色块内部的专用点；且仅当该省宽到能容下文件名才显（zoom>=minLabelZoom，防横跨多省）。
            filter: [
                'all',
                ['==', ['get', 'kind'], 'buildingLabel'],
                ['>=', ['zoom'], ['coalesce', ['get', 'minLabelZoom'], 0]],
            ] as unknown as ExpressionSpecification,
            minzoom: zLabel,

            layout: {
                // 文件名 = 贴边"长方形彩色色块"(chip)：圆角 chip(label-chip SDF，icon-text-fit 随文字撑成长条) + 白粗字
                // → 明显易辨、每块明确标出文件名。chip 色 = 该文件区域色(icon-color=['get','color'])；锚点 top → 贴文件色块上边缘内侧。
                'icon-image': 'label-chip',
                'icon-text-fit': 'both',
                'icon-text-fit-padding': [2.5, 10, 2.5, 10], // 横向多留白 → 更像贴边长色条
                'icon-anchor': 'top',
                'icon-allow-overlap': false,
                'icon-optional': false,
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(zLabel, 10.5, wz + 7, 15),
                'text-anchor': 'top',
                'text-allow-overlap': false, // 原生标签碰撞：文件名不打架
                'text-padding': 2,
                'text-max-width': 14,
                'symbol-sort-key': ['*', -1, ['get', 'areaTier']] as unknown as ExpressionSpecification,
            },
            paint: {
                'icon-color': ['get', 'color'] as unknown as ExpressionSpecification, // chip 底色 = 文件区域色
                'text-color': '#ffffff', // 白字（彩色 chip 上清晰）
                'text-halo-color': 'rgba(15,23,42,0.35)', // 浅色 chip 上也读得出
                'text-halo-width': 1,
            },
        },
        {
            // 稳定符号本体：只画圆圈+字母徽章，不带完整名称，不进入 collision 生命周期。
            // 密度由后端 revealZoom 管理；一旦出现，继续放大不得被 placement 剔除。
            id: SYMBOL_CORE_LAYER_ID,
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['all', ['==', ['get', 'kind'], 'symbol'], symbolRevealFilter(zSym + 2)] as unknown as ExpressionSpecification,
            minzoom: zSym,
            layout: {
                'icon-image': kindIconImage(),
                'icon-size': glyphSize(zSym, 1.1, 2.8),
                'icon-anchor': 'center',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-optional': false,
                'symbol-sort-key': symbolPrioritySortKey(),
            },
        },
        {
            // 符号名称标签：完整名称是辅助信息，可被 MapLibre collision 隐藏；不参与点击/hover 等业务命中。
            id: SYMBOL_LABEL_LAYER_ID,
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['all', ['==', ['get', 'kind'], 'symbol'], symbolRevealFilter(zSym + 2)] as unknown as ExpressionSpecification,
            minzoom: zSym + 1,
            layout: {
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(zSym + 1, 10, zSym + 5, 14),
                'text-anchor': 'top',
                'text-offset': [0, 1.5], // 名字落在放大后的徽章下方（避免压住徽章）
                'text-allow-overlap': false,
                'text-ignore-placement': false,
                'text-padding': 1,
                'text-max-width': 10,
                'symbol-sort-key': symbolPrioritySortKey(),
            },
            paint: {
                'text-color': LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 1.2,
            },
        },
        {
            id: 'district-label',
            type: 'symbol',
            source: SOURCE_ID,
            // 仅当该岛宽到能容下包名才显（zoom>=minLabelZoom）→ 默认视图不再有长名横跨多小色块（用户困惑根因）。
            filter: [
                'all',
                ['==', ['get', 'kind'], 'districtLabel'],
                // 放宽一档：岛稍窄也显名（原阈值下全图只剩 2 个标签，可读性差的主因之一）。
                ['>=', ['zoom'], ['-', ['coalesce', ['get', 'minLabelZoom'], 0], 1]],
            ] as unknown as ExpressionSpecification,
            // 包名只服务远/中景定位；进入符号 LOD 后退场，避免和 symbol 徽章争同一个锚点。
            maxzoom: zSym,
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(Math.max(wz - 1, 0), 12, wz + 3, 18),
                'text-anchor': 'center', // 居中于岛内锚点（top-left+offset 会把文字推出岛外）
                'text-allow-overlap': false, // 区名走原生碰撞
                'text-padding': 2,
                'text-max-width': 16,
                // 每座岛一个标签：大岛(面积大)优先保留标签、小岛让位（碰撞剔除防刷屏）；标签锚点已强制落岛内。
                'symbol-sort-key': ['*', -1, ['get', 'labelArea']] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': DISTRICT_LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 2,
            },
        },
        // ── 聚焦关系网（问题 3b）：点击/右键符号 → MapLibreView 按 relEdge 路由折线在 FOCUS_SOURCE 织成
        // 沿街道走廊带拐弯的曲线（首尾两点吸附到两徽章中心 → 端点明确插在徽章上），无路由几何兜底为二次贝塞尔弧线。
        // + 高亮选中徽章/邻居/所在文件，其余背景压暗降噪。清晰的 node-edge-node 网络。
        {
            id: 'focus-edge-line',
            type: 'line',
            source: FOCUS_SOURCE, // 只含聚焦边（清除时置空）→ 无需 filter；颜色 per-feature（按关系类型/方向，客户端写入）。
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': ['get', 'color'] as unknown as ExpressionSpecification,
                'line-width': interpZoom(0, 2.2, 22, 5.5),
                'line-opacity': 0.95,
            },
        },
        {
            // 遗留 focus source 的方向提示保持轻量；产品点击态已改为上方 RoadSegment 高亮。
            id: 'focus-edge-arrow',
            type: 'symbol',
            source: FOCUS_SOURCE,
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 10000,
                'text-field': '→',
                'text-font': [FONT],
                'text-size': interpZoom(0, 10, 22, 16),
                'text-keep-upright': false,
                'text-allow-overlap': false,
                'text-rotation-alignment': 'map',
            },
            paint: {
                'text-color': ['get', 'color'] as unknown as ExpressionSpecification,
                'text-halo-color': HALO,
                'text-halo-width': 1.4,
            },
        },
        // 选中文件色块亮边（问题 3a）：醒目琥珀粗描边围住选中符号所在文件，置于连线之上让"它在这个文件"一眼可见。
        // filter 默认不匹配，MapLibreView 点击时 setFilter 到该 fileId。
        {
            id: 'building-focus-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], '__nofocus__'],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': FOCUS_EDGE, 'line-width': interpZoom(0, 2.5, 22, 6), 'line-opacity': 0.95 },
        },
        // 焦点符号光环（问题 3a）：选中符号 + 一跳邻居徽章加描边光环（circle）。选中=琥珀大环、邻居=蓝小环
        // （circle-radius / circle-stroke-color 的 case-on-symbolId 由 MapLibreView 点击时设）。filter 默认不匹配。
        {
            id: 'symbol-focus-ring',
            type: 'circle',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            paint: {
                'circle-radius': interpZoom(0, 9, 22, 26),
                'circle-color': 'rgba(0,0,0,0)',
                'circle-stroke-color': FOCUS_EDGE,
                'circle-stroke-width': 3,
                'circle-stroke-opacity': 0.95,
            },
        },
        // 焦点徽章重绘（问题 3a）：选中 + 邻居徽章 allow-overlap 重画在最顶（基底 symbol 被压暗/碰撞剔除也始终亮）。
        {
            id: 'symbol-focus-icon',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            layout: {
                'icon-image': kindIconImage(),
                'icon-size': glyphSize(zSym, 0.85, 2.6),
                'icon-anchor': 'center',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
            },
        },
        // 焦点符号名（问题 3a/3b）：选中 + 邻居名 at-any-zoom 强制可读（选中名橙、邻居深灰，case 由 MapLibreView 设）。
        {
            id: 'symbol-focus-label',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            layout: {
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(0, 11, 22, 15),
                'text-anchor': 'top',
                'text-offset': [0, 1.7],
                'text-allow-overlap': true,
                'text-max-width': 14,
            },
            paint: {
                'text-color': DISTRICT_LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 2.4,
            },
        },
    ]
}
