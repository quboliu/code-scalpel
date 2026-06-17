import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import type { CardsGraphModel } from './cardsModel'
import type { CardsProjection, ProjectedFile, ProjectedPackage } from './cardsProjection'

export const CARDS_SOURCE_ID = 'cards-graph'
export const CARDS_FILE_FILL_LAYER_ID = 'cards-file-fill'
export const CARDS_FILE_SELECTED_FILL_LAYER_ID = 'cards-file-selected-fill'
export const CARDS_FILE_SELECTED_OUTLINE_LAYER_ID = 'cards-file-selected-outline'

const GLYPHS_URL =
    process.env.NEXT_PUBLIC_MAP_GLYPHS_URL ||
    'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf'
const FONT = process.env.NEXT_PUBLIC_MAP_FONT || 'Noto Sans Regular'
const BG = '#f6f7f9'
const FILE_FILL = '#ffffff'
const FILE_OUTLINE = '#cbd5e1'
const TEXT = '#0f172a'
const MUTED = '#64748b'
const SELECTED = '#0891b2'
const FILE_BODY_MIN_ZOOM = 4.2
const FILE_LABEL_MIN_ZOOM = 5
const FILE_METRICS_MIN_ZOOM = 5.8

export type CardsMapKind =
    | 'package-shadow'
    | 'package'
    | 'package-strip'
    | 'package-kicker'
    | 'package-label'
    | 'package-count'
    | 'file'
    | 'file-strip'
    | 'file-label'
    | 'file-package-label'
    | 'file-metrics'

export interface CardsMapProperties {
    kind: CardsMapKind
    entityId: string
    packageId?: string
    fileId?: string
    label: string
    color: string
    queryText: string
    matched: boolean
    selected: boolean
    sortKey: number
    fileCount?: number
    symbolCount?: number
    loc?: number
    relationCount?: number
    islandCount?: number
    loose?: boolean
}

export type CardsMapFeature = GeoJSON.Feature<GeoJSON.Geometry, CardsMapProperties>
export interface CardsMapFeatureCollection extends GeoJSON.FeatureCollection<GeoJSON.Geometry, CardsMapProperties> {
    properties?: {
        layoutVersion?: string
        packages: number
        files: number
        symbols: number
        relations: number
    }
}

type Mapper = {
    point: (point: { x: number; y: number }) => [number, number]
}

type CardsMapOptions = {
    query?: string
    selectedFileId?: string | null
}

export function buildCardsMapFeatureCollection(
    model: CardsGraphModel,
    projection: CardsProjection,
    options: CardsMapOptions = {},
): CardsMapFeatureCollection {
    const query = normalizeQuery(options.query)
    const mapper = makeMapper(projection)
    const features: CardsMapFeature[] = []

    projection.packages.forEach((pkg, index) => {
        features.push(packageShadowFeature(pkg, mapper, query, index))
        features.push(packageFeature(pkg, mapper, query, index))
        features.push(packageStripFeature(pkg, mapper, query, index))
        features.push(packageKickerFeature(pkg, mapper, query, index))
        features.push(packageLabelFeature(pkg, mapper, query, index))
        features.push(packageCountFeature(pkg, mapper, query, index))
    })

    projection.files.forEach((file, index) => {
        const selected = file.file.id === options.selectedFileId
        features.push(fileFeature(file, mapper, query, selected, index))
        features.push(fileStripFeature(file, mapper, query, selected, index))
        features.push(fileLabelFeature(file, mapper, query, selected, index))
        features.push(filePackageLabelFeature(file, mapper, query, selected, index))
        features.push(fileMetricsFeature(file, mapper, query, selected, index))
    })

    return {
        type: 'FeatureCollection',
        bbox: cardsMapBounds(projection),
        properties: {
            layoutVersion: model.layoutVersion,
            packages: model.packages.length,
            files: model.files.length,
            symbols: model.symbols.length,
            relations: model.relations.length,
        },
        features,
    } as CardsMapFeatureCollection
}

export function cardsMapBounds(projection: CardsProjection): [number, number, number, number] {
    const mapper = makeMapper(projection)
    const southWest = mapper.point({ x: 0, y: projection.height })
    const northEast = mapper.point({ x: projection.width, y: 0 })
    return [southWest[0], southWest[1], northEast[0], northEast[1]]
}

