// deck.gl 层构建（R3：对齐参考图「建筑蓝图」风）。所有几何源自 typed array / 预生成多边形；
// 层在 useMemo 内按数据版本构建，相机变化只走相机、不重建层；选中态走 updateTriggers 不重建层
// （三高：交互 <16ms，避免每帧分配）。
//
// 参考图要素 → 层映射：
//   容器淡色块 + 左上图标 tab    → buildContainerLayers（PolygonLayer 圆角 tint + IconLayer tab盒 + TextLayer tab名）
//   白底圆角卡 + 标题/副标题/角标 → buildCardLayers（SolidPolygon 阴影 + PolygonLayer 圆角白卡 + 3×TextLayer）
//   正交圆角箭头边 + implements虚线 → buildEdgeLayers（PathLayer 实/虚 + IconLayer 箭头）
//   边线上 calls/imports 文案       → buildEdgeLabelLayers（TextLayer 贴线中点，白底 pill）
//   选中=琥珀描边                    → 卡片 getLineColor/getLineWidth updateTriggers[selectedId]
//   标签碰撞消解                    → CollisionFilterExtension（GPU 视口级，按 kind 优先级裁剪重叠）

import { PolygonLayer, SolidPolygonLayer, PathLayer, TextLayer, IconLayer } from '@deck.gl/layers'
import { PathStyleExtension, CollisionFilterExtension } from '@deck.gl/extensions'
import type { Layer } from '@deck.gl/core'
import type { LowClarityLayer } from './types'
import type { CardAgg, EdgeAgg, EdgeLabelAgg } from './aggregate'
import { getIconAtlas, ARROW_ICON_BY_DIR, ICON_TAB_BOX, roundedRectXY } from './geometry'
import {
    containerTint, semanticEdgeColor, isDashedClass, withAlpha,
    CARD_FILL, CARD_BORDER, CARD_SHADOW, CARD_TITLE, CARD_SUBTITLE, CARD_BADGE,
    HIGHLIGHT, HIGHLIGHT_FILL, TAB_BG, TAB_TEXT, EDGE_LABEL_TEXT, EDGE_LABEL_BG,
    type RGBA,
} from './colors'

const FONT = 'Inter, system-ui, sans-serif'
const CARD_PAD = 6
const LINE_H = 13
const CONTAINER_RADIUS_FRAC = 0.04

// 标签碰撞：共享一个 GPU 视口碰撞组，按优先级裁剪重叠（容器名 > 卡片标题 > 副标题 > 角标 > 边文案）。
// 单实例复用避免每次重建。容器 tab 不入碰撞（恒显，作为兜底导航标签）。
const collision = new CollisionFilterExtension()
const dashExt = new PathStyleExtension({ dash: true })
const COLLISION_GROUP = 'map-labels'
const PRIO_TITLE = 600
const PRIO_SUBTITLE = 400
const PRIO_BADGE = 300
const PRIO_EDGE = 200

function indices(n: number): number[] {
    const out = new Array(n)
    for (let i = 0; i < n; i++) out[i] = i
    return out
}

// ── 容器（社区/包）：淡色圆角块 + 左上图标 tab。低清层永驻，任何档常画（平移兜底永不空白）。
export function buildContainerLayers(low: LowClarityLayer | null): Layer[] {
    if (!low) return []
    const c = low.containers
    const n = c.id.length
    if (n === 0) return []
    const atlas = getIconAtlas()
    const out: Layer[] = [
        new PolygonLayer({
            id: 'container-fill',
            data: indices(n),
            positionFormat: 'XY',
            getPolygon: (i: number) => roundedContainer(c.x[i], c.y[i], c.w[i], c.h[i]),
            getFillColor: (i: number) => containerTint(c.id[i]).fill,
            getLineColor: (i: number) => withAlpha(containerTint(c.id[i]).accent, 0.45),
            getLineWidth: 1.5,
            lineWidthUnits: 'pixels',
            stroked: true,
            filled: true,
            pickable: false,
        }),
    ]
    // tab 图标盒（恒显，accent 着色）。
    if (atlas) {
        out.push(
            new IconLayer({
                id: 'container-tab-icon',
                data: indices(n),
                iconAtlas: atlas.atlas,
                iconMapping: atlas.mapping,
                getIcon: () => ICON_TAB_BOX,
                getPosition: (i: number) => [c.x[i], c.y[i]] as [number, number],
                getPixelOffset: [CARD_PAD + 5, CARD_PAD + 6],
                getSize: 13,
                sizeUnits: 'pixels',
                getColor: (i: number) => containerTint(c.id[i]).accent,
                pickable: false,
            }),
        )
    }
    // tab 名（白底 pill + accent 描边，恒显）。
    out.push(
        new TextLayer({
            id: 'container-tab-label',
            data: indices(n),
            getPosition: (i: number) => [c.x[i], c.y[i]] as [number, number],
            getText: (i: number) => c.label[i] ?? '',
            getSize: 12,
            sizeUnits: 'pixels',
            getColor: TAB_TEXT as RGBA,
            getTextAnchor: 'start',
            getAlignmentBaseline: 'top',
            getPixelOffset: [CARD_PAD + 16, CARD_PAD],
            fontFamily: FONT,
            fontWeight: 600,
            characterSet: 'auto',
            background: true,
            getBackgroundColor: TAB_BG as RGBA,
            backgroundPadding: [6, 3, 6, 3],
            getBorderColor: (i: number) => withAlpha(containerTint(c.id[i]).accent, 0.7),
            getBorderWidth: 1,
            pickable: false,
        }),
    )
    return out
}

