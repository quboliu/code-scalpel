/**
 * 世界坐标引擎（空间恒常性 · A2 嵌套区域分配 · B1 前端确定性算法）。
 *
 * 设计文档：docs/change/202605140158-graph-spatial-constancy/03-design.md
 *
 * 职责：输入全量图数据，输出每个节点的 **绝对世界坐标** + Package/File 的区域矩形。
 * 三层嵌套（对应 城市 → 街区 → 建筑）：
 *   1. Package 在世界空间里 shelf-pack 成互不重叠的区域
 *   2. File 在所属 Package 区域内排成子网格
 *   3. Function/Method/Field 等在所属 File 子块内排成子网格
 * 子节点坐标恒落在父区域范围内 —— 这是缩放钻取自洽的根本。
 *
 * **确定性铁律**（B1 跨刷新恒常的保证）：
 *   - 所有遍历必须走"先 sort 再 forEach"，禁止依赖 Map/Set 迭代序
 *   - 排序 key 用稳定值（id / qualified_name / label），不掺时间戳/随机数
 *   - 输入只来自图数据本身
 */

import type { KGNode, KGEdge } from './types'

export type WorldPoint = { x: number; y: number }
export type WorldRect = { x: number; y: number; w: number; h: number }

export type WorldLayout = {
    /** 每个节点的绝对世界坐标（节点中心） */
    nodeWorld: Map<string, WorldPoint>
    /** 每个 Package 节点的区域矩形 */
    packageRegions: Map<string, WorldRect>
    /** 每个 File 节点的子块矩形 */
    fileRegions: Map<string, WorldRect>
    /** 整个世界空间的包围盒 */
    bounds: WorldRect
}

/* ── 布局常量（无量纲世界单位） ── */
const SYMBOL_CELL = 80          // 单个 symbol 占位（含间距）
const SYMBOL_GAP = 24          // file 子块内边距
const FILE_GAP = 48            // package 区域内 file 子块间距 + 内边距
const PACKAGE_GAP = 120        // package 区域之间的间距
const SHELF_MAX_WIDTH = 8000   // shelf-pack 换行宽度阈值（世界单位）
const MIN_FILE_W = SYMBOL_CELL * 2
const MIN_FILE_H = SYMBOL_CELL * 2
const MIN_PKG_W = MIN_FILE_W + FILE_GAP * 2
const MIN_PKG_H = MIN_FILE_H + FILE_GAP * 2

/** 容器类型：可以作为 File 层 / Symbol 层父级出现 */
const FILE_LEVEL_TYPES = new Set(['File', 'Class', 'Struct', 'Interface', 'Enum', 'TypeAlias'])
const SYMBOL_LEVEL_TYPES = new Set(['Function', 'Method', 'Field', 'Variable', 'Constant', 'Parameter'])

/** 网格列数：尽量接近正方形 */
function gridCols(n: number): number {
    return Math.max(1, Math.ceil(Math.sqrt(n)))
}

/**
 * 在一个矩形里把 items 排成网格，返回每个 item 的中心点。
 * cellW/cellH 是单元尺寸；区域从 (originX, originY) 左上角铺起。
 */
function gridPositions(count: number, originX: number, originY: number, cellW: number, cellH: number): WorldPoint[] {
    const cols = gridCols(count)
    const out: WorldPoint[] = []
    for (let i = 0; i < count; i++) {
        const r = Math.floor(i / cols)
        const c = i % cols
        out.push({
            x: originX + c * cellW + cellW / 2,
            y: originY + r * cellH + cellH / 2,
        })
    }
    return out
}

/**
 * 计算嵌套区域世界坐标。纯函数、确定性。
 */
