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

// roomColor：房间卡片底色——近白 + 极淡类型 tint（Codex #1：白卡片+类型小信号，非整块大色块）。
function roomColor(): ExpressionSpecification {
    return [
        'match',
        ['get', 'symbolKind'],
        'Function', '#f4f8ff', // 极淡蓝
        'Method', '#f2fcf7', // 极淡绿
        ['Struct', 'Class', 'Interface', 'NamedType', 'TypeAlias', 'Enum'], '#f8f5ff', // 极淡紫
        ['Constant', 'Variable'], '#fffcf2', // 极淡琥珀
        '#fbfcfe',
    ] as unknown as ExpressionSpecification
}

// roomBorderColor：房间卡片描边——按类型用饱和色（500 档）。白卡片靠彩色描边读出类型（对标设计图）。
function roomBorderColor(): ExpressionSpecification {
    return [
        'match',
        ['get', 'symbolKind'],
        'Function', '#3b82f6', // blue-500
        'Method', '#22c55e', // green-500
        ['Struct', 'Class', 'Interface', 'NamedType', 'TypeAlias', 'Enum'], '#8b5cf6', // violet-500
        ['Constant', 'Variable'], '#f59e0b', // amber-500
        '#94a3b8', // slate-400 兜底
    ] as unknown as ExpressionSpecification
}

// SYM_ICON_NAMES：每类元素的"量身 logo"图标名（运行时 map.addImage 注册，见 MapLibreView.registerKindIcons）。
export const SYM_ICON_NAMES = ['sym-func', 'sym-method', 'sym-struct', 'sym-interface', 'sym-type', 'sym-const', 'sym-var'] as const

