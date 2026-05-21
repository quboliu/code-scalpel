// SKILL.md 序列化 / 解析（task 202605210011-skill-editor-multiview）。
//
// frontmatter schema 与后端 internal/bootstrap/skill_md.go 的 skillMarkdownFrontmatter
// 严格对齐：name / description / allowed_tools / category / icon / color；
// `---` 之后的 markdown 正文即技能的 prompt。
//
// SKILL.md 是 freeform 技能的「有损视图」——它只表达上述字段，不涉及 steps /
// execution_mode / output_format / target_type / config / model。
//
// 不引入 YAML 库：frontmatter schema 固定且简单，这里手写最小序列化/解析。

export interface SkillMdFields {
    name: string
    description: string
    allowed_tools: string[]
    category: string
    icon: string
    color: string
    prompt: string
}

/** 把字符串序列化为带双引号的 YAML 标量，转义反斜杠/双引号/换行。 */
function yamlScalar(s: string): string {
    return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"'
}

/** 反转义双引号 YAML 标量。 */
function unquote(raw: string): string {
    const s = raw.trim()
    if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
        return s
            .slice(1, -1)
            .replace(/\\n/g, '\n')
            .replace(/\\"/g, '"')
            .replace(/\\\\/g, '\\')
    }
    return s
}

/** 把技能字段序列化为 SKILL.md 文本。 */
export function skillToMarkdown(f: SkillMdFields): string {
    const tools = f.allowed_tools.map((t) => yamlScalar(t)).join(', ')
    const lines: string[] = [
        '---',
        `name: ${yamlScalar(f.name)}`,
        `description: ${yamlScalar(f.description)}`,
        `allowed_tools: [${tools}]`,
        `category: ${yamlScalar(f.category)}`,
    ]
    if (f.icon) lines.push(`icon: ${yamlScalar(f.icon)}`)
    if (f.color) lines.push(`color: ${yamlScalar(f.color)}`)
    lines.push('---', '', f.prompt || '')
    return lines.join('\n')
}

/** 解析 frontmatter 的 flow 数组 `[a, b, c]`。 */
function parseFlowArray(raw: string): string[] {
    const s = raw.trim()
    const inner = s.startsWith('[') && s.endsWith(']') ? s.slice(1, -1) : s
    if (!inner.trim()) return []
    return inner
        .split(',')
        .map((x) => unquote(x))
        .filter((x) => x.length > 0)
}

/**
 * 解析 SKILL.md 文本为技能字段。
 *
 * 宽容解析：无 frontmatter 时整篇视为正文；frontmatter 中无法识别的行被忽略。
 * 因此始终返回字段对象，不抛错——严格的语法校验留给 JSON 视图。
 */
export function markdownToSkill(text: string): SkillMdFields {
    const empty: SkillMdFields = {
        name: '', description: '', allowed_tools: [], category: '',
        icon: '', color: '', prompt: '',
    }

    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
    if (!m) {
        return { ...empty, prompt: text.trim() }
    }

    const fields: SkillMdFields = { ...empty, prompt: (m[2] || '').trim() }
    for (const line of m[1].split(/\r?\n/)) {
        if (!line.trim()) continue
        const idx = line.indexOf(':')
        if (idx < 0) continue
        const key = line.slice(0, idx).trim()
        const rawVal = line.slice(idx + 1).trim()
        switch (key) {
            case 'name': fields.name = unquote(rawVal); break
            case 'description': fields.description = unquote(rawVal); break
            case 'category': fields.category = unquote(rawVal); break
            case 'icon': fields.icon = unquote(rawVal); break
            case 'color': fields.color = unquote(rawVal); break
            case 'allowed_tools': fields.allowed_tools = parseFlowArray(rawVal); break
        }
    }
    return fields
}
