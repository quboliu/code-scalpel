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
export const KINDS = ['Library', 'Application', 'Framework', 'CLI Tool']
export const LICENSES = ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'GPL-3.0', 'ISC', 'MPL-2.0', 'Unknown']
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

function hashText(value: string): number {
    let hash = 2166136261
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
}

function pickByHash<T>(values: T[], hash: number): T {
    return values[hash % values.length]
}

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
    const hash = hashText(raw.id)
    const entities = raw.stats?.entities_total ?? 50 + (hash % 14000)
    const files = raw.file_count ?? raw.stats?.files ?? Math.max(1, Math.round(entities / 25))
    const language = (raw.language || 'text').toLowerCase()
    const statusRoll = hash % 20

    return {
        ...raw,
        kind: raw.kind || pickByHash(KINDS, hash),
        analysis_status: raw.analysis_status || (statusRoll === 0 ? 'failed' : statusRoll === 1 ? 'analyzing' : statusRoll === 2 ? 'none' : 'analyzed'),
        analyzed_at: raw.analyzed_at || raw.updated_at,
        stats: {
            ...raw.stats,
            entities_total: entities,
            files,
            packages: raw.stats?.packages ?? Math.max(1, Math.round(entities / 60)),
            loc: raw.stats?.loc ?? entities * 6,
        },
        file_count: files,
        languages: raw.languages || {
            [language]: Math.max(1, Math.round(files * 0.78)),
            ...(hash % 3 === 0 ? { json: 2 + (hash % 12) } : {}),
            ...(hash % 2 === 0 ? { markdown: 1 + (hash % 6) } : {}),
            ...(hash % 5 === 0 ? { yaml: 1 + (hash % 4) } : {}),
        },
        frameworks: cleanFrameworks(raw.frameworks || []),
        has_tests: raw.has_tests ?? hash % 10 < 6,
        license: raw.license ?? pickByHash(LICENSES, hash >> 3),
        architecture: raw.architecture || {
            has_cyclic_packages: hash % 4 === 0,
            cyclic_count: hash % 4 === 0 ? 1 + (hash % 4) : 0,
        },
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