// kindIconImage：symbolKind → 图标名（按类元素挑形状 logo；类型归并到少数几个）。
function kindIconImage(): ExpressionSpecification {
    return [
        'match',
        ['get', 'symbolKind'],
        'Function', 'sym-func',
        'Method', 'sym-method',
        ['Struct', 'Class'], 'sym-struct',
        'Interface', 'sym-interface',
        ['Enum', 'NamedType', 'TypeAlias'], 'sym-type',
        'Constant', 'sym-const',
        'Variable', 'sym-var',
        'sym-func',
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

export const KIND_LEGEND = [
    { label: '函数 Function', color: '#3b82f6' },
    { label: '方法 Method', color: '#22c55e' },
    { label: '类型 Type/Struct/Interface', color: '#8b5cf6' },
    { label: '常量/变量 Const/Var', color: '#f59e0b' },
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
    const zLabel = wz + 3
    const zRoom = wz + 5 // 关系线（bundle）层：深景才显（噪声大、留深，下一轮再收拾）
    const zSym = wz + 3 // 符号/容器平滑色块：拉进一两档就显（铺满文件省、块大 → 不用钻很深就看到符号）
    const zContainer = zSym // 类/结构体平滑区与成员同档现身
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
                'line-width': interpZoom(wz, 1.2, wz + 5, 3.0),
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
                // 省界：中性描边（slate-500，比原 400 深一档更清晰），把包地盘分成文件子色块。加粗 + 提不透明度，
                // 让"色块内部的文件块边界"看得清（用户反馈：再清晰粗一点）。
                'line-color': '#64748b',
                'line-width': interpZoom(zBuilding, 0.9, zBuilding + 5, 3.0),
                'line-opacity': interpZoom(zBuilding, 0.65, zBuilding + 3, 0.95),
            },
        },
        // 容器楼（类/结构体/接口/枚举，含成员）：画在房间之下 → 方法卡片叠在"楼"上（楼=类、房间=方法）。
        // 比文件省早一档（zContainer）现身：先见类楼，拉近见楼内方法。type 色描边（楼墙），淡填充。
        {
            id: 'container-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'container'],
            minzoom: zContainer,
            paint: { 'fill-color': roomColor(), 'fill-opacity': interpZoom(zContainer, 0.1, zContainer + 2, 0.32) },
        },
        {
            id: 'container-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'container'],
            minzoom: zContainer,
            layout: { 'line-join': 'round' },
            paint: {
                // "楼墙"：type 色（结构体/类/接口=紫系）+ 比房间更粗，框出类的地盘。
                'line-color': roomBorderColor(),
                'line-width': interpZoom(zContainer, 1.4, zContainer + 5, 3.6),
                'line-opacity': 0.92,
            },
        },
        // z3 房间（A1）：楼内函数房间，深缩放才显（LOD），面积∝LOC，按符号类型淡彩。
        {
            id: 'room-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'room'],
            minzoom: zSym,
            paint: { 'fill-color': roomColor(), 'fill-opacity': interpZoom(zSym, 0.55, zSym + 2, 0.92) },
        },
        {
            id: 'room-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'room'],
            minzoom: zSym,
            layout: { 'line-join': 'round' },
            paint: {
                // 符号平滑色块的"省界"：kind 彩描边（读类型），圆角 join。
                'line-color': roomBorderColor(),
                'line-width': interpZoom(zSym, 0.6, zSym + 5, 2.4),
                'line-opacity': 0.85,
            },
        },
        // 跨文件边捆绑（scope=cross）：符号→符号沿 backbone 走廊路由 + 逐段流量累加（map_router.go），
        // 共享走廊合并成粗街道——全图连成路网（取代旧 road-call-cross 的 838 条毛线/淡背景，relEdge 保留供 focus）。
        // LOD：M3 文件路（street/local）在 zRoom 前淡出后，cross bundle 接管房间层的跨楼连接（近楼发散、走廊汇聚）。
        // 画在 intra 之下：深缩放时楼内街道在上（局部细节），跨楼走廊作全局上下文。
        {
            id: 'road-bundle-cross',
            type: 'line',
            source: SOURCE_ID,
            filter: bundleFilter('cross'),
            minzoom: wz + 4,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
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
        // road-call（每边 intra 直线）：降为 focus-only（default filter 不匹配，click-to-trace 时由
        // MapLibreView 设到调用链）。常显已由 road-bundle-intra 取代，per-edge relEdge 几何保留供 focus。
        {
            id: 'road-call',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], '__nofocus__'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': CALL_EDGE,
                'line-width': interpZoom(zRoom, 0.4, zRoom + 5, 1.6),
                'line-opacity': interpZoom(zRoom, 0.3, zRoom + 1, 0.75),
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
            maxzoom: zSym + 1.5, // 符号名接管后隐去文件名（避免文件名压在符号名上）

            layout: {
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': interpZoom(zLabel, 9, wz + 7, 13),
                'text-allow-overlap': false, // 原生标签碰撞：文件名不打架
                'text-padding': 2,
                'text-max-width': 12,
                'symbol-sort-key': ['*', -1, ['get', 'areaTier']] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 1.2,
            },
        },
        {
            // 容器楼标题（类/结构体名）：落"楼"顶标题条（后端 containerLabel 点），type 紫、加粗，不压成员卡片。
            id: 'container-label',
            type: 'symbol',
            source: SOURCE_ID,
            // 类楼够宽才显类名（minLabelZoom 门，杜绝缩小视图一堆类名互挤）。
            filter: [
                'all',
                ['==', ['get', 'kind'], 'containerLabel'],
                ['>=', ['zoom'], ['coalesce', ['get', 'minLabelZoom'], 0]],
            ] as unknown as ExpressionSpecification,
            minzoom: zContainer,
            layout: {
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(zContainer, 10, zRoom + 3, 15),
                'text-anchor': 'top', // 锚点在标题条顶、文字向下排，落在楼内不溢出
                'text-offset': [0, 0.1],
                'text-allow-overlap': false,
                'text-padding': 1,
                'text-max-width': 12,
                // 成员多的类优先显名（god object 先冒头）。
                'symbol-sort-key': ['*', -1, ['get', 'memberCount']] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': '#6d28d9', // violet-700（类型色，醒目）
                'text-halo-color': HALO,
                'text-halo-width': 2,
            },
        },
        {
            id: 'room-label',
            type: 'symbol',
            source: SOURCE_ID,
            // 画在**标签点**（kind==roomLabel）而非 room 多边形：大卡片多边形跨多瓦片会被每瓦片各放一次
            // 质心标签 → 同名重复（已实测 z16 同一符号渲 6 次）。点不跨瓦片 → 一卡一名。
            filter: ['==', ['get', 'kind'], 'roomLabel'] as unknown as ExpressionSpecification,
            minzoom: zSym,
            layout: {
                // kind 图标 logo（运行时注册的 sym-* 图）+ 名字（单行，类型已由图标表达，去掉副标题更清爽）。
                'icon-image': kindIconImage(),
                'icon-size': interpZoom(zSym, 0.5, zSym + 4, 0.95),
                'icon-anchor': 'center',
                'icon-allow-overlap': false,
                'icon-optional': true, // 图标缺失（未注册）不致整标签消失
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(zSym, 8, zSym + 4, 13),
                'text-anchor': 'top',
                'text-offset': [0, 0.7], // 名字落在图标下方
                'text-allow-overlap': false, // 房间名走原生碰撞
                'text-padding': 1,
                'text-max-width': 10,
                // 大房间（LOC 多）优先显名（中 zoom 只显重要节点，深 zoom 渐显更多）。
                'symbol-sort-key': ['*', -1, ['get', 'loc']] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 1.1,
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
                ['>=', ['zoom'], ['coalesce', ['get', 'minLabelZoom'], 0]],
            ] as unknown as ExpressionSpecification,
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
        // ── 点击追踪高亮（round-3）：默认 filter 匹配空，MapLibreView 在点击函数时 setFilter 到
        // 该函数的调用链（入边/出边，含跨文件）。橙色醒目、置于最顶、低 minzoom（点了任何缩放都看得见链）。
        {
            id: 'road-call-focus',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], '__nofocus__'],
            // 无 minzoom：聚焦是显式点击，链路在任意缩放都要可见（hub 的链跨全图，fitBounds 会到很低 zoom）。
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': FOCUS_EDGE, 'line-width': interpZoom(0, 1.0, 22, 3.4), 'line-opacity': 0.95 },
        },
        {
            id: 'road-call-focus-arrow',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], '__nofocus__'],
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 80,
                'text-field': '→',
                'text-font': [FONT],
                'text-size': interpZoom(0, 11, 22, 22),
                'text-keep-upright': false,
                'text-allow-overlap': true,
                'text-rotation-alignment': 'map',
            },
            paint: { 'text-color': FOCUS_EDGE, 'text-halo-color': HALO, 'text-halo-width': 1.4 },
        },
        // 焦点节点卡片底（Codex P1：焦点子图是真卡片不是空心框）。基底 room-fill 被压暗时，焦点节点
        // 仍以类型底色实填——源+一跳邻居都填。minzoom 0 任意缩放可见。filter 由 MapLibreView 设。
        {
            id: 'room-focus-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            paint: { 'fill-color': roomColor(), 'fill-opacity': 0.95 },
        },
        {
            id: 'room-focus-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            layout: { 'line-join': 'round' },
            paint: { 'line-color': roomBorderColor(), 'line-width': 1.8, 'line-opacity': 0.95 }, // 连通节点：类型彩描边
        },
        {
            id: 'room-focus-source',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            paint: { 'line-color': FOCUS_EDGE, 'line-width': 3.4, 'line-opacity': 1 }, // 点击的源函数：醒目粗描边
        },
        // 焦点子图标签（Codex P1：聚焦时源+一跳邻居的名字 at-any-zoom 强制可读）。无 minzoom、
        // allow-overlap=true：缩放退远到看全 trace 时，参与节点的名字也不消失（解"卡片消失只剩浮线"）。
        // 字底加白底胶囊感（halo 粗）；置于最顶。filter 由 MapLibreView 动态设为焦点节点集合。
        {
            id: 'room-focus-label',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'symbolId'], '__nofocus__'],
            layout: {
                'text-field': ['get', 'name'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': 12,
                'text-allow-overlap': true,
                'text-max-width': 14,
            },
            paint: {
                // 默认深灰；源节点名由 MapLibreView 动态设为橙(case on symId)。白色粗 halo 当卡片底。
                'text-color': DISTRICT_LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 2.4,
            },
        },
    ]
}
