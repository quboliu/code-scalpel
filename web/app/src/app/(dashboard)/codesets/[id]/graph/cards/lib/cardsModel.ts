import type { MapGeoJSON } from '../../map/_map/lib/geojsonApi'

export const LOOSE_PACKAGE_ID = '__loose_files__'

export interface CardsGraphModel {
    layoutVersion?: string
    packages: CardsPackage[]
    files: CardsFile[]
    symbols: CardsSymbol[]
    relations: CardsRelation[]
    totals: {
        packages: number
        files: number
        symbols: number
        relations: number
        looseFiles: number
    }
}

export interface CardsPackage {
    id: string
    packageId: string
    label: string
    color: string
    fileCount: number
    symbolCount: number
    relationCount: number
    islandCount: number
    spread: number
    files: CardsFile[]
    dominantRelation?: RelationSummary
    loose: boolean
    layoutAnchor?: LayoutPoint
    layoutBounds?: LayoutBounds
}

export interface CardsFile {
    id: string
    name: string
    packageId: string
    packageLabel: string
    color: string
    symbolCount: number
    loc: number
    relationCount: number
    dominantRelation?: RelationSummary
    loose: boolean
    layoutAnchor?: LayoutPoint
    layoutBounds?: LayoutBounds
}

export interface CardsSymbol {
    id: string
    fileId: string
    name: string
    kind: string
    loc: number
}

export interface CardsRelation {
    id: string
    source: string
    target: string
    sourceFileId?: string
    targetFileId?: string
    type: string
    scope?: string
}

export interface RelationSummary {
    type: string
    count: number
}

export interface LayoutPoint {
    x: number
    y: number
}

export interface LayoutBounds {
    minX: number
    minY: number
    maxX: number
    maxY: number
}

type FeatureProps = Record<string, unknown>

type PackageSeed = {
    id: string
    label: string
    color: string
    fileCount: number
    islandCount: number
    spread: number
    loose: boolean
    layoutBounds?: LayoutBounds
}

type FileSeed = {
    id: string
    name: string
    packageId: string
    color: string
    loose: boolean
    layoutBounds?: LayoutBounds
}

