// deck.gl 层构建（设计 D2）。节点=PolygonLayer（轴对齐矩形地块），道路=PathLayer，
// 文字=TextLayer。所有几何源自 typed array；层在 useMemo 内按数据版本构建，
// 非每帧重建——视口变化只走相机，accessor 仅在 data/updateTriggers 变更时重算（三高）。
import { PolygonLayer, PathLayer, TextLayer } from '@deck.gl/layers'
import type { Layer } from '@deck.gl/core'
import type { LowClarityLayer } from './types'
import type { FileBlockSet, RoadSet, LabelSetAgg } from './aggregate'
import {
    communityColor, roadColor, withAlpha,
    HIGHLIGHT, HIGHLIGHT_FILL, FILE_FILL, FILE_BORDER, COMMUNITY_BORDER,
    TRUNK_COLOR, LABEL_COLOR, type RGBA,
} from './colors'

function rectPolygon(x: number, y: number, w: number, h: number): number[][] {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
}

function indices(n: number): number[] {
    const out = new Array(n)
    for (let i = 0; i < n; i++) out[i] = i
    return out
}

// z0/z1 永驻层：社区色块 + 干道。任何档常画，平移兜底永不空白（D8）。
export function buildCommunityLayers(low: LowClarityLayer | null): Layer[] {
    if (!low) return []
    const out: Layer[] = []
    const cn = low.communityId.length
    if (cn > 0) {
        out.push(
            new PolygonLayer({
                id: 'community-blocks',
                data: indices(cn),
                getPolygon: (i: number) =>
                    rectPolygon(low.communityX[i], low.communityY[i], low.communityW[i], low.communityH[i]),
                getFillColor: (i: number) => communityColor(low.communityId[i]),
                getLineColor: COMMUNITY_BORDER,
                getLineWidth: 1,
                lineWidthUnits: 'pixels',
                stroked: true,
                filled: true,
                pickable: false,
            }),
        )
    }
    if (low.trunks.length > 0) {
        out.push(
            new PathLayer({
                id: 'trunks',
                data: low.trunks,
                positionFormat: 'XY',
                getPath: (t) => t.points, // 扁平 [x0,y0,...]，零再分配
                getColor: TRUNK_COLOR as RGBA,
                getWidth: (t) => Math.max(2, t.width),
                widthUnits: 'pixels',
                widthMinPixels: 2,
                capRounded: true,
                jointRounded: true,
                pickable: false,
            }),
        )
    }
    return out
}

// z2 街区层：文件地块 + 区内街道 + 标签。fadeOpacity 控换档淡入淡出（D7 150ms）。
export function buildFileLayers(params: {
    blocks: FileBlockSet
    roads: RoadSet
    labels: LabelSetAgg
    selectedId: string | null
    fadeOpacity: number
}): Layer[] {
    const { blocks, roads, labels, selectedId, fadeOpacity } = params
    const out: Layer[] = []
    const dim = selectedId ? 0.7 : 1 // 选中时其余降 30% 透明（D 基础交互）

    if (roads.paths.length > 0) {
        out.push(
            new PathLayer({
                id: 'streets',
                data: indices(roads.paths.length),
                opacity: fadeOpacity,
                positionFormat: 'XY',
                getPath: (i: number) => roads.paths[i], // 扁平 [x0,y0,...]，零再分配
                getColor: (i: number) => withAlpha(roadColor(roads.roadType[i]), dim),
                getWidth: (i: number) => Math.max(1, roads.width[i]),
                widthUnits: 'pixels',
                widthMinPixels: 1,
                capRounded: true,
                jointRounded: true,
                pickable: false,
                updateTriggers: { getColor: [selectedId] },
            }),
        )
    }

    if (blocks.n > 0) {
        out.push(
            new PolygonLayer({
                id: 'file-blocks',
                data: indices(blocks.n),
                opacity: fadeOpacity,
                getPolygon: (i: number) => rectPolygon(blocks.x[i], blocks.y[i], blocks.w[i], blocks.h[i]),
                getFillColor: (i: number): RGBA => {
                    if (selectedId && blocks.id[i] === selectedId) return HIGHLIGHT_FILL
                    return withAlpha(FILE_FILL, dim)
                },
                getLineColor: (i: number): RGBA => {
                    if (selectedId && blocks.id[i] === selectedId) return HIGHLIGHT
                    return withAlpha(FILE_BORDER, dim)
                },
                getLineWidth: (i: number) => (selectedId && blocks.id[i] === selectedId ? 2 : 1),
                lineWidthUnits: 'pixels',
                stroked: true,
                filled: true,
                pickable: true,
                autoHighlight: true,
                highlightColor: [...HIGHLIGHT.slice(0, 3), 80] as RGBA,
                updateTriggers: {
                    getFillColor: [selectedId],
                    getLineColor: [selectedId],
                    getLineWidth: [selectedId],
                },
            }),
        )
    }

    if (labels.text.length > 0) {
        out.push(
            new TextLayer({
                id: 'file-labels',
                data: indices(labels.text.length),
                opacity: fadeOpacity,
                getPosition: (i: number) => [labels.x[i], labels.y[i]],
                getText: (i: number) => labels.text[i],
                getSize: 12,
                sizeUnits: 'pixels',
                getColor: LABEL_COLOR as RGBA,
                getTextAnchor: 'middle',
                getAlignmentBaseline: 'center',
                fontFamily: 'Inter, system-ui, sans-serif',
                characterSet: 'auto',
                pickable: false,
            }),
        )
    }
    return out
}
