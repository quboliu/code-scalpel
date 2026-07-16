import type {
    Paradigm,
    ParadigmAssetKind,
    ParadigmFrozenVersion,
} from '@/lib/api'

/** 货架卡与空间卡共用的卡壳：静息微影 + 顶端渐变发丝线 + hover 提升。 */
export const PARADIGM_CARD_CLASS =
    'cs-paradigm-hairline group relative flex min-h-[178px] w-full flex-col rounded-2xl border border-gray-200/80 bg-white p-4 text-left shadow-[0_1px_2px_rgb(16,24,40,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-200/70 hover:shadow-[0_12px_32px_-12px_rgb(37,99,235,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30 dark:border-gray-800 dark:bg-gray-950'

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

/**
 * 抽取管道产出的正文以 `# 标题` 开头，与页头/抽屉头的标题重复。
 * 仅当首个 H1 与标题 trim 全等时剥离，防误伤真实章节结构。
 */
export function stripLeadingTitleHeading(markdown: string, title?: string): string {
    if (!title) return markdown
    const match = markdown.match(/^\s*#\s+(.+?)\s*\r?\n/)
    if (!match || match[1].trim() !== title.trim()) return markdown
    return markdown.slice(match[0].length).replace(/^\s*\r?\n/, '')
}

export function paradigmMarkdownForDisplay(markdown: string, options?: { dedupeTitle?: string }): string {
    return normalizeParadigmEvidenceLinks(
        stripLeadingTitleHeading(stripParadigmFrontMatter(markdown), options?.dedupeTitle),
    )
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
