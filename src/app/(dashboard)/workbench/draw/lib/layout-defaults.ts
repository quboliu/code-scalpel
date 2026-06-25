// Draw V3 三栏布局默认尺寸 / 折叠规则常量。
// 任何调整这里的数值都会被 useLayoutPersistence 读取作为新装置的初始值，
// 但已经持久化在 localStorage 的尺寸不会被覆盖。

export const LAYOUT_STORAGE_KEY = 'drawV3LayoutV1'

/** 三栏默认百分比。和必须等于 100。 */
export const DEFAULT_PANEL_SIZES = {
    left: 18,
    center: 56,
    right: 26,
} as const

/** 三栏最小百分比；低于这个尺寸的拖拽会被 react-resizable-panels 截断。 */
export const MIN_PANEL_SIZES = {
    left: 12,
    center: 30,
    right: 18,
} as const

/** 中部内部 Code / Canvas 垂直分屏默认百分比。 */
export const DEFAULT_CENTER_SIZES = {
    canvas: 70,
    code: 30,
} as const

export const MIN_CENTER_SIZES = {
    canvas: 30,
    code: 0, // 折到 0 表示「code 折叠成 24px 状态条」
} as const

export type PanelKey = 'left' | 'right' | 'code'
