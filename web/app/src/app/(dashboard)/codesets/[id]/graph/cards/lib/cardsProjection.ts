import type { CardsFile, CardsGraphModel, CardsPackage, LayoutBounds, LayoutPoint } from './cardsModel'

export interface CardsProjection {
    packages: ProjectedPackage[]
    files: ProjectedFile[]
    width: number
    height: number
}

export interface ProjectedPackage {
    package: CardsPackage
    x: number
    y: number
    width: number
    height: number
}

export interface ProjectedFile {
    file: CardsFile
    packageId: string
    x: number
    y: number
    width: number
    height: number
}

const FILE_CARD_W = 248
const FILE_CARD_H = 132
const LOCAL_COLLISION_GAP = 20
const PACKAGE_COLLISION_GAP = 96
const ISLAND_PAD_X = 34
const ISLAND_PAD_TOP = 78
const ISLAND_PAD_BOTTOM = 34
const WORLD_PAD = 90
const MIN_ISLAND_W = 430
const MIN_ISLAND_H = 276
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export function projectCardsGraph(model: CardsGraphModel): CardsProjection {
    const transformer = makeTransformer(model)
    const packageNodes = model.packages.map((pkg, index): PackageNode => {
        const layout = layoutPackageFiles(pkg, index)
        const anchor = pkg.layoutAnchor ? transformer.point(pkg.layoutAnchor) : fallbackPackageAnchor(index, model.packages.length)
        return {
            package: pkg,
            desiredX: anchor.x,
            desiredY: anchor.y,
            x: anchor.x,
            y: anchor.y,
            width: layout.width,
            height: layout.height,
            files: layout.files,
        }
    })

    relaxPackageNodes(packageNodes)
    shiftPackageNodesIntoWorld(packageNodes)

    const packages: ProjectedPackage[] = packageNodes.map((node) => ({
        package: node.package,
        x: node.x - node.width / 2,
        y: node.y - node.height / 2,
        width: node.width,
        height: node.height,
    }))

    const files: ProjectedFile[] = []
    for (const node of packageNodes) {
        const islandX = node.x - node.width / 2
        const islandY = node.y - node.height / 2
        for (const local of node.files) {
            files.push({
                file: local.file,
                packageId: node.package.id,
                x: islandX + local.x,
                y: islandY + local.y,
                width: local.width,
                height: local.height,
            })
        }
    }

    const overall = mergeBounds(
        packages.reduce<LayoutBounds | undefined>((current, pkg) => mergeBounds(current, projectedPackageBounds(pkg)), undefined),
        files.reduce<LayoutBounds | undefined>((current, file) => mergeBounds(current, projectedFileBounds(file)), undefined),
    )

    return {
        packages,
        files,
        width: Math.ceil((overall?.maxX ?? 1600) + WORLD_PAD),
        height: Math.ceil((overall?.maxY ?? 900) + WORLD_PAD),
    }
}

type PackageNode = {
    package: CardsPackage
    desiredX: number
    desiredY: number
    x: number
    y: number
    width: number
    height: number
    files: LocalFileSlot[]
}

type LocalFileNode = {
    file: CardsFile
    desiredX: number
    desiredY: number
    x: number
    y: number
    width: number
    height: number
}

type LocalFileSlot = {
    file: CardsFile
    x: number
    y: number
    width: number
    height: number
}

type Transformer = {
    point: (point: LayoutPoint) => LayoutPoint
}

function layoutPackageFiles(pkg: CardsPackage, packageIndex: number): { width: number; height: number; files: LocalFileSlot[] } {
    if (pkg.files.length === 0) {
        return { width: MIN_ISLAND_W, height: MIN_ISLAND_H, files: [] }
    }

    const nodes: LocalFileNode[] = [...pkg.files].sort(compareFileImportance).map((file, rank) => {
        const desired = desiredLocalFilePoint(file, pkg, rank, packageIndex)
        return {
            file,
            desiredX: desired.x,
            desiredY: desired.y,
            x: desired.x,
            y: desired.y,
            width: FILE_CARD_W,
            height: FILE_CARD_H,
        }
    })

    relaxLocalFileNodes(nodes)

    const contentBounds = nodes.reduce<LayoutBounds | undefined>((current, node) => mergeBounds(current, localNodeBounds(node)), undefined)
        ?? { minX: 0, minY: 0, maxX: FILE_CARD_W, maxY: FILE_CARD_H }
    const contentW = contentBounds.maxX - contentBounds.minX
    const contentH = contentBounds.maxY - contentBounds.minY
    const width = Math.ceil(Math.max(MIN_ISLAND_W, contentW + ISLAND_PAD_X * 2))
    const height = Math.ceil(Math.max(MIN_ISLAND_H, contentH + ISLAND_PAD_TOP + ISLAND_PAD_BOTTOM))
    const extraX = Math.max(0, width - contentW - ISLAND_PAD_X * 2)
    const extraY = Math.max(0, height - contentH - ISLAND_PAD_TOP - ISLAND_PAD_BOTTOM)
    const shiftX = ISLAND_PAD_X + extraX / 2 - contentBounds.minX
    const shiftY = ISLAND_PAD_TOP + extraY / 2 - contentBounds.minY

    return {
        width,
        height,
        files: nodes.map((node) => ({
            file: node.file,
            x: node.x - node.width / 2 + shiftX,
            y: node.y - node.height / 2 + shiftY,
            width: node.width,
            height: node.height,
        })),
    }
}