function roundedContainer(x: number, y: number, w: number, h: number): Float64Array {
    return roundedRectXY(x, y, w, h, Math.min(w, h) * CONTAINER_RADIUS_FRAC)
}

// ── 边：正交圆角折线（实线/虚线分层）+ 端口箭头。区内街道（彩、细）vs 跨区干道（灰、粗）由
//    cross + weight 自动着色/定宽。idPrefix 区分 z2 区内 / trunk 干道层。
export function buildEdgeLayers(params: {
    edges: EdgeAgg
    fadeOpacity: number
    idPrefix: string
}): Layer[] {
    const { edges, fadeOpacity, idPrefix } = params
    if (edges.n === 0) return []
    const out: Layer[] = []
    const solidIdx: number[] = []
    const dashIdx: number[] = []
    for (let i = 0; i < edges.n; i++) {
        if (isDashedClass(edges.semanticClass[i])) dashIdx.push(i)
        else solidIdx.push(i)
    }
    const width = (i: number) => {
        const w = edges.cross[i] ? 2 + Math.log1p(edges.weight[i]) : 1 + Math.log1p(edges.weight[i]) * 0.6
        return Math.max(edges.cross[i] ? 2 : 1, w)
    }
    const color = (i: number): RGBA => withAlpha(semanticEdgeColor(edges.semanticClass[i], edges.cross[i]), fadeOpacity)

    if (solidIdx.length > 0) {
        out.push(
            new PathLayer({
                id: `${idPrefix}-edge-solid`,
                data: solidIdx,
                positionFormat: 'XY',
                getPath: (i: number) => edges.paths[i],
                getColor: color,
                getWidth: width,
                widthUnits: 'pixels',
                widthMinPixels: 1,
                capRounded: true,
                jointRounded: true,
                pickable: false,
                updateTriggers: { getColor: [fadeOpacity] },
            }),
        )
    }
    if (dashIdx.length > 0) {
        out.push(
            new PathLayer({
                id: `${idPrefix}-edge-dash`,
                data: dashIdx,
                positionFormat: 'XY',
                getPath: (i: number) => edges.paths[i],
                getColor: color,
                getWidth: width,
                widthUnits: 'pixels',
                widthMinPixels: 1,
                capRounded: false,
                jointRounded: true,
                getDashArray: [6, 4],
                dashJustified: true,
                extensions: [dashExt],
                pickable: false,
                updateTriggers: { getColor: [fadeOpacity] },
            }),
        )
    }
    // 端口箭头（恒定屏幕尺寸，按 arrow 枚举选 4 朝向精灵）。
    const atlas = getIconAtlas()
    if (atlas && edges.arrowN > 0) {
        out.push(
            new IconLayer({
                id: `${idPrefix}-edge-arrow`,
                data: indices(edges.arrowN),
                iconAtlas: atlas.atlas,
                iconMapping: atlas.mapping,
                getIcon: (i: number) => ARROW_ICON_BY_DIR[edges.arrowDir[i]] || ARROW_ICON_BY_DIR[1],
                getPosition: (i: number) => [edges.arrowX[i], edges.arrowY[i]] as [number, number],
                getSize: 11,
                sizeUnits: 'pixels',
                getColor: (i: number): RGBA => withAlpha(semanticEdgeColor(edges.arrowClass[i], edges.arrowCross[i]), fadeOpacity),
                pickable: false,
                updateTriggers: { getColor: [fadeOpacity] },
            }),
        )
    }
    return out
}

