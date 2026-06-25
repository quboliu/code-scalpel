/**
 * "代码城市地图" 三档缩放语义。
 *
 * 与 原型设计/图谱前端模块设计.html §1 + §7 对齐：
 *   - city（🏙️）≈ 城市级 → 只显示 Package（行政区）
 *   - district（🏘️）≈ 街区级 → Package + 直接结构容器（File / Class / Struct / Interface）
 *   - building（🏢）≈ 建筑级 → 上层 + Function / Method / Field 等执行/数据节点
 *
 * 每档默认 ≤ 30 节点，与 §7 "L1/L2/L3 三档：30 / 30 / 30" 一致；
 * 实际过载时退化为按 degree 取 top-N + overflow 虚节点（沿用现有 MAX_HORIZONTAL 路径）。
 *
 * 仅决定"哪些节点类型出现在画布"——不影响节点的样式（样式由 lib/featureFlags.ts
 * 控制的 colorMode 决定）。
 */
export type ZoomLevel = 'city' | 'district' | 'building'

export const DEFAULT_ZOOM_LEVEL: ZoomLevel = 'district'

/** 每档允许出现的节点类型集合（通过 KGNode.type 字段匹配）。 */
export const ZOOM_LEVEL_TYPES: Record<ZoomLevel, ReadonlySet<string>> = {
    city: new Set(['Package']),
    district: new Set(['Package', 'File', 'Class', 'Struct', 'Interface', 'Enum', 'TypeAlias']),
    building: new Set([
        'Package', 'File', 'Class', 'Struct', 'Interface', 'Enum', 'TypeAlias',
        'Function', 'Method', 'Field', 'Variable', 'Constant', 'Parameter',
    ]),
}

/** 每档默认节点上限（与原型 §7 对齐）。 */
export const ZOOM_LEVEL_LIMITS: Record<ZoomLevel, number> = {
    city: 30,
    district: 30,
    building: 30,
}

/** 每档的人类可读标签 + map 隐喻 + emoji。 */
export const ZOOM_LEVEL_META: Record<ZoomLevel, { emoji: string; label: string; mapAnalogue: string; description: string }> = {
    city:     { emoji: '🏙️', label: 'City',     mapAnalogue: '城市级',  description: '只看 Package 之间的依赖拓扑' },
    district: { emoji: '🏘️', label: 'District', mapAnalogue: '街区级',  description: 'Package 内部的 File/Class/Struct/Interface' },
    building: { emoji: '🏢', label: 'Building', mapAnalogue: '建筑级',  description: '展开到 Function/Method/Field 等执行单元' },
}

export const ALL_ZOOM_LEVELS: ZoomLevel[] = ['city', 'district', 'building']

/** 判断节点类型是否在当前缩放档可见。 */
export function isTypeVisibleAt(level: ZoomLevel, nodeType?: string): boolean {
    if (!nodeType) return true // 类型缺失保守显示
    return ZOOM_LEVEL_TYPES[level].has(nodeType)
}