export function cardsBaseStyle(): StyleSpecification {
    return {
        version: 8,
        glyphs: GLYPHS_URL,
        sources: {},
        layers: [
            {
                id: 'cards-bg',
                type: 'background',
                paint: { 'background-color': BG },
            },
        ],
    }
}

export function buildCardsLayers(): LayerSpecification[] {
    return [
        {
            id: 'cards-package-shadow',
            type: 'fill',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package-shadow'),
            paint: {
                'fill-color': '#0f172a',
                'fill-opacity': matchedOpacity(0.075, 0.012),
            },
        },
        {
            id: 'cards-package-fill',
            type: 'fill',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package'),
            paint: {
                'fill-color': FILE_FILL,
                'fill-opacity': matchedOpacity(0.96, 0.18),
            },
        },
        {
            id: 'cards-package-strip',
            type: 'fill',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package-strip'),
            paint: {
                'fill-color': ['get', 'color'] as unknown as ExpressionSpecification,
                'fill-opacity': matchedOpacity(0.92, 0.22),
            },
        },
        {
            id: 'cards-package-outline',
            type: 'line',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package'),
            layout: { 'line-join': 'round' },
            paint: {
                'line-color': ['get', 'color'] as unknown as ExpressionSpecification,
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.1, 8, 3.2] as unknown as ExpressionSpecification,
                'line-opacity': matchedOpacity(0.62, 0.16),
            },
        },
        {
            id: 'cards-package-kicker',
            type: 'symbol',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package-kicker'),
            minzoom: FILE_BODY_MIN_ZOOM,
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': ['interpolate', ['linear'], ['zoom'], 1, 8, 8, 12] as unknown as ExpressionSpecification,
                'text-anchor': 'top-left',
                'text-letter-spacing': 0.08,
                'text-allow-overlap': false,
                'text-ignore-placement': false,
                'symbol-sort-key': ['get', 'sortKey'] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': ['get', 'color'] as unknown as ExpressionSpecification,
                'text-halo-color': '#ffffff',
                'text-halo-width': 1.2,
                'text-opacity': matchedOpacity(0.92, 0.22),
            },
        },
        {
            id: 'cards-package-label',
            type: 'symbol',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package-label'),
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': ['interpolate', ['linear'], ['zoom'], 1, 12, 8, 18] as unknown as ExpressionSpecification,
                'text-anchor': 'top-left',
                'text-max-width': 18,
                'text-allow-overlap': false,
                'text-ignore-placement': false,
                'symbol-sort-key': ['get', 'sortKey'] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': TEXT,
                'text-halo-color': '#ffffff',
                'text-halo-width': 1.4,
                'text-opacity': matchedOpacity(0.95, 0.28),
            },
        },
        {
            id: 'cards-package-count',
            type: 'symbol',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('package-count'),
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': ['interpolate', ['linear'], ['zoom'], 1, 9, 8, 12] as unknown as ExpressionSpecification,
                'text-anchor': 'bottom-left',
                'text-allow-overlap': false,
                'text-ignore-placement': false,
                'symbol-sort-key': ['get', 'sortKey'] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': MUTED,
                'text-halo-color': '#ffffff',
                'text-halo-width': 1,
                'text-opacity': matchedOpacity(0.86, 0.22),
            },
        },
        {
            id: CARDS_FILE_FILL_LAYER_ID,
            type: 'fill',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('file'),
            minzoom: FILE_BODY_MIN_ZOOM,
            paint: {
                'fill-color': FILE_FILL,
                'fill-opacity': matchedOpacity(0.94, 0.16),
            },
        },
        {
            id: 'cards-file-strip',
            type: 'fill',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('file-strip'),
            minzoom: FILE_BODY_MIN_ZOOM,
            paint: {
                'fill-color': ['get', 'color'] as unknown as ExpressionSpecification,
                'fill-opacity': matchedOpacity(0.95, 0.22),
            },
        },
        {
            id: 'cards-file-outline',
            type: 'line',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('file'),
            minzoom: FILE_BODY_MIN_ZOOM,
            layout: { 'line-join': 'round' },
            paint: {
                'line-color': FILE_OUTLINE,
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 8, 1.6] as unknown as ExpressionSpecification,
                'line-opacity': matchedOpacity(0.94, 0.2),
            },
        },
        {
            id: CARDS_FILE_SELECTED_FILL_LAYER_ID,
            type: 'fill',
            source: CARDS_SOURCE_ID,
            filter: selectedFileFilter(),
            minzoom: FILE_BODY_MIN_ZOOM,
            paint: {
                'fill-color': SELECTED,
                'fill-opacity': 0.13,
            },
        },
        {
            id: CARDS_FILE_SELECTED_OUTLINE_LAYER_ID,
            type: 'line',
            source: CARDS_SOURCE_ID,
            filter: selectedFileFilter(),
            minzoom: FILE_BODY_MIN_ZOOM,
            layout: { 'line-join': 'round' },
            paint: {
                'line-color': SELECTED,
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 2.2, 8, 4.4] as unknown as ExpressionSpecification,
                'line-opacity': 1,
            },
        },
        {
            id: 'cards-file-label',
            type: 'symbol',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('file-label'),
            minzoom: FILE_LABEL_MIN_ZOOM,
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': ['interpolate', ['linear'], ['zoom'], FILE_LABEL_MIN_ZOOM, 10, 9, 15] as unknown as ExpressionSpecification,
                'text-anchor': 'top-left',
                'text-max-width': 16,
                'text-allow-overlap': false,
                'symbol-sort-key': ['get', 'sortKey'] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': TEXT,
                'text-halo-color': '#ffffff',
                'text-halo-width': 1.2,
                'text-opacity': matchedOpacity(0.96, 0.24),
            },
        },
        {
            id: 'cards-file-package-label',
            type: 'symbol',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('file-package-label'),
            minzoom: FILE_LABEL_MIN_ZOOM + 0.4,
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': ['interpolate', ['linear'], ['zoom'], FILE_LABEL_MIN_ZOOM + 0.4, 8, 9, 11] as unknown as ExpressionSpecification,
                'text-anchor': 'top-left',
                'text-max-width': 18,
                'text-allow-overlap': false,
                'symbol-sort-key': ['get', 'sortKey'] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': MUTED,
                'text-halo-color': '#ffffff',
                'text-halo-width': 1,
                'text-opacity': matchedOpacity(0.88, 0.2),
            },
        },
        {
            id: 'cards-file-metrics',
            type: 'symbol',
            source: CARDS_SOURCE_ID,
            filter: kindFilter('file-metrics'),
            minzoom: FILE_METRICS_MIN_ZOOM,
            layout: {
                'text-field': ['get', 'label'] as unknown as ExpressionSpecification,
                'text-font': [FONT],
                'text-size': ['interpolate', ['linear'], ['zoom'], FILE_METRICS_MIN_ZOOM, 8, 9, 11] as unknown as ExpressionSpecification,
                'text-anchor': 'bottom-left',
                'text-max-width': 18,
                'text-allow-overlap': false,
                'symbol-sort-key': ['get', 'sortKey'] as unknown as ExpressionSpecification,
            },
            paint: {
                'text-color': MUTED,
                'text-halo-color': '#ffffff',
                'text-halo-width': 1,
                'text-opacity': matchedOpacity(0.86, 0.18),
            },
        },
    ]
}