export function buildCardsGraphModel(data: MapGeoJSON): CardsGraphModel {
    const packageSeeds = new Map<string, PackageSeed>()
    const fileSeeds = new Map<string, FileSeed>()
    const symbols = new Map<string, CardsSymbol>()
    const relationSeeds: CardsRelation[] = []

    for (const feature of data.features) {
        const props = featureProps(feature)
        if (!props) continue
        const kind = strProp(props, 'kind')
        if (kind === 'district') {
            const packageId = normalizePackageId(strProp(props, 'packageId'))
            if (packageId === LOOSE_PACKAGE_ID) continue
            const existing = packageSeeds.get(packageId)
            const layoutBounds = mergeBounds(existing?.layoutBounds, geometryBounds(feature.geometry))
            packageSeeds.set(packageId, {
                id: packageId,
                label: strProp(props, 'label') || packageId,
                color: strProp(props, 'color') || existing?.color || '#64748b',
                fileCount: Math.max(existing?.fileCount ?? 0, numProp(props, 'fileCount', 0)),
                islandCount: Math.max(existing?.islandCount ?? 0, numProp(props, 'islandCount', 1)),
                spread: Math.max(existing?.spread ?? 0, numProp(props, 'spread', 0)),
                loose: false,
                layoutBounds,
            })
        } else if (kind === 'building') {
            const fileId = strProp(props, 'fileId')
            if (!fileId) continue
            const packageId = normalizePackageId(strProp(props, 'packageId'))
            const loose = packageId === LOOSE_PACKAGE_ID
            const layoutBounds = geometryBounds(feature.geometry)
            fileSeeds.set(fileId, {
                id: fileId,
                name: strProp(props, 'name') || baseName(fileId),
                packageId,
                color: strProp(props, 'color') || '#64748b',
                loose,
                layoutBounds,
            })
            if (!loose && !packageSeeds.has(packageId)) {
                packageSeeds.set(packageId, {
                    id: packageId,
                    label: packageId,
                    color: strProp(props, 'color') || '#64748b',
                    fileCount: 0,
                    islandCount: 1,
                    spread: 0,
                    loose: false,
                    layoutBounds: undefined,
                })
            }
        } else if (kind === 'symbol') {
            const symbolId = strProp(props, 'symbolId')
            const fileId = strProp(props, 'fileId')
            if (!symbolId || !fileId || symbols.has(symbolId)) continue
            symbols.set(symbolId, {
                id: symbolId,
                fileId,
                name: strProp(props, 'name') || symbolId,
                kind: strProp(props, 'symbolKind') || 'Symbol',
                loc: Math.max(0, numProp(props, 'loc', 0)),
            })
            if (!fileSeeds.has(fileId)) {
                fileSeeds.set(fileId, {
                    id: fileId,
                    name: baseName(fileId),
                    packageId: LOOSE_PACKAGE_ID,
                    color: '#64748b',
                    loose: true,
                })
            }
        } else if (kind === 'relEdge') {
            const source = strProp(props, 'source')
            const target = strProp(props, 'target')
            const type = strProp(props, 'relType')
            if (!source || !target || !type) continue
            relationSeeds.push({
                id: strProp(props, 'pathId') || `${type}:${source}:${target}`,
                source,
                target,
                type,
                scope: strProp(props, 'scope') || undefined,
            })
        }
    }

    const symbolList = Array.from(symbols.values()).sort(byId)
    const fileSymbolStats = new Map<string, { symbolCount: number; loc: number }>()
    for (const sym of symbolList) {
        const current = fileSymbolStats.get(sym.fileId) ?? { symbolCount: 0, loc: 0 }
        current.symbolCount += 1
        current.loc += sym.loc
        fileSymbolStats.set(sym.fileId, current)
    }

    const relationTypeByFile = new Map<string, Map<string, number>>()
    const relationTypeByPackage = new Map<string, Map<string, number>>()
    const relations = relationSeeds.map((rel) => {
        const sourceFileId = symbols.get(rel.source)?.fileId
        const targetFileId = symbols.get(rel.target)?.fileId
        if (sourceFileId) bumpNested(relationTypeByFile, sourceFileId, rel.type)
        if (targetFileId && targetFileId !== sourceFileId) bumpNested(relationTypeByFile, targetFileId, rel.type)
        const sourcePkg = sourceFileId ? (fileSeeds.get(sourceFileId)?.packageId ?? LOOSE_PACKAGE_ID) : undefined
        const targetPkg = targetFileId ? (fileSeeds.get(targetFileId)?.packageId ?? LOOSE_PACKAGE_ID) : undefined
        if (sourcePkg) bumpNested(relationTypeByPackage, sourcePkg, rel.type)
        if (targetPkg && targetPkg !== sourcePkg) bumpNested(relationTypeByPackage, targetPkg, rel.type)
        return { ...rel, sourceFileId, targetFileId }
    })

    const files = Array.from(fileSeeds.values()).map((seed): CardsFile => {
        const packageId = seed.packageId
        const stats = fileSymbolStats.get(seed.id) ?? { symbolCount: 0, loc: 0 }
        const relationSummary = dominantRelation(relationTypeByFile.get(seed.id))
        return {
            id: seed.id,
            name: seed.name,
            packageId,
            packageLabel: packageId === LOOSE_PACKAGE_ID ? 'Loose Files' : (packageSeeds.get(packageId)?.label ?? packageId),
            color: seed.color,
            symbolCount: stats.symbolCount,
            loc: stats.loc,
            relationCount: relationSummaryTotal(relationTypeByFile.get(seed.id)),
            dominantRelation: relationSummary,
            loose: seed.loose,
            layoutAnchor: seed.layoutBounds ? boundsCenter(seed.layoutBounds) : undefined,
            layoutBounds: seed.layoutBounds,
        }
    }).sort(compareFiles)

    const filesByPackage = new Map<string, CardsFile[]>()
    for (const file of files) {
        const bucket = filesByPackage.get(file.packageId) ?? []
        bucket.push(file)
        filesByPackage.set(file.packageId, bucket)
    }

    if (filesByPackage.has(LOOSE_PACKAGE_ID)) {
        packageSeeds.set(LOOSE_PACKAGE_ID, {
            id: LOOSE_PACKAGE_ID,
            label: 'Loose Files',
            color: '#64748b',
            fileCount: filesByPackage.get(LOOSE_PACKAGE_ID)?.length ?? 0,
            islandCount: 1,
            spread: 0,
            loose: true,
        })
    }

    const packages = Array.from(packageSeeds.values()).map((seed): CardsPackage => {
        const packageFiles = filesByPackage.get(seed.id) ?? []
        const symbolCount = packageFiles.reduce((sum, file) => sum + file.symbolCount, 0)
        const relationSummary = dominantRelation(relationTypeByPackage.get(seed.id))
        return {
            id: seed.id,
            packageId: seed.id,
            label: seed.label,
            color: seed.color,
            fileCount: Math.max(seed.fileCount, packageFiles.length),
            symbolCount,
            relationCount: relationSummaryTotal(relationTypeByPackage.get(seed.id)),
            islandCount: Math.max(1, seed.islandCount),
            spread: seed.spread,
            files: packageFiles,
            dominantRelation: relationSummary,
            loose: seed.loose,
            layoutAnchor: packageAnchor(seed.layoutBounds, packageFiles),
            layoutBounds: mergePackageBounds(seed.layoutBounds, packageFiles),
        }
    }).filter((pkg) => pkg.files.length > 0 || pkg.fileCount > 0).sort(comparePackages)

    return {
        layoutVersion: data.properties?.layoutVersion,
        packages,
        files,
        symbols: symbolList,
        relations,
        totals: {
            packages: packages.filter((pkg) => !pkg.loose).length,
            files: files.length,
            symbols: symbolList.length,
            relations: relations.length,
            looseFiles: files.filter((file) => file.loose).length,
        },
    }
}

