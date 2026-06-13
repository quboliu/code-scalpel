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

// ── 调色板（移植自旧 deck.gl colors.ts 的 10 档容器色，与后端 colorIndex 对齐）─────
// 饱和色用作描边/标签；区填充用同色低不透明度 → 淡 tint。
const DISTRICT_COLORS = [
    '#3b82f6', // blue  (api)
    '#22c55e', // green (graph)
    '#f97316', // orange(web)
    '#64748b', // slate (agent)
    '#8b5cf6', // violet
    '#06b6d4', // cyan
    '#f43f5e', // rose
    '#84cc16', // lime
    '#ca8a04', // amber
    '#6366f1', // indigo
]

// 楼（文件卡片）。
const CARD_FILL = '#ffffff'
const CARD_BORDER = '#e2e8f0' // slate-200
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

// districtColor：colorIndex → 调色板色（match 表达式）。
function districtColor(): ExpressionSpecification {
    const expr: unknown[] = ['match', ['get', 'colorIndex']]
    DISTRICT_COLORS.forEach((c, i) => {
        expr.push(i, c)
    })
    expr.push(DISTRICT_COLORS[0]) // fallback
    return expr as unknown as ExpressionSpecification
}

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
    const zEdge = wz + 1
    const zBuilding = wz + 2
    const zLabel = wz + 3
    const dColor = districtColor()
    return [
        {
            id: 'district-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'district'],
            paint: {
                'fill-color': dColor,
                'fill-opacity': interpZoom(wz, 0.16, wz + 4, 0.08),
            },
        },
        {
            id: 'district-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'district'],
            paint: {
                'line-color': dColor,
                'line-width': interpZoom(wz, 0.8, wz + 5, 2.2),
                'line-opacity': 0.55,
            },
        },
        {
            id: 'edge',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'edge'],
            minzoom: zEdge,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': edgeColor(),
                'line-width': interpZoom(zEdge, 0.4, wz + 6, 1.6),
                'line-opacity': 0.5,
            },
        },
        {
            id: 'building-fill',
            type: 'fill',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'building'],
            minzoom: zBuilding,
            paint: { 'fill-color': CARD_FILL, 'fill-opacity': 0.96 },
        },
        {
            id: 'building-outline',
            type: 'line',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'building'],
            minzoom: zBuilding,
            paint: {
                'line-color': CARD_BORDER,
                'line-width': interpZoom(zBuilding, 0.3, 22, 1.2),
            },
        },
        {
            id: 'building-label',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'building'],
            minzoom: zLabel,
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
            id: 'district-label',
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['==', ['get', 'kind'], 'districtLabel'],
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT_BOLD],
                'text-size': interpZoom(Math.max(wz - 1, 0), 11, wz + 3, 17),
                'text-anchor': 'top-left',
                'text-offset': [0.3, 0.3],
                'text-allow-overlap': false, // 区名也走原生碰撞
                'text-padding': 2,
                'text-max-width': 16,
            },
            paint: {
                'text-color': DISTRICT_LABEL_TEXT,
                'text-halo-color': HALO,
                'text-halo-width': 2,
            },
        },
    ]
}
