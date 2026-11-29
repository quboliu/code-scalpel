import type { Project } from '@/lib/api'

export type SortKey = 'updated' | 'size' | 'name' | 'language'

export type CodesetProject = Project & {
    kind?: string
    analysis_status?: string
    analyzed_at?: string
    stats?: {
        entities_total?: number
        files?: number
        packages?: number
        loc?: number
    }
    file_count?: number
    languages?: Record<string, number>
    frameworks?: { name: string; entity_count?: number }[]
    has_tests?: boolean
    license?: string
    architecture?: { has_cyclic_packages?: boolean; cyclic_count?: number }
}

export const STATUS_TEXT: Record<string, string> = {
    analyzed: 'Analyzed',
    analyzing: 'Analyzing',
    failed: 'Failed',
    none: 'Not analyzed',
}
export const STATUS_ORDER = ['analyzed', 'analyzing', 'failed', 'none']
export const PROP_TEXT: Record<string, string> = {
    'has-tests': 'Has tests',
    cyclic: 'Has circular deps',
}
export const SOURCE_TEXT: Record<string, string> = {
    git_url: 'GitHub',
    zip_upload: 'Upload',
}
export const VIS_TEXT: Record<string, string> = {
    public: 'Public',
    private: 'Private',
}

// 语言色点 langColor / LANG_COLORS 已抽到 @/lib/lang-color（便于单测，task 202606051346）

const STDLIB = new Set([
    'bufio', 'bytes', 'context', 'encoding', 'errors', 'fmt', 'flag', 'io', 'strconv', 'strings', 'compress', 'fs', 'path',
    'os', 'sync', 'time', 'net', 'sort', 'math', 'reflect', 'regexp', 'unicode', 'hash', 'crypto', 'json', 'assert', 'util',
    'events', 'stream', 'buffer', 'process', 'http', 'https', 'url', 'querystring', 'child_process', 'log', 'runtime',
    'testing', 'unsafe', 'syscall', 'container', 'mime', 'text', 'html', 'image', 'database', 'archive', 'index',
])

export function cleanFrameworks(frameworks: { name: string; entity_count?: number }[]): { name: string; entity_count: number }[] {
    const out: { name: string; entity_count: number }[] = []
    const seen = new Set<string>()
    for (const framework of frameworks) {
        const name = (framework.name || '').replace(/^node:/, '').trim()
        const key = name.toLowerCase()
        if (!name || name.length < 2) continue
        if (['<global>', '.', '..', '@'].includes(name)) continue
        if (/[/:.]/.test(name)) continue
        if (/-[0-9a-f]{6,}$/.test(name)) continue
        if (STDLIB.has(key)) continue
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ name, entity_count: framework.entity_count ?? 0 })
    }
    return out.sort((a, b) => b.entity_count - a.entity_count)
}

export function countFacet(
    projects: CodesetProject[],
    valuesOf: (project: CodesetProject) => string[],
    order?: string[],
): { value: string; count: number }[] {
    const counts = new Map<string, number>()
    for (const project of projects) {
        for (const value of valuesOf(project)) {
            if (!value) continue
            counts.set(value, (counts.get(value) || 0) + 1)
        }
    }
    return Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) =>
            order
                ? order.indexOf(a.value) - order.indexOf(b.value)
                : b.count - a.count || a.value.localeCompare(b.value),
        )
}

export function languageValues(project: CodesetProject): string[] {
    const languages = Object.keys(project.languages || {})
    if (languages.length) return languages
    return [project.language || 'text']
}

export function propValues(project: CodesetProject): string[] {
    return [
        ...(project.has_tests ? ['has-tests'] : []),
        ...(project.architecture?.has_cyclic_packages ? ['cyclic'] : []),
    ]
}

export function enrichProject(project: Project): CodesetProject {
    const raw = project as CodesetProject
    return {
        ...raw,
        frameworks: cleanFrameworks(raw.frameworks || []),
    }
}

export function statusColor(status: string) {
    if (status === 'analyzed') return '#10b981'
    if (status === 'analyzing') return '#f59e0b'
    if (status === 'failed') return '#ef4444'
    return '#9ca3af'
}

export function formatCompactCount(value: number) {
    if (value >= 1000) {
        return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`
    }
    return String(value)
}

export function entitiesOf(project: CodesetProject) {
    return project.stats?.entities_total ?? 0
}

export function filesOf(project: CodesetProject) {
    return project.file_count ?? project.stats?.files ?? 0
}