function normalizePackageId(value: string): string {
    const trimmed = value.trim()
    if (!trimmed || trimmed === '?' || trimmed.toLowerCase() === 'unknown') return LOOSE_PACKAGE_ID
    return trimmed
}

function featureProps(feature: GeoJSON.Feature): FeatureProps | undefined {
    const props = feature.properties
    return props && typeof props === 'object' ? (props as FeatureProps) : undefined
}

function strProp(props: FeatureProps, key: string): string {
    const value = props[key]
    if (typeof value === 'string') return value
    if (value == null) return ''
    return String(value)
}

function numProp(props: FeatureProps, key: string, fallback: number): number {
    const value = props[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
}

function bumpNested(map: Map<string, Map<string, number>>, key: string, type: string) {
    const bucket = map.get(key) ?? new Map<string, number>()
    bucket.set(type, (bucket.get(type) ?? 0) + 1)
    map.set(key, bucket)
}

function dominantRelation(counts?: Map<string, number>): RelationSummary | undefined {
    if (!counts || counts.size === 0) return undefined
    return Array.from(counts.entries())
        .map(([type, count]) => ({ type, count }))
        .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))[0]
}

function relationSummaryTotal(counts?: Map<string, number>): number {
    if (!counts) return 0
    let total = 0
    for (const count of Array.from(counts.values())) total += count
    return total
}

function comparePackages(a: CardsPackage, b: CardsPackage): number {
    if (a.loose !== b.loose) return a.loose ? 1 : -1
    return b.fileCount - a.fileCount
        || b.relationCount - a.relationCount
        || b.symbolCount - a.symbolCount
        || a.label.localeCompare(b.label)
        || a.id.localeCompare(b.id)
}

function compareFiles(a: CardsFile, b: CardsFile): number {
    return b.relationCount - a.relationCount
        || b.symbolCount - a.symbolCount
        || b.loc - a.loc
        || a.name.localeCompare(b.name)
        || a.id.localeCompare(b.id)
}

function byId(a: { id: string }, b: { id: string }): number {
    return a.id.localeCompare(b.id)
}

function baseName(path: string): string {
    const parts = path.split(/[\\/]/).filter(Boolean)
    return parts[parts.length - 1] || path
}

function geometryBounds(geometry: GeoJSON.Geometry | null): LayoutBounds | undefined {
    if (!geometry) return undefined
    const points: LayoutPoint[] = []
    collectGeometryPointsFromGeometry(geometry, points)
    if (points.length === 0) return undefined
    let minX = points[0].x
    let maxX = points[0].x
    let minY = points[0].y
    let maxY = points[0].y
    for (const point of points.slice(1)) {
        minX = Math.min(minX, point.x)
        maxX = Math.max(maxX, point.x)
        minY = Math.min(minY, point.y)
        maxY = Math.max(maxY, point.y)
    }
    return { minX, minY, maxX, maxY }
}

function collectGeometryPointsFromGeometry(geometry: GeoJSON.Geometry, out: LayoutPoint[]) {
    if (geometry.type === 'GeometryCollection') {
        for (const item of geometry.geometries) collectGeometryPointsFromGeometry(item, out)
        return
    }
    collectGeometryPoints(geometry.coordinates, out)
}

function collectGeometryPoints(value: unknown, out: LayoutPoint[]) {
    if (!Array.isArray(value)) return
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
        out.push({ x: value[0], y: value[1] })
        return
    }
    for (const item of value) collectGeometryPoints(item, out)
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

function boundsCenter(bounds: LayoutBounds): LayoutPoint {
    return {
        x: (bounds.minX + bounds.maxX) / 2,
        y: (bounds.minY + bounds.maxY) / 2,
    }
}

function packageAnchor(bounds: LayoutBounds | undefined, files: CardsFile[]): LayoutPoint | undefined {
    if (bounds) return boundsCenter(bounds)
    const anchoredFiles = files.filter((file) => file.layoutAnchor)
    if (anchoredFiles.length === 0) return undefined
    return {
        x: anchoredFiles.reduce((sum, file) => sum + file.layoutAnchor!.x, 0) / anchoredFiles.length,
        y: anchoredFiles.reduce((sum, file) => sum + file.layoutAnchor!.y, 0) / anchoredFiles.length,
    }
}

function mergePackageBounds(bounds: LayoutBounds | undefined, files: CardsFile[]): LayoutBounds | undefined {
    return files.reduce((current, file) => mergeBounds(current, file.layoutBounds), bounds)
}
