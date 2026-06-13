// 地图调色板（R3，集中管理）。亮调基底，对标 Vercel/Stripe 亮模式 + 用户参考图
// （图谱可视化设计探索/图样式/map*.png 的「建筑蓝图」风：淡色容器 + 白卡片 + teal 边 + 琥珀高亮）。
// deck.gl 颜色为 [r,g,b,a]（0–255）。黑色只上组件不上底，故无暗底。

export type RGBA = [number, number, number, number]

// ── 容器（社区/包）淡色 tint ─────────────────────────────────────────────
// 每项 = { fill: 容器底色（极淡）, accent: tab 边框 / 图标强调色 }。
// 对齐参考图 api蓝 / agent灰 / graph绿 / web橙，并补足区分用的低饱和亮色。
export interface ContainerTint {
    fill: RGBA
    accent: RGBA
}

const CONTAINER_PALETTE: ContainerTint[] = [
    { fill: [239, 246, 255, 255], accent: [59, 130, 246, 255] },  // blue  (api)
    { fill: [240, 253, 244, 255], accent: [34, 197, 94, 255] },   // green (graph)
    { fill: [255, 247, 237, 255], accent: [249, 115, 22, 255] },  // orange(web)
    { fill: [248, 250, 252, 255], accent: [100, 116, 139, 255] }, // slate (agent)
    { fill: [245, 243, 255, 255], accent: [139, 92, 246, 255] },  // violet
    { fill: [236, 254, 255, 255], accent: [6, 182, 212, 255] },   // cyan
    { fill: [255, 241, 242, 255], accent: [244, 63, 94, 255] },   // rose
    { fill: [247, 254, 231, 255], accent: [132, 204, 22, 255] },  // lime
    { fill: [254, 252, 232, 255], accent: [202, 138, 4, 255] },   // amber
    { fill: [238, 242, 255, 255], accent: [99, 102, 241, 255] },  // indigo
]

// ── 卡片（文件）─────────────────────────────────────────────────────────
export const CARD_FILL: RGBA = [255, 255, 255, 255]      // 纯白卡面
export const CARD_BORDER: RGBA = [226, 232, 240, 255]    // slate-200 细边
export const CARD_SHADOW: RGBA = [15, 23, 42, 28]        // slate-900 极淡投影
export const CARD_TITLE: RGBA = [15, 23, 42, 255]        // slate-900 粗体文件名
export const CARD_SUBTITLE: RGBA = [100, 116, 139, 255]  // slate-500 灰色副标题
export const CARD_BADGE: RGBA = [148, 163, 184, 255]     // slate-400 角标徽标

// ── 选中（琥珀）─────────────────────────────────────────────────────────
export const HIGHLIGHT: RGBA = [245, 158, 11, 255]       // amber-500 描边 #f59e0b
export const HIGHLIGHT_FILL: RGBA = [254, 243, 199, 255] // amber-100 选中淡填充

// ── 容器 tab ───────────────────────────────────────────────────────────
export const TAB_BG: RGBA = [255, 255, 255, 240]         // tab 白底
export const TAB_TEXT: RGBA = [51, 65, 85, 255]          // slate-700 tab 文字

// ── 边语义配色 ───────────────────────────────────────────────────────────
const EDGE_TEAL: RGBA = [18, 184, 134, 255]    // #12B886 call（主导）
const EDGE_VIOLET: RGBA = [139, 92, 246, 255]  // type / implements（虚线）
const EDGE_BLUE: RGBA = [59, 130, 246, 255]    // data_flow
const EDGE_AMBER: RGBA = [217, 119, 6, 255]    // control_flow
const EDGE_SLATE: RGBA = [148, 163, 184, 255]  // structure / import / 干道
const EDGE_GRAY: RGBA = [203, 213, 225, 255]   // other

// 干道（跨社区聚合边）：灰、半透，区别于区内彩色街道。
export const TRUNK_COLOR: RGBA = [148, 163, 184, 220]

// 边标签文字 + 白底 pill。
export const EDGE_LABEL_TEXT: RGBA = [100, 116, 139, 255] // slate-500
export const EDGE_LABEL_BG: RGBA = [255, 255, 255, 235]

// ── 稳定哈希（同一 id 永远同色，与渲染顺序无关）──────────────────────────
function hashStr(s: string): number {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i)
        h = Math.imul(h, 16777619)
    }
    return h >>> 0
}

export function containerTint(id: string): ContainerTint {
    return CONTAINER_PALETTE[hashStr(id) % CONTAINER_PALETTE.length]
}

// semanticEdgeColor：语义类 → 颜色。跨社区干道统一灰（弱化为底图道路）。
export function semanticEdgeColor(cls: string, cross: boolean): RGBA {
    if (cross) return TRUNK_COLOR
    switch (cls) {
        case 'call': return EDGE_TEAL
        case 'type': return EDGE_VIOLET
        case 'data_flow': return EDGE_BLUE
        case 'control_flow': return EDGE_AMBER
        case 'structure':
        case 'import': return EDGE_SLATE
        default: return EDGE_GRAY
    }
}

// implements（type）走虚线变体。
export function isDashedClass(cls: string): boolean {
    return cls === 'type'
}

// 把不透明度乘进 alpha（淡入淡出 / 弱化用）。
export function withAlpha(c: RGBA, factor: number): RGBA {
    return [c[0], c[1], c[2], Math.max(0, Math.min(255, Math.round(c[3] * factor)))]
}