function desiredLocalFilePoint(file: CardsFile, pkg: CardsPackage, rank: number, packageIndex: number): LayoutPoint {
    if (rank === 0) return { x: 0, y: 0 }

    const geometryAngle = localGeometryAngle(file, pkg)
    const organicAngle = packageIndex * 0.73 + rank * GOLDEN_ANGLE
    const angle = geometryAngle == null
        ? organicAngle
        : geometryAngle + signedNoise(`${file.id}:angle`) * 0.58 + (organicAngle % 0.31)
    const radius = (Math.sqrt(rank) * 174 + Math.floor(rank / 9) * 18) * (0.94 + stableNoise(`${file.id}:radius`) * 0.16)

    return {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius * 0.82,
    }
}

function localGeometryAngle(file: CardsFile, pkg: CardsPackage): number | undefined {
    if (!file.layoutAnchor || !pkg.layoutAnchor) return undefined
    const dx = file.layoutAnchor.x - pkg.layoutAnchor.x
    const dy = file.layoutAnchor.y - pkg.layoutAnchor.y
    if (Math.abs(dx) + Math.abs(dy) < 1e-6) return undefined
    return Math.atan2(dy, dx)
}

function relaxLocalFileNodes(nodes: LocalFileNode[]) {
    const ordered = [...nodes].sort((a, b) => a.file.id.localeCompare(b.file.id))
    for (let iter = 0; iter < 150; iter += 1) {
        resolveCollisions(ordered, LOCAL_COLLISION_GAP)
        for (const node of ordered) {
            node.x += (node.desiredX - node.x) * 0.04
            node.y += (node.desiredY - node.y) * 0.04
        }
    }
}

function relaxPackageNodes(nodes: PackageNode[]) {
    const ordered = [...nodes].sort((a, b) => a.package.id.localeCompare(b.package.id))
    for (let iter = 0; iter < 180; iter += 1) {
        resolveCollisions(ordered, PACKAGE_COLLISION_GAP)
        for (const node of ordered) {
            node.x += (node.desiredX - node.x) * 0.035
            node.y += (node.desiredY - node.y) * 0.035
            node.x = Math.max(WORLD_PAD + node.width / 2, node.x)
            node.y = Math.max(WORLD_PAD + node.height / 2, node.y)
        }
    }
    for (let iter = 0; iter < 260; iter += 1) {
        resolveCollisions(ordered, PACKAGE_COLLISION_GAP)
        for (const node of ordered) {
            node.x = Math.max(WORLD_PAD + node.width / 2, node.x)
            node.y = Math.max(WORLD_PAD + node.height / 2, node.y)
        }
    }
}

function resolveCollisions(nodes: Array<{ x: number; y: number; width: number; height: number }>, gap: number) {
    for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i]
            const b = nodes[j]
            const overlapX = (a.width + b.width) / 2 + gap - Math.abs(a.x - b.x)
            if (overlapX <= 0) continue
            const overlapY = (a.height + b.height) / 2 + gap - Math.abs(a.y - b.y)
            if (overlapY <= 0) continue
            if (overlapX < overlapY) {
                const direction = a.x <= b.x ? -1 : 1
                const push = overlapX / 2
                a.x += direction * push
                b.x -= direction * push
            } else {
                const direction = a.y <= b.y ? -1 : 1
                const push = overlapY / 2
                a.y += direction * push
                b.y -= direction * push
            }
        }
    }
}

function shiftPackageNodesIntoWorld(nodes: PackageNode[]) {
    const bounds = nodes.reduce<LayoutBounds | undefined>((current, node) => mergeBounds(current, packageNodeBounds(node)), undefined)
    if (!bounds) return
    const shiftX = Math.max(0, WORLD_PAD - bounds.minX)
    const shiftY = Math.max(0, WORLD_PAD - bounds.minY)
    if (shiftX === 0 && shiftY === 0) return
    for (const node of nodes) {
        node.x += shiftX
        node.y += shiftY
    }
}