// ── 卡片：阴影 + 白底圆角卡 + 标题/副标题/角标。选中=琥珀描边（updateTriggers 不重建层）。
export function buildCardLayers(params: {
    cards: CardAgg
    selectedId: string | null
    fadeOpacity: number
}): Layer[] {
    const { cards, selectedId, fadeOpacity } = params
    if (cards.n === 0) return []
    const out: Layer[] = []

    // 阴影（偏移暗多边形，低 alpha）。
    out.push(
        new SolidPolygonLayer({
            id: 'card-shadow',
            data: indices(cards.n),
            positionFormat: 'XY',
            opacity: fadeOpacity,
            getPolygon: (i: number) => cards.shadowPoly[i],
            getFillColor: CARD_SHADOW as RGBA,
            pickable: false,
        }),
    )
    // 白卡 + 描边（选中琥珀）。pickable=true 供 MapGraphView 选中/双击。
    out.push(
        new PolygonLayer({
            id: 'card-fill',
            data: indices(cards.n),
            positionFormat: 'XY',
            opacity: fadeOpacity,
            getPolygon: (i: number) => cards.fillPoly[i],
            getFillColor: (i: number): RGBA =>
                selectedId && cards.id[i] === selectedId ? HIGHLIGHT_FILL : CARD_FILL,
            getLineColor: (i: number): RGBA =>
                selectedId && cards.id[i] === selectedId ? HIGHLIGHT : CARD_BORDER,
            getLineWidth: (i: number) => (selectedId && cards.id[i] === selectedId ? 2.5 : 1),
            lineWidthUnits: 'pixels',
            stroked: true,
            filled: true,
            pickable: true,
            autoHighlight: true,
            highlightColor: [...HIGHLIGHT.slice(0, 3), 60] as RGBA,
            updateTriggers: {
                getFillColor: [selectedId],
                getLineColor: [selectedId],
                getLineWidth: [selectedId],
            },
        }),
    )
    // 标题（粗体深色，左上）。
    out.push(
        new TextLayer({
            id: 'card-title',
            data: indices(cards.n),
            opacity: fadeOpacity,
            getPosition: (i: number) => [cards.tlx[i], cards.tly[i]] as [number, number],
            getText: (i: number) => cards.title[i],
            getSize: 12,
            sizeUnits: 'pixels',
            getColor: CARD_TITLE as RGBA,
            getTextAnchor: 'start',
            getAlignmentBaseline: 'top',
            getPixelOffset: [CARD_PAD, CARD_PAD],
            fontFamily: FONT,
            fontWeight: 700,
            characterSet: 'auto',
            collisionGroup: COLLISION_GROUP,
            collisionTestProps: { sizeScale: 2 },
            getCollisionPriority: PRIO_TITLE,
            extensions: [collision],
            pickable: false,
        }),
    )
    // 副标题（灰色小字，标题下方）。
    out.push(
        new TextLayer({
            id: 'card-subtitle',
            data: indices(cards.n),
            opacity: fadeOpacity,
            getPosition: (i: number) => [cards.tlx[i], cards.tly[i]] as [number, number],
            getText: (i: number) => cards.subtitle[i],
            getSize: 10,
            sizeUnits: 'pixels',
            getColor: CARD_SUBTITLE as RGBA,
            getTextAnchor: 'start',
            getAlignmentBaseline: 'top',
            getPixelOffset: [CARD_PAD, CARD_PAD + LINE_H],
            fontFamily: FONT,
            fontWeight: 400,
            characterSet: 'auto',
            collisionGroup: COLLISION_GROUP,
            collisionTestProps: { sizeScale: 2 },
            getCollisionPriority: PRIO_SUBTITLE,
            extensions: [collision],
            pickable: false,
        }),
    )
    // 角标（symbolCount，右上小字）。
    out.push(
        new TextLayer({
            id: 'card-badge',
            data: indices(cards.n),
            opacity: fadeOpacity,
            getPosition: (i: number) => [cards.trx[i], cards.tly[i]] as [number, number],
            getText: (i: number) => cards.badge[i],
            getSize: 9,
            sizeUnits: 'pixels',
            getColor: CARD_BADGE as RGBA,
            getTextAnchor: 'end',
            getAlignmentBaseline: 'top',
            getPixelOffset: [-CARD_PAD, CARD_PAD],
            fontFamily: FONT,
            fontWeight: 600,
            characterSet: 'auto',
            collisionGroup: COLLISION_GROUP,
            collisionTestProps: { sizeScale: 2 },
            getCollisionPriority: PRIO_BADGE,
            extensions: [collision],
            pickable: false,
        }),
    )
    return out
}

// ── 边语义文案（calls/imports/implements）：贴线中点，白底 pill，碰撞优先级最低。
export function buildEdgeLabelLayers(params: { labels: EdgeLabelAgg; fadeOpacity: number }): Layer[] {
    const { labels, fadeOpacity } = params
    if (labels.n === 0) return []
    return [
        new TextLayer({
            id: 'edge-label',
            data: indices(labels.n),
            opacity: fadeOpacity,
            getPosition: (i: number) => [labels.x[i], labels.y[i]] as [number, number],
            getText: (i: number) => labels.text[i],
            getSize: 10,
            sizeUnits: 'pixels',
            getColor: EDGE_LABEL_TEXT as RGBA,
            getTextAnchor: 'middle',
            getAlignmentBaseline: 'center',
            fontFamily: FONT,
            fontWeight: 500,
            characterSet: 'auto',
            background: true,
            getBackgroundColor: EDGE_LABEL_BG as RGBA,
            backgroundPadding: [4, 2, 4, 2],
            collisionGroup: COLLISION_GROUP,
            collisionTestProps: { sizeScale: 2 },
            getCollisionPriority: PRIO_EDGE,
            extensions: [collision],
            pickable: false,
        }),
    ]
}
