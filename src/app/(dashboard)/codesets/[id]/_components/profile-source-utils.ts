import type { CSSProperties } from 'react'

import type { FileNode } from '@/lib/api'
import { FILE_BROWSER_THEME_VARS, resolveRelativePath } from '@/components/file-browser'

export const PROFILE_HEADING_PREFIX = 'profile-card-heading-'

export type SourcePreviewTarget = {
    path: string
    requestedPath?: string
    line?: number
    column?: number
    placement?: SourcePreviewPlacement
}

export type SourcePreviewPlacement = {
    left: number
    top: number
    width: number
    height: number
}

export const PROFILE_SOURCE_PREVIEW_THEME = {
    ...FILE_BROWSER_THEME_VARS,
    '--cm-fg': '#d8dee9',
    '--cm-comment': '#7f8ea3',
    '--cm-keyword': '#82aaff',
    '--cm-string': '#c3e88d',
    '--cm-number': '#f78c6c',
    '--cm-func': '#c792ea',
    '--cm-type': '#89ddff',
    '--cm-prop': '#80cbc4',
    '--cm-punc': '#a6accd',
} as CSSProperties

export function sortFileNodes(nodes: FileNode[] | undefined) {
    return [...(nodes || [])].sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
        return a.name.localeCompare(b.name)
    })
}

export function fileLeaf(path: string) {
    return path.split('/').filter(Boolean).pop() || path
}

function isUuidSegment(segment: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)
}

export function readableProfilePath(path?: string) {
    const fallback = 'profile/project-profile.md'
    if (!path) return fallback
    const parts = path.replace(/^\/+/, '').split('/').filter(Boolean)
    if (parts.length >= 3 && parts[0] === 'artifacts' && isUuidSegment(parts[1])) {
        return parts.slice(2).join('/') || fallback
    }
    const uuidIndex = parts.findIndex(isUuidSegment)
    if (uuidIndex >= 0) {
        const readable = parts.filter((_, index) => index !== uuidIndex).join('/')
        return readable || fallback
    }
    return parts.join('/') || fallback
}

export function resolveProfileSourcePath(path: string, knownPaths: Set<string>) {
    const normalized = path.trim().replace(/^\/+/, '')
    if (!normalized || knownPaths.size === 0) return normalized
    return resolveRelativePath(normalized, knownPaths) || normalized
}

function clampNumber(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max)
}

export function buildSourcePreviewPlacement({
    anchor,
    markdownBody,
    scrollContainer,
}: {
    anchor?: HTMLElement | null
    markdownBody?: HTMLElement | null
    scrollContainer?: HTMLElement | null
}): SourcePreviewPlacement | undefined {
    if (typeof window === 'undefined') return undefined

    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const margin = 18
    const bodyRect = markdownBody?.getBoundingClientRect()
    const scrollRect = scrollContainer?.getBoundingClientRect()
    const anchorRect = anchor?.getBoundingClientRect()
    const maxViewportWidth = Math.max(280, viewportWidth - margin * 2)
    const width = clampNumber(bodyRect?.width || Math.min(720, maxViewportWidth), 280, maxViewportWidth)
    const left = clampNumber(bodyRect?.left ?? margin, margin, Math.max(margin, viewportWidth - width - margin))
    const naturalHeight = Math.round(width * 0.75)
    const maxViewportHeight = Math.max(260, viewportHeight - margin * 2)
    let height = clampNumber(naturalHeight, 260, Math.min(720, maxViewportHeight))
    let top = anchorRect ? anchorRect.bottom + 4 : (scrollRect?.top ?? 88) + 14

    const availableBelow = viewportHeight - top - margin
    if (availableBelow < height) {
        if (availableBelow >= 220) {
            height = availableBelow
        } else {
            top = Math.max(margin, viewportHeight - height - margin)
        }
    }

    return {
        left,
        top: Math.max(margin, top),
        width,
        height,
    }
}
