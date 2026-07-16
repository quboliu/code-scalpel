import type {
    Paradigm,
    ParadigmAssetKind,
    ParadigmFrozenVersion,
    ParadigmOrigin,
} from '@/lib/api'

export const PARADIGM_ORIGIN_CLASSES: Record<ParadigmOrigin, string> = {
    system: 'border-transparent bg-blue-50 text-blue-700',
    user: 'border-transparent bg-emerald-50 text-emerald-700',
    fusion: 'border-transparent bg-amber-50 text-amber-700',
}

/**
 * The identity row owns the live body while the versions endpoint contains
 * immutable snapshots. A changed live body is therefore one version ahead of
 * the newest snapshot; an identical body is the snapshot currently on screen.
 */
export function currentParadigmVersionNo(
    paradigm: Pick<Paradigm, 'body_markdown'>,
    versions: readonly Pick<ParadigmFrozenVersion, 'version_no' | 'body_markdown'>[],
): number {
    const latest = versions.reduce<Pick<ParadigmFrozenVersion, 'version_no' | 'body_markdown'> | null>(
        (current, version) => (!current || version.version_no > current.version_no ? version : current),
        null,
    )
    if (!latest) return 1
    return latest.body_markdown === paradigm.body_markdown ? latest.version_no : latest.version_no + 1
}

export function stripParadigmFrontMatter(markdown: string): string {
    if (!/^---\s*\r?\n/.test(markdown)) return markdown
    const match = markdown.match(/^---\s*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*\r?\n/)
    return match ? markdown.slice(match[0].length).trimStart() : markdown
}

/** Backend extraction evidence uses the API-model document route. */
export function normalizeParadigmEvidenceLinks(markdown: string): string {
    return markdown.replace(/(\]\()\/documents\//g, '$1/doc-collections/')
}

export function paradigmMarkdownForDisplay(markdown: string): string {
    return normalizeParadigmEvidenceLinks(stripParadigmFrontMatter(markdown))
}

export function paradigmAssetHref(kind: ParadigmAssetKind, id: string): string {
    switch (kind) {
        case 'codeset':
            return `/codesets/${id}`
        case 'document':
            return `/doc-collections/${id}`
        case 'diagram':
            return `/diagram-sets/${id}`
    }
}

/** 实例列表页与范式空间页互为镜像；两侧的翻转开关共用这一对映射。 */
export function instanceListHref(kind: ParadigmAssetKind): string {
    switch (kind) {
        case 'codeset':
            return '/codesets'
        case 'document':
            return '/doc-collections'
        case 'diagram':
            return '/diagram-sets'
    }
}

export function paradigmSpaceHref(kind: ParadigmAssetKind): string {
    return `/paradigms/${kind}`
}

export function shortAssetId(id: string): string {
    return id.length > 12 ? `${id.slice(0, 8)}…` : id
}