function makeTransformer(model: CardsGraphModel): Transformer {
    const bounds = usableLayoutBounds(model)
    if (!bounds || bounds.maxX === bounds.minX || bounds.maxY === bounds.minY) {
        return {
            point: (point) => ({ x: WORLD_PAD + point.x, y: WORLD_PAD + point.y }),
        }
    }

    const packageCount = Math.max(1, model.packages.length)
    const rawW = Math.max(1e-9, bounds.maxX - bounds.minX)
    const rawH = Math.max(1e-9, bounds.maxY - bounds.minY)
    const aspect = clamp(rawW / rawH, 0.4, 2.5)
    const targetSpan = Math.max(2200, Math.sqrt(packageCount) * 720)
    const targetW = targetSpan * Math.sqrt(aspect)
    const targetH = targetSpan / Math.sqrt(aspect)
    const scale = Math.min(targetW / rawW, targetH / rawH)

    return {
        point: (point) => ({
            x: WORLD_PAD + (point.x - bounds.minX) * scale,
            y: WORLD_PAD + (bounds.maxY - point.y) * scale,
        }),
    }
}

function usableLayoutBounds(model: CardsGraphModel): LayoutBounds | undefined {
    const packageAnchorBounds = model.packages.reduce<LayoutBounds | undefined>((current, pkg) => mergeBounds(current, pointBounds(pkg.layoutAnchor)), undefined)
    if (isUsableBounds(packageAnchorBounds)) return packageAnchorBounds

    const packageBounds = model.packages.reduce<LayoutBounds | undefined>((current, pkg) => mergeBounds(current, pkg.layoutBounds), undefined)
    if (isUsableBounds(packageBounds)) return packageBounds

    const fileBounds = model.files.reduce<LayoutBounds | undefined>((current, file) => mergeBounds(current, file.layoutBounds), undefined)
    return isUsableBounds(fileBounds) ? fileBounds : undefined
}

function fallbackPackageAnchor(index: number, total: number): LayoutPoint {
    if (total <= 1) return { x: WORLD_PAD + 560, y: WORLD_PAD + 360 }
    const radius = Math.sqrt(index + 1) * 620
    const angle = index * GOLDEN_ANGLE
    return {
        x: WORLD_PAD + 900 + Math.cos(angle) * radius,
        y: WORLD_PAD + 640 + Math.sin(angle) * radius * 0.8,
    }
}

function compareFileImportance(a: CardsFile, b: CardsFile): number {
    return b.relationCount - a.relationCount
        || b.symbolCount - a.symbolCount
        || b.loc - a.loc
        || a.name.localeCompare(b.name)
        || a.id.localeCompare(b.id)
}

function localNodeBounds(node: LocalFileNode): LayoutBounds {
    return {
        minX: node.x - node.width / 2,
        minY: node.y - node.height / 2,
        maxX: node.x + node.width / 2,
        maxY: node.y + node.height / 2,
    }
}

function packageNodeBounds(node: PackageNode): LayoutBounds {
    return {
        minX: node.x - node.width / 2,
        minY: node.y - node.height / 2,
        maxX: node.x + node.width / 2,
        maxY: node.y + node.height / 2,
    }
}

function projectedFileBounds(file: ProjectedFile): LayoutBounds {
    return { minX: file.x, minY: file.y, maxX: file.x + file.width, maxY: file.y + file.height }
}

function projectedPackageBounds(pkg: ProjectedPackage): LayoutBounds {
    return { minX: pkg.x, minY: pkg.y, maxX: pkg.x + pkg.width, maxY: pkg.y + pkg.height }
}

function pointBounds(point: LayoutPoint | undefined): LayoutBounds | undefined {
    if (!point) return undefined
    return { minX: point.x, minY: point.y, maxX: point.x, maxY: point.y }
}

function isUsableBounds(bounds: LayoutBounds | undefined): bounds is LayoutBounds {
    return !!bounds && bounds.maxX > bounds.minX && bounds.maxY > bounds.minY
}

function mergeBounds(a: LayoutBounds | undefined, b: LayoutBounds | undefined): LayoutBounds | undefined {
    if (!a) return b
    if (!b) return a
    return {
        minX: Math.min(a.minX, b.minX),
        minY: Math.min(a.minY, b.minY),
        maxX: Math.max(a.maxX, b.maxX),
        maxY: Math.max(a.maxY, b.maxY),
    }
}

function stableNoise(input: string): number {
    let hash = 2166136261
    for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
    }
    return (hash >>> 0) / 4294967295
}

function signedNoise(input: string): number {
    return stableNoise(input) * 2 - 1
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}
