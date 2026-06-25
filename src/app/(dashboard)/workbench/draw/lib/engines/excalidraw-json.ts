/**
 * LLM 产出的 excalidraw JSON 容错解析。
 *
 * LLM 偶发产出畸形 JSON：多余 markdown fence、未闭合的引号/括号、尾逗号、
 * 数组里漏写对象大括号（["k":1] 应为 [{"k":1}]）。直接 JSON.parse 会失败，
 * 导致整张图丢失。本模块在 parse 失败时做「尽力而为」的修复后重试。
 *
 * 算法思想吸收自参考仓库 smart-excalidraw-next 的 lib/json-repair.js
 * （MIT 协议），按本项目 TypeScript 风格重写。与参考仓库的差异：
 *  - 不引入 jsonrepair npm 包（参考仓库把它作为 optional 依赖；本项目约束
 *    不新增依赖，纯算法版本已覆盖 LLM 绝大多数畸形输出）。
 *  - 失败时返回 { ok:false } 而非抛异常，由调用方安全降级。
 */

/** safeParseExcalidrawJson 的返回类型：成功带 value，失败仅 ok:false。 */
export type ParseResult = { ok: true; value: unknown } | { ok: false }

/** 去掉首尾的 markdown 代码围栏（```json / ```js / ``` 等）。 */
function stripCodeFences(text: string): string {
    let s = text.trim()
    s = s.replace(/^```(?:json|javascript|js)?\s*\n?/i, '')
    s = s.replace(/\n?```\s*$/i, '')
    return s.trim()
}

/**
 * 去掉所有「紧贴 ] 或 } 之前」的尾逗号（如 [1,2,] / {"a":1,}）。
 * 字符串内部的逗号不受影响 —— 用一个轻量字符串状态机扫描。
 * LLM 产出的 JSON 经常带这类内部尾逗号，标准 JSON.parse 会因此失败。
 */
function stripTrailingCommas(input: string): string {
    let out = ''
    let inString = false
    let escape = false
    for (let i = 0; i < input.length; i++) {
        const ch = input[i]
        if (inString) {
            out += ch
            if (escape) {
                escape = false
            } else if (ch === '\\') {
                escape = true
            } else if (ch === '"') {
                inString = false
            }
            continue
        }
        if (ch === '"') {
            inString = true
            out += ch
            continue
        }
        if (ch === ',') {
            // 向后看：跳过空白后若是 ] 或 }，则这个逗号是尾逗号，丢弃。
            const next = findNextNonWsIndex(input, i + 1)
            if (next !== -1 && (input[next] === ']' || input[next] === '}')) {
                continue
            }
        }
        out += ch
    }
    return out
}

/** 从 from 起找到第一个非空白字符的下标，找不到返回 -1。 */
function findNextNonWsIndex(str: string, from: number): number {
    for (let i = from; i < str.length; i++) {
        if (!/\s/.test(str[i])) return i
    }
    return -1
}

/**
 * 给定一个带引号字符串 token 的开引号下标 quoteIdx，返回其闭引号的下标；
 * 字符串未闭合返回 -1。
 */
function findClosingQuote(str: string, quoteIdx: number): number {
    let escape = false
    for (let i = quoteIdx + 1; i < str.length; i++) {
        const ch = str[i]
        if (escape) {
            escape = false
            continue
        }
        if (ch === '\\') {
            escape = true
            continue
        }
        if (ch === '"') return i
    }
    return -1
}

/**
 * 判断数组 '[' 之后是否直接跟了一个「对象键」却漏写了 '{' —— 即 ["k":1] 这类。
 * 若是，调用方应补一个 '{'。
 *
 * 识别规则：'[' 后第一个非空白 token 若是带引号字符串，且其闭引号之后第一个
 * 非空白字符是 ':'（即 "key": 模式），判定为漏写大括号；未加引号的标识符开头
 * 同样视为对象键。
 */
function looksLikeMissingObjectAfterArray(str: string, from: number): boolean {
    for (let i = from; i < str.length; i++) {
        const ch = str[i]
        if (/\s/.test(ch)) continue
        if (ch === ']' || ch === '{' || ch === ',') return false
        if (ch === '"') {
            const close = findClosingQuote(str, i)
            if (close === -1) return false
            const next = findNextNonWsIndex(str, close + 1)
            return next !== -1 && str[next] === ':'
        }
        // 未加引号的标识符开头 —— 也视为漏写大括号的对象键
        if (/[_A-Za-z]/.test(ch)) return true
        return false
    }
    return false
}

/**
 * 修复未闭合的 JSON：提取首个 JSON 块、用栈补齐未闭合的引号/括号、去尾逗号、
 * 修正数组漏写大括号的情况。保守策略：只补、不删除已有结构。
 */
export function repairJsonClosure(input: string): string {
    const source = stripCodeFences(input)

    // 定位第一个 '{' 或 '[' 作为 JSON 起点。
    let start = -1
    for (let i = 0; i < source.length; i++) {
        const c = source[i]
        if (c === '{' || c === '[') {
            start = i
            break
        }
    }
    if (start === -1) return source

    let inString = false
    let escape = false
    const stack: string[] = []
    let out = ''
    let insertedObjectAfterArrayStart = false

    for (let i = start; i < source.length; i++) {
        const ch = source[i]
        out += ch

        if (inString) {
            if (escape) {
                escape = false
                continue
            }
            if (ch === '\\') {
                escape = true
                continue
            }
            if (ch === '"') inString = false
            continue
        }

        if (ch === '"') {
            inString = true
            continue
        }
        if (ch === '{') {
            stack.push('}')
            continue
        }
        if (ch === '[') {
            stack.push(']')
            // 启发式：'[' 后若直接跟「对象键」却漏了 '{'，补一个。仅补一次。
            if (!insertedObjectAfterArrayStart) {
                const nextIdx = findNextNonWsIndex(source, i + 1)
                if (nextIdx !== -1 && looksLikeMissingObjectAfterArray(source, nextIdx)) {
                    out += '{'
                    stack.push('}')
                    insertedObjectAfterArrayStart = true
                }
            }
            continue
        }
        if (ch === '}' || ch === ']') {
            if (stack.length && stack[stack.length - 1] === ch) {
                stack.pop()
            }
            // 根结构闭合后停止收集，丢弃尾部多余文字。
            if (stack.length === 0) break
        }
    }

    // 字符串未闭合 → 补一个引号。
    if (inString) out += '"'

    // 按栈补齐所有未闭合的括号。
    while (stack.length) out += stack.pop()

    // 统一清除所有「紧贴 ] / } 之前」的尾逗号（如 [1,2,] / {"a":1,} / [1,2,）。
    out = stripTrailingCommas(out)

    return out
}

/**
 * 安全解析 excalidraw JSON：先去 fence 直接 parse，失败则用 repairJsonClosure
 * 修复后重试。两次都失败返回 { ok:false }，由调用方安全降级（返回空场景）。
 */
export function safeParseExcalidrawJson(text: string): ParseResult {
    if (typeof text !== 'string' || !text.trim()) {
        return { ok: false }
    }

    const cleaned = stripCodeFences(text)

    // 先尝试直接 parse —— 合法 JSON 走这条快路径，与原 JSON.parse 行为等价。
    try {
        return { ok: true, value: JSON.parse(cleaned) }
    } catch {
        // 落到修复路径
    }

    try {
        const repaired = repairJsonClosure(cleaned)
        return { ok: true, value: JSON.parse(repaired) }
    } catch {
        return { ok: false }
    }
}
