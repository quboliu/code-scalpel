import type { DiagramParadigmVersion } from '@/lib/api'

export function createEmptyDiagramParadigmMarkdown(title = '未命名图范式') {
    return `# ${title}

## 总纲
（待填写）

## 图结构规范
（待填写：节点类型、边类型、层级关系）

## 格式规范
（待填写：引擎惯用语法、命名风格、注释规范）

## 范例说明
（待填写）

## Agent 元信息（可选）
（待填写）
`
}

export function firstMarkdownParagraph(markdown?: string) {
    for (const line of (markdown ?? '').split('\n')) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        return trimmed.replace(/^[-*]\s+/, '').slice(0, 180)
    }
    return ''
}

export function sortVersions(versions: DiagramParadigmVersion[]) {
    return [...versions].sort((a, b) => b.version_no - a.version_no)
}