function packageFeature(pkg: ProjectedPackage, mapper: Mapper, query: string, index: number): CardsMapFeature {
    const matched = matchesPackage(pkg, query)
    return polygonFeature(`package:${pkg.package.id}`, 'package', pkgRect(pkg, mapper), {
        entityId: pkg.package.id,
        packageId: pkg.package.id,
        label: pkg.package.label,
        color: pkg.package.color,
        queryText: packageQueryText(pkg),
        matched,
        selected: false,
        sortKey: index,
        fileCount: pkg.package.fileCount,
        islandCount: pkg.package.islandCount,
        loose: pkg.package.loose,
    })
}

function packageShadowFeature(pkg: ProjectedPackage, mapper: Mapper, query: string, index: number): CardsMapFeature {
    return polygonFeature(
        `package-shadow:${pkg.package.id}`,
        'package-shadow',
        rectPolygon(pkg.x + 5, pkg.y + 7, pkg.width, pkg.height, mapper),
        {
            entityId: pkg.package.id,
            packageId: pkg.package.id,
            label: pkg.package.label,
            color: pkg.package.color,
            queryText: packageQueryText(pkg),
            matched: matchesPackage(pkg, query),
            selected: false,
            sortKey: index,
            fileCount: pkg.package.fileCount,
            islandCount: pkg.package.islandCount,
            loose: pkg.package.loose,
        },
    )
}