export function computeWorldLayout(allNodes: KGNode[], allEdges: KGEdge[]): WorldLayout {
    const nodeWorld = new Map<string, WorldPoint>()
    const packageRegions = new Map<string, WorldRect>()
    const fileRegions = new Map<string, WorldRect>()

    const nodeById = new Map<string, KGNode>()
    for (const n of allNodes) nodeById.set(n.id, n)

    // CONTAINS 父→子 邻接表（只保留 CONTAINS 边）
    const childrenOf = new Map<string, string[]>()
    for (const e of allEdges) {
        if (e.label !== 'CONTAINS') continue
        if (!nodeById.has(e.source) || !nodeById.has(e.target)) continue
        const arr = childrenOf.get(e.source)
        if (arr) arr.push(e.target)
        else childrenOf.set(e.source, [e.target])
    }

    // 稳定排序 helper：按 label 字典序，label 相同退化到 id
    const byStableKey = (a: KGNode, b: KGNode) => {
        const ka = a.label || a.id
        const kb = b.label || b.id
        if (ka < kb) return -1
        if (ka > kb) return 1
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    }

    const packages = allNodes.filter(n => n.type === 'Package').sort(byStableKey)

    // 取某容器节点下指定类型集合的直接子节点（稳定排序）
    const directChildrenByType = (parentId: string, types: Set<string>): KGNode[] => {
        const ids = childrenOf.get(parentId) || []
        const result: KGNode[] = []
        for (const id of ids) {
            const n = nodeById.get(id)
            if (n && n.type && types.has(n.type)) result.push(n)
        }
        return result.sort(byStableKey)
    }

    /* ── 第三层：单个 File 子块内的 symbols ── */
    // 给定 file 节点和它的子块矩形，铺 symbols；symbols 数量决定子块实际大小（由调用方先算好）。
    const layoutSymbolsInFile = (fileNode: KGNode, region: WorldRect) => {
        fileRegions.set(fileNode.id, region)
        // file 节点本身放在子块中心稍上（作为"楼栋"标记）
        nodeWorld.set(fileNode.id, { x: region.x + region.w / 2, y: region.y + SYMBOL_GAP })
        const symbols = directChildrenByType(fileNode.id, SYMBOL_LEVEL_TYPES)
        if (symbols.length === 0) return
        const innerX = region.x + SYMBOL_GAP
        const innerY = region.y + SYMBOL_GAP * 2
        const pos = gridPositions(symbols.length, innerX, innerY, SYMBOL_CELL, SYMBOL_CELL)
        symbols.forEach((s, i) => nodeWorld.set(s.id, pos[i]))
    }

    // 预估一个 file 子块需要多大（基于 symbol 数）
    const fileBlockSize = (fileNode: KGNode): { w: number; h: number } => {
        const symbols = directChildrenByType(fileNode.id, SYMBOL_LEVEL_TYPES)
        if (symbols.length === 0) return { w: MIN_FILE_W, h: MIN_FILE_H }
        const cols = gridCols(symbols.length)
        const rows = Math.ceil(symbols.length / cols)
        return {
            w: Math.max(MIN_FILE_W, cols * SYMBOL_CELL + SYMBOL_GAP * 2),
            h: Math.max(MIN_FILE_H, rows * SYMBOL_CELL + SYMBOL_GAP * 3),
        }
    }

    /* ── 第二层：单个 Package 区域内的 files ── */
    // 返回 package 区域实际尺寸（由 file 子块网格决定）
    const layoutFilesInPackage = (pkgNode: KGNode, originX: number, originY: number): WorldRect => {
        const files = directChildrenByType(pkgNode.id, FILE_LEVEL_TYPES)
        if (files.length === 0) {
            const region: WorldRect = { x: originX, y: originY, w: MIN_PKG_W, h: MIN_PKG_H }
            packageRegions.set(pkgNode.id, region)
            nodeWorld.set(pkgNode.id, { x: originX + region.w / 2, y: originY + region.h / 2 })
            return region
        }
        // 每个 file 子块尺寸可能不同 → 取最大值做统一网格单元（确定性、简单）
        let cellW = MIN_FILE_W
        let cellH = MIN_FILE_H
        const sizes = files.map(f => fileBlockSize(f))
        for (const s of sizes) {
            if (s.w > cellW) cellW = s.w
            if (s.h > cellH) cellH = s.h
        }
        cellW += FILE_GAP
        cellH += FILE_GAP
        const cols = gridCols(files.length)
        const rows = Math.ceil(files.length / cols)
        const pkgW = Math.max(MIN_PKG_W, cols * cellW + FILE_GAP)
        const pkgH = Math.max(MIN_PKG_H, rows * cellH + FILE_GAP * 2)
        const region: WorldRect = { x: originX, y: originY, w: pkgW, h: pkgH }
        packageRegions.set(pkgNode.id, region)
        // package 节点本身放区域顶部中心
        nodeWorld.set(pkgNode.id, { x: originX + pkgW / 2, y: originY + FILE_GAP / 2 })
        // 铺 file 子块
        files.forEach((f, i) => {
            const r = Math.floor(i / cols)
            const c = i % cols
            const fx = originX + FILE_GAP + c * cellW
            const fy = originY + FILE_GAP * 2 + r * cellH
            const size = sizes[i]
            layoutSymbolsInFile(f, { x: fx, y: fy, w: size.w, h: size.h })
        })
        return region
    }

    /* ── 第一层：所有 Package shelf-pack 进世界空间 ── */
    let cursorX = 0
    let cursorY = 0
    let shelfHeight = 0
    let maxRowWidth = 0

    if (packages.length === 0) {
        // 兜底：项目没有 Package 节点 —— 把所有节点当 symbols 平铺在一个区域里
        const sorted = [...allNodes].sort(byStableKey)
        const pos = gridPositions(sorted.length, 0, 0, SYMBOL_CELL, SYMBOL_CELL)
        sorted.forEach((n, i) => nodeWorld.set(n.id, pos[i]))
        const cols = gridCols(sorted.length)
        const rows = Math.ceil(sorted.length / cols)
        return {
            nodeWorld, packageRegions, fileRegions,
            bounds: { x: 0, y: 0, w: cols * SYMBOL_CELL, h: rows * SYMBOL_CELL },
        }
    }

    for (const pkg of packages) {
        // 先用临时 origin 算出尺寸，再决定换行
        const probe = layoutFilesInPackage(pkg, cursorX, cursorY)
        if (cursorX > 0 && cursorX + probe.w > SHELF_MAX_WIDTH) {
            // 换行：回到行首，y 下移
            cursorX = 0
            cursorY += shelfHeight + PACKAGE_GAP
            shelfHeight = 0
            // 重新在新行首布一次（覆盖掉刚才 probe 写入的坐标）
            const placed = layoutFilesInPackage(pkg, cursorX, cursorY)
            cursorX += placed.w + PACKAGE_GAP
            if (placed.h > shelfHeight) shelfHeight = placed.h
        } else {
            cursorX += probe.w + PACKAGE_GAP
            if (probe.h > shelfHeight) shelfHeight = probe.h
        }
        if (cursorX > maxRowWidth) maxRowWidth = cursorX
    }

    // 兜底：把没被任何 Package CONTAINS 到、又不是 Package 的孤儿节点收进一个 misc 区域
    const placedIds = new Set(nodeWorld.keys())
    const orphans = allNodes.filter(n => !placedIds.has(n.id)).sort(byStableKey)
    if (orphans.length > 0) {
        const miscX = 0
        const miscY = cursorY + shelfHeight + PACKAGE_GAP
        const pos = gridPositions(orphans.length, miscX, miscY, SYMBOL_CELL, SYMBOL_CELL)
        orphans.forEach((n, i) => nodeWorld.set(n.id, pos[i]))
        const cols = gridCols(orphans.length)
        const rows = Math.ceil(orphans.length / cols)
        const miscW = cols * SYMBOL_CELL
        if (miscW > maxRowWidth) maxRowWidth = miscW
        cursorY = miscY + rows * SYMBOL_CELL - shelfHeight - PACKAGE_GAP
    }

    const bounds: WorldRect = {
        x: 0, y: 0,
        w: Math.max(maxRowWidth, MIN_PKG_W),
        h: cursorY + shelfHeight,
    }

    return { nodeWorld, packageRegions, fileRegions, bounds }
}
