export interface SkillCover {
    id: string
    name: string
    src: string
}

export interface SkillCoverable {
    id?: string
    slug?: string
    category?: string
    config?: string | Record<string, unknown>
}

export const SKILL_COVERS: SkillCover[] = [
    { id: 'matrix-scan', name: '矩阵扫描', src: '/skill-covers/matrix-scan.svg' },
    { id: 'call-graph', name: '调用图谱', src: '/skill-covers/call-graph.svg' },
    { id: 'diff-layers', name: '变更分层', src: '/skill-covers/diff-layers.svg' },
    { id: 'terminal-grid', name: '终端网格', src: '/skill-covers/terminal-grid.svg' },
    { id: 'data-flow', name: '数据流线', src: '/skill-covers/data-flow.svg' },
    { id: 'artifact-forge', name: '制品锻造', src: '/skill-covers/artifact-forge.svg' },
    { id: 'doc-slice', name: '文档切片', src: '/skill-covers/doc-slice.svg' },
    { id: 'security-weave', name: '安全编织', src: '/skill-covers/security-weave.svg' },
]

const COVER_IDS = new Set(SKILL_COVERS.map((cover) => cover.id))

function hashString(input: string): number {
    let hash = 2166136261
    for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
}

export function getConfiguredSkillCoverId(config: string | Record<string, unknown> | undefined): string {
    try {
        const parsed = typeof config === 'string'
            ? JSON.parse(config || '{}') as unknown
            : config
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return ''
        const cover = (parsed as Record<string, unknown>).cover
        return typeof cover === 'string' && COVER_IDS.has(cover) ? cover : ''
    } catch {
        return ''
    }
}

export function getSkillCoverById(id: string): SkillCover | undefined {
    return SKILL_COVERS.find((cover) => cover.id === id)
}

export function getDefaultSkillCover(skill: SkillCoverable): SkillCover {
    const seed = `${skill.category || 'custom'}:${skill.slug || skill.id || 'skill'}`
    return SKILL_COVERS[hashString(seed) % SKILL_COVERS.length]
}

export function getSkillCover(skill: SkillCoverable): SkillCover {
    const configured = getConfiguredSkillCoverId(skill.config)
    return getSkillCoverById(configured) || getDefaultSkillCover(skill)
}
