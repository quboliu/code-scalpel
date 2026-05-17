/**
 * LLM 结果修复 —— JSON / XML 结构补全。
 *
 * Adapted from smart-draw (https://github.com/liujuntao123/smart-draw)
 * Original file: lib/fixUnclosed.js (370 行)
 * License: PolyForm Noncommercial 1.0.0 (non-commercial use only)
 * Modifications: 精简 + TypeScript 化，仅保留 fixUnclosedJSON / fixUnclosedXML 两个核心函数。
 * 完整箭头几何优化 (optimizeArrows.js) 留 Phase 5。
 */

/** 去掉 JSON 末尾多余的逗号：`,]` `,}` → `]` `}` */
export function stripTrailingCommas(text: string): string {
    return text.replace(/,(\s*[}\]])/g, '$1')
}

/**
 * 用括号栈扫描，遇到未匹配的右括号在前面补对应左括号，
 * 末尾按栈反向补齐右括号。能处理 LLM 截断 / 漏闭合的常见情形。
 *
 * 字符串内部（"..."）跳过，避免误判 JSON 字符串里的 { } [ ]。
 */
export function fixUnclosedJSON(input: string): string {
    if (!input) return input
    let s = stripTrailingCommas(input.trim())

    const stack: string[] = []
    const open = new Set(['{', '['])
    const close = new Set(['}', ']'])
    const pair: Record<string, string> = { '{': '}', '[': ']', '}': '{', ']': '[' }
    const result: string[] = []
    let inString = false
    let escape = false

    for (let i = 0; i < s.length; i++) {
        const c = s[i]
        if (inString) {
            result.push(c)
            if (escape) {
                escape = false
            } else if (c === '\\') {
                escape = true
            } else if (c === '"') {
                inString = false
            }
            continue
        }
        if (c === '"') {
            inString = true
            result.push(c)
            continue
        }
        if (open.has(c)) {
            stack.push(c)
            result.push(c)
            continue
        }
        if (close.has(c)) {
            if (stack.length && stack[stack.length - 1] === pair[c]) {
                stack.pop()
                result.push(c)
            } else {
                // 不匹配的闭：先补一个对应的开放
                result.push(pair[c])
                stack.pop()
                result.push(c)
            }
            continue
        }
        result.push(c)
    }

    // 末尾补齐
    while (stack.length) {
        const opener = stack.pop()!
        result.push(pair[opener])
    }

    return stripTrailingCommas(result.join(''))
}

/**
 * 简化的 XML 标签补全 —— 跟踪 stack，末尾补未闭合标签。
 * 不处理自闭合 `<br/>` (已闭合)、CDATA、注释。
 */
export function fixUnclosedXML(input: string): string {
    if (!input) return input
    const stack: string[] = []
    const tagRe = /<\/?([A-Za-z_][\w.-]*)(?:\s[^<>]*)?\/?>/g
    let m: RegExpExecArray | null
    while ((m = tagRe.exec(input)) !== null) {
        const raw = m[0]
        const name = m[1]
        if (raw.endsWith('/>')) continue // self-closing
        if (raw.startsWith('</')) {
            // 关闭：弹栈直到匹配
            const idx = stack.lastIndexOf(name)
            if (idx >= 0) stack.length = idx
        } else {
            stack.push(name)
        }
    }
    if (stack.length === 0) return input
    const closing = stack
        .reverse()
        .map((t) => `</${t}>`)
        .join('')
    return input + closing
}

/** JSON.parse with auto-repair fallback。失败返回 null，不抛错 */
export function safeParseJSON<T = unknown>(input: string): T | null {
    try {
        return JSON.parse(input) as T
    } catch {
        try {
            return JSON.parse(fixUnclosedJSON(input)) as T
        } catch {
            return null
        }
    }
}
