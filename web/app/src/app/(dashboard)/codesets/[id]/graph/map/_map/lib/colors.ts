// 地图配色（亮调基底，对标 Vercel/Stripe 亮模式；琥珀高亮 #f59e0b）。
// deck.gl 颜色为 [r,g,b,a]（0–255）。

export type RGBA = [number, number, number, number]

// 社区淡色块调色板（低饱和、亮调，互相区分但不刺眼）。
const COMMUNITY_PALETTE: RGBA[] = [
    [219, 234, 254, 255], // blue-100
    [220, 252, 231, 255], // green-100
    [254, 249, 195, 255], // yellow-100
    [243, 232, 255, 255], // purple-100
    [255, 237, 213, 255], // orange-100
    [207, 250, 254, 255], // cyan-100
    [252, 231, 243, 255], // pink-100
    [236, 252, 203, 255], // lime-100
    [224, 231, 255, 255], // indigo-100
    [254, 226, 226, 255], // red-100
]

// 琥珀高亮（选中）。
export const HIGHLIGHT: RGBA = [245, 158, 11, 255] // #f59e0b
export const HIGHLIGHT_FILL: RGBA = [253, 230, 138, 255] // amber-200

// 干道/街道灰。
export const TRUNK_COLOR: RGBA = [148, 163, 184, 235] // slate-400
export const STREET_COLOR: RGBA = [203, 213, 225, 200] // slate-300
export const RAMP_COLOR: RGBA = [148, 163, 184, 200]

// 文件街区填充（极淡，与社区块叠加可读）。
export const FILE_FILL: RGBA = [255, 255, 255, 180]
export const FILE_BORDER: RGBA = [203, 213, 225, 255]
export const COMMUNITY_BORDER: RGBA = [148, 163, 184, 180]

export const LABEL_COLOR: RGBA = [51, 65, 85, 255] // slate-700

// 稳定哈希：同一 community_id 永远同一色（与渲染顺序无关）。
function hashStr(s: string): number {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i)
        h = Math.imul(h, 16777619)
    }
    return h >>> 0
}

export function communityColor(id: string): RGBA {
    return COMMUNITY_PALETTE[hashStr(id) % COMMUNITY_PALETTE.length]
}

// 把不透明度乘进 alpha（非选中降透明用）。
export function withAlpha(c: RGBA, factor: number): RGBA {
    return [c[0], c[1], c[2], Math.round(c[3] * factor)]
}

export function roadColor(roadType: number): RGBA {
    if (roadType === 2) return TRUNK_COLOR
    if (roadType === 1) return RAMP_COLOR
    return STREET_COLOR
}
