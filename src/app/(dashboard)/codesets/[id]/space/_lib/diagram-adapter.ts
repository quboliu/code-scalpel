'use client'

import type { EngineAdapter } from '@/app/(dashboard)/workbench/draw/lib/engines/types'
import { d2Adapter } from '@/app/(dashboard)/workbench/draw/lib/engines/d2'
import { drawioAdapter } from '@/app/(dashboard)/workbench/draw/lib/engines/drawio'
import { excalidrawAdapter } from '@/app/(dashboard)/workbench/draw/lib/engines/excalidraw'
import { deserializeExcalidraw } from '@/app/(dashboard)/workbench/draw/lib/engines/excalidraw-serde'
// task 202605241200-space-ux-polish: graphviz preview joins the
// SpaceDiagramKind family; reuse the same engine adapter the draw
// workbench already loads via the registry.
import { graphvizAdapter } from '@/app/(dashboard)/workbench/draw/lib/engines/graphviz'
import { type SpaceDiagramKind } from './file-kind'

export type DiagramValidationResult = {
    valid: boolean
    message?: string
}

export type DiagramState = {
    adapter: EngineAdapter
    defaultSource: string
    source: string
    displayMode: 'source' | 'canvas'
    invalidSource: DiagramValidationResult
    canvasKey: string
    initialData: unknown
}

const CANVAS_MAX_BYTES = 1024 * 1024

function isJsonParseErrorLike(value: string): boolean {
    try {
        JSON.parse(value)
        return false
    } catch {
        return true
    }
}

function sanitizeSource(raw: string | undefined, defaultSource: string): string {
    const fallback = defaultSource.trim()
    return (raw ?? '').trim() || fallback
}

function validateDrawio(source: string): DiagramValidationResult {
    if (!source.trim()) return { valid: false, message: 'drawio 源码为空' }
    if (/<mxGraphModel\b/.test(source)) return { valid: true }
    return { valid: false, message: '缺少 <mxGraphModel> 根节点，文件可能损坏' }
}

function validateExcalidraw(source: string): DiagramValidationResult {
    if (!source.trim()) return { valid: false, message: 'excalidraw 源码为空' }
    if (isJsonParseErrorLike(source)) {
        return { valid: false, message: 'JSON 不合法，请先修复后再切回画布' }
    }
    const parsed = JSON.parse(source)
    if (!parsed || typeof parsed !== 'object') {
        return { valid: false, message: 'excalidraw 数据应为对象' }
    }
    if (!Array.isArray((parsed as { elements?: unknown[] }).elements)) {
        return { valid: false, message: 'elements 字段缺失' }
    }
    return { valid: true }
}

function validateD2(source: string): DiagramValidationResult {
    if (!source.trim()) return { valid: false, message: 'd2 源码为空' }
    if (new Blob([source]).size > CANVAS_MAX_BYTES) {
        return { valid: false, message: 'd2 源码超 1MB inline 限制，请缩短或拆分内容' }
    }
    return { valid: true }
}

function getAdapter(kind: SpaceDiagramKind): EngineAdapter {
    switch (kind) {
        case 'drawio':
            return drawioAdapter
        case 'excalidraw':
            return excalidrawAdapter
        case 'graphviz':
            return graphvizAdapter
        case 'd2':
        default:
            return d2Adapter
    }
}

function toCanvasSource(kind: SpaceDiagramKind, source: string): unknown {
    const normalized = sanitizeSource(source, getAdapter(kind).defaultSource)
    if (kind === 'excalidraw') {
        return deserializeExcalidraw(normalized)
    }
    return normalized
}

function buildCanvasKey(kind: SpaceDiagramKind, filePath: string): string {
    return `${kind}-${filePath}`
}

export function shouldUseCanvasFallback(source: string, kind: SpaceDiagramKind): DiagramValidationResult {
    const adapter = getAdapter(kind)
    return kind === 'drawio'
        ? validateDrawio(source)
        : kind === 'excalidraw'
            ? validateExcalidraw(source)
            : validateD2(source)

}

export function normalizeDiagramSource(kind: SpaceDiagramKind, source: string): string {
    return sanitizeSource(source, getAdapter(kind).defaultSource)
}

export function resolveSpaceDiagramState(kind: SpaceDiagramKind, filePath: string, source: string): DiagramState {
    const adapter = getAdapter(kind)
    const normalized = sanitizeSource(source, adapter.defaultSource)
    const invalidSource = kind === 'drawio'
        ? validateDrawio(normalized)
        : kind === 'excalidraw'
            ? validateExcalidraw(normalized)
            : validateD2(normalized)

    const initialData = invalidSource.valid ? toCanvasSource(kind, normalized) : toCanvasSource(kind, adapter.defaultSource)

    return {
        adapter,
        defaultSource: adapter.defaultSource,
        source: normalized,
        displayMode: 'canvas',
        invalidSource,
        canvasKey: buildCanvasKey(kind, filePath),
        initialData,
    }
}

export function getDiagramFileKindFromPath(filePath: string): SpaceDiagramKind | null {
    if (filePath.endsWith('.drawio')) return 'drawio'
    if (filePath.endsWith('.excalidraw')) return 'excalidraw'
    if (filePath.endsWith('.d2')) return 'd2'
    return null
}