function packageStripFeature(pkg: ProjectedPackage, mapper: Mapper, query: string, index: number): CardsMapFeature {
    const stripWidth = Math.max(7, Math.min(12, pkg.width * 0.035))
    return polygonFeature(
        `package-strip:${pkg.package.id}`,
        'package-strip',
        rectPolygon(pkg.x, pkg.y, stripWidth, pkg.height, mapper),
        {
            entityId: pkg.package.id,
            packageId: pkg.package.id,
            label: pkg.package.label,
            color: pkg.package.color,
            queryText: packageQueryText(pkg),
            matched: matchesPackage(pkg, query),
            selected: false,
            sortKey: index,
            fileCount: pkg.package.fileCount,
            islandCount: pkg.package.islandCount,
            loose: pkg.package.loose,
        },
    )
}

function packageKickerFeature(pkg: ProjectedPackage, mapper: Mapper, query: string, index: number): CardsMapFeature {
    return pointFeature(`package-kicker:${pkg.package.id}`, 'package-kicker', mapper.point({ x: pkg.x + 20, y: pkg.y + 20 }), {
        entityId: pkg.package.id,
        packageId: pkg.package.id,
        label: pkg.package.loose ? 'LOOSE FILES' : 'PACKAGE',
        color: pkg.package.color,
        queryText: packageQueryText(pkg),
        matched: matchesPackage(pkg, query),
        selected: false,
        sortKey: index,
        fileCount: pkg.package.fileCount,
        islandCount: pkg.package.islandCount,
        loose: pkg.package.loose,
    })
}

function packageLabelFeature(pkg: ProjectedPackage, mapper: Mapper, query: string, index: number): CardsMapFeature {
    return pointFeature(`package-label:${pkg.package.id}`, 'package-label', mapper.point({ x: pkg.x + 20, y: pkg.y + 44 }), {
        entityId: pkg.package.id,
        packageId: pkg.package.id,
        label: pkg.package.label,
        color: pkg.package.color,
        queryText: packageQueryText(pkg),
        matched: matchesPackage(pkg, query),
        selected: false,
        sortKey: index,
        fileCount: pkg.package.fileCount,
        islandCount: pkg.package.islandCount,
        loose: pkg.package.loose,
    })
}

function packageCountFeature(pkg: ProjectedPackage, mapper: Mapper, query: string, index: number): CardsMapFeature {
    const label = `${pkg.package.fileCount} files${pkg.package.islandCount > 1 ? ` · ${pkg.package.islandCount} islands` : ''}`
    return pointFeature(`package-count:${pkg.package.id}`, 'package-count', mapper.point({ x: pkg.x + 20, y: pkg.y + pkg.height - 16 }), {
        entityId: pkg.package.id,
        packageId: pkg.package.id,
        label,
        color: pkg.package.color,
        queryText: packageQueryText(pkg),
        matched: matchesPackage(pkg, query),
        selected: false,
        sortKey: index,
        fileCount: pkg.package.fileCount,
        islandCount: pkg.package.islandCount,
        loose: pkg.package.loose,
    })
}

function fileFeature(file: ProjectedFile, mapper: Mapper, query: string, selected: boolean, index: number): CardsMapFeature {
    const matched = matchesFile(file, query)
    return polygonFeature(`file:${file.file.id}`, 'file', fileRect(file, mapper), fileProps(file, matched, selected, index, file.file.name))
}

function fileStripFeature(file: ProjectedFile, mapper: Mapper, query: string, selected: boolean, index: number): CardsMapFeature {
    const stripHeight = Math.max(5, Math.min(10, file.height * 0.08))
    const matched = matchesFile(file, query)
    return polygonFeature(
        `file-strip:${file.file.id}`,
        'file-strip',
        rectPolygon(file.x, file.y, file.width, stripHeight, mapper),
        fileProps(file, matched, selected, index, file.file.name),
    )
}

function fileLabelFeature(file: ProjectedFile, mapper: Mapper, query: string, selected: boolean, index: number): CardsMapFeature {
    const matched = matchesFile(file, query)
    return pointFeature(
        `file-label:${file.file.id}`,
        'file-label',
        mapper.point({ x: file.x + 14, y: file.y + 18 }),
        fileProps(file, matched, selected, index, file.file.name),
    )
}

function filePackageLabelFeature(file: ProjectedFile, mapper: Mapper, query: string, selected: boolean, index: number): CardsMapFeature {
    const matched = matchesFile(file, query)
    return pointFeature(
        `file-package-label:${file.file.id}`,
        'file-package-label',
        mapper.point({ x: file.x + 14, y: file.y + 42 }),
        fileProps(file, matched, selected, index, file.file.packageLabel),
    )
}

