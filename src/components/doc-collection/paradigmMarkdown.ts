import type { ParadigmDoc, ParadigmVersion } from '@/lib/api'

export const PARADIGM_SCHEMA_VERSION = 1

export function createEmptyParadigmMarkdown(title = '未命名范式') {
    return `# ${title}

## 总纲
（待填写）

## 谋篇布局
（待填写）

## 格式规范
（待填写）

## 论证范式
（待填写）

## 提纲（可选）
（待填写）

## Agent 元信息（可选）
（待填写）
`
}

export function versionMarkdown(version: ParadigmVersion | null | undefined, title: string) {
    if (version?.body_markdown?.trim()) return version.body_markdown
    return paradigmToMarkdown(version?.paradigm, title)
}

export function paradigmToMarkdown(paradigm: ParadigmDoc | undefined, title: string) {
    if (!paradigm) return createEmptyParadigmMarkdown(title || '未命名范式')
    return [
        `# ${title || '未命名范式'}`,
        '',
        '## 总纲',
        paradigm.guidance || '',
        '',
        '## 谋篇布局',
        joinBlocks([
            paradigm.structure_paradigm?.summary,
            bulletList(paradigm.structure_paradigm?.progression),
            bulletList(paradigm.structure_paradigm?.section_roles?.map((role) => `${role.title || '未命名章节'}：${role.purpose || ''}`)),
        ]),
        '',
        '## 格式规范',
        joinBlocks([
            paradigm.format_rules?.summary,
            bulletList([
                ...(paradigm.format_rules?.tone ?? []).map((item) => `语气：${item}`),
                paradigm.format_rules?.heading_style ? `标题：${paradigm.format_rules.heading_style}` : '',
                paradigm.format_rules?.paragraph_style ? `段落：${paradigm.format_rules.paragraph_style}` : '',
                paradigm.format_rules?.lists_tables ? `列表/表格：${paradigm.format_rules.lists_tables}` : '',
                ...(paradigm.format_rules?.must ?? []).map((item) => `必须：${item}`),
                ...(paradigm.format_rules?.avoid ?? []).map((item) => `避免：${item}`),
            ]),
        ]),
        '',
        '## 论证范式',
        joinBlocks([
            paradigm.reasoning_pattern?.summary,
            bulletList([
                ...(paradigm.reasoning_pattern?.claim_flow ?? []).map((item) => `论点流：${item}`),
                ...(paradigm.reasoning_pattern?.evidence_policy ?? []).map((item) => `证据：${item}`),
                paradigm.reasoning_pattern?.tradeoff_style ? `取舍：${paradigm.reasoning_pattern.tradeoff_style}` : '',
                paradigm.reasoning_pattern?.counterargument_handling ? `反方处理：${paradigm.reasoning_pattern.counterargument_handling}` : '',
            ]),
        ]),
        '',
        '## 提纲（可选）',
        paradigm.outline?.enabled
            ? bulletList(paradigm.outline.sections?.map((section) => `H${section.level || 2} ${section.title || '未命名章节'}：${section.purpose || ''}`))
            : '',
        '',
        '## Agent 元信息（可选）',
        joinBlocks([
            paradigm.agent_meta?.summary,
            bulletList([
                ...(paradigm.agent_meta?.applicability?.use_when ?? []).map((item) => `适用：${item}`),
                ...(paradigm.agent_meta?.applicability?.avoid_when ?? []).map((item) => `避免：${item}`),
                ...(paradigm.agent_meta?.constraints?.must ?? []).map((item) => `必须：${item}`),
                ...(paradigm.agent_meta?.constraints?.should ?? []).map((item) => `建议：${item}`),
                ...(paradigm.agent_meta?.constraints?.avoid ?? []).map((item) => `避免：${item}`),
                ...(paradigm.agent_meta?.style_profile?.tone ?? []).map((item) => `语气：${item}`),
                ...(paradigm.agent_meta?.style_profile?.format ?? []).map((item) => `格式：${item}`),
                ...(paradigm.agent_meta?.style_profile?.evidence ?? []).map((item) => `证据：${item}`),
            ]),
        ]),
        '',
    ].join('\n')
}

export function bulletList(items?: Array<string | undefined>) {
    const clean = (items ?? []).map((item) => item?.trim()).filter(Boolean)
    return clean.map((item) => `- ${item}`).join('\n')
}

export function joinBlocks(blocks: Array<string | undefined>) {
    return blocks.map((block) => block?.trim()).filter(Boolean).join('\n\n')
}

export function paradigmMarkdownSummary(markdown?: string) {
    for (const line of (markdown ?? '').split('\n')) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        return trimmed.replace(/^[-*]\s+/, '').slice(0, 180)
    }
    return ''
}

export function sortVersions(versions: ParadigmVersion[]) {
    return [...versions].sort((a, b) => b.version_no - a.version_no)
}

export function errorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) return error.message
    return fallback
}