function fileMetricsFeature(file: ProjectedFile, mapper: Mapper, query: string, selected: boolean, index: number): CardsMapFeature {
    const matched = matchesFile(file, query)
    const label = `${file.file.symbolCount} sym · ${file.file.loc} LOC · ${file.file.relationCount} rel`
    return pointFeature(
        `file-metrics:${file.file.id}`,
        'file-metrics',
        mapper.point({ x: file.x + 14, y: file.y + file.height - 12 }),
        fileProps(file, matched, selected, index, label),
    )
}

function fileProps(file: ProjectedFile, matched: boolean, selected: boolean, index: number, label: string): Omit<CardsMapProperties, 'kind'> {
    return {
        entityId: file.file.id,
        packageId: file.packageId,
        fileId: file.file.id,
        label,
        color: file.file.color,
        queryText: fileQueryText(file),
        matched,
        selected,
        sortKey: -1 * (100000 - index),
        symbolCount: file.file.symbolCount,
        loc: file.file.loc,
        relationCount: file.file.relationCount,
        loose: file.file.loose,
    }
}

function polygonFeature(
    id: string,
    kind: CardsMapKind,
    coordinates: [number, number][][],
    props: Omit<CardsMapProperties, 'kind'>,
): CardsMapFeature {
    return {
        type: 'Feature',
        id,
        geometry: { type: 'Polygon', coordinates },
        properties: { kind, ...props },
    }
}

function pointFeature(
    id: string,
    kind: CardsMapKind,
    coordinates: [number, number],
    props: Omit<CardsMapProperties, 'kind'>,
): CardsMapFeature {
    return {
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates },
        properties: { kind, ...props },
    }
}

function makeMapper(projection: CardsProjection): Mapper {
    const scale = Math.max(projection.width / 160, projection.height / 110, 1)
    return {
        point: (point) => [
            (point.x - projection.width / 2) / scale,
            (projection.height / 2 - point.y) / scale,
        ],
    }
}

function pkgRect(pkg: ProjectedPackage, mapper: Mapper): [number, number][][] {
    return rectPolygon(pkg.x, pkg.y, pkg.width, pkg.height, mapper)
}

function fileRect(file: ProjectedFile, mapper: Mapper): [number, number][][] {
    return rectPolygon(file.x, file.y, file.width, file.height, mapper)
}

function rectPolygon(x: number, y: number, width: number, height: number, mapper: Mapper): [number, number][][] {
    const tl = mapper.point({ x, y })
    const tr = mapper.point({ x: x + width, y })
    const br = mapper.point({ x: x + width, y: y + height })
    const bl = mapper.point({ x, y: y + height })
    return [[tl, tr, br, bl, tl]]
}

function selectedFileFilter(): ExpressionSpecification {
    return [
        'all',
        ['==', ['get', 'kind'], 'file'],
        ['==', ['get', 'selected'], true],
    ] as unknown as ExpressionSpecification
}

function kindFilter(kind: CardsMapKind): ExpressionSpecification {
    return ['==', ['get', 'kind'], kind] as unknown as ExpressionSpecification
}

function matchedOpacity(matched: number, dimmed: number): ExpressionSpecification {
    return ['case', ['get', 'matched'], matched, dimmed] as unknown as ExpressionSpecification
}

function packageQueryText(pkg: ProjectedPackage): string {
    return [
        pkg.package.id,
        pkg.package.packageId,
        pkg.package.label,
        ...pkg.package.files.flatMap((file) => [file.id, file.name, file.packageLabel]),
    ].join(' ').toLowerCase()
}

function fileQueryText(file: ProjectedFile): string {
    return [
        file.file.id,
        file.file.name,
        file.file.packageLabel,
        file.file.packageId,
        file.file.dominantRelation?.type ?? '',
    ].join(' ').toLowerCase()
}

function matchesPackage(pkg: ProjectedPackage, query: string): boolean {
    if (!query) return true
    return packageQueryText(pkg).includes(query)
}

function matchesFile(file: ProjectedFile, query: string): boolean {
    if (!query) return true
    return fileQueryText(file).includes(query)
}

function normalizeQuery(value: string | undefined): string {
    return (value ?? '').trim().toLowerCase()
}
