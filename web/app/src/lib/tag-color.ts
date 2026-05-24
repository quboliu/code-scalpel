/**
 * tag-color —— 为 doc-collections 等模块提供「稳定 hash → HSL 配色」基础设施。
 *
 * Task 202605240439-doc-collections-card-redesign 引入。设计要点：
 * - 同一字符串永远映射到同一色（用户操作中 tag 颜色稳定不跳）
 * - HSL 模型锁定饱和度 + 亮度，自动生成的色彩永远和谐护眼
 * - 10 色板间距均匀（H 每 36° 一档），避免相邻 hash 撞色
 * - light/dark mode 用同一组 H，亮度分别取 92% / 22%（pill 背景）
 * - 文字色用同 H + 高对比亮度（30% / 88%）
 * - cover 渐变取两档相邻 H，构成温和双色过渡
 *
 * 全部为纯函数；不需要 React hook 包装。
 */

// FNV-1a 32-bit hash —— 简单 / 快 / 散列均匀 / 跨 JS 实现稳定。
function fnv1a(str: string): number {
    let h = 0x811c9dc5
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i)
        // 用乘法的 32-bit 截断模拟 FNV prime
        h = Math.imul(h, 0x01000193) >>> 0
    }
    return h
}

const PALETTE_SIZE = 10
// 10 档 H，间距 36°（360 / 10）；从 0 开始
function hashToHueIndex(str: string): number {
    return fnv1a(str) % PALETTE_SIZE
}

function hueFromIndex(idx: number): number {
    return idx * 36
}

/**
 * tagColor(name) —— 返回 tag pill 用的 light/dark mode CSS 变量值组。
 *
 * 设计哲学：
 * - 浅色模式：pill 背景极浅（L 92%）+ 文字深色（L 30%）+ 边框中色（L 85%）
 * - 深色模式：背景中暗（L 22%）+ 文字偏亮（L 80%）+ 边框略亮（L 32%）
 * - 浅色/深色都锁 S=55%；不过分鲜艳也不灰
 *
 * 返回 inline style 对象供 React 直接 spread；不依赖 Tailwind 动态类（动态类会被
 * Tailwind purger 删掉，且 hash 出来的色彩 Tailwind 没有内置档位）。
 */
export type TagColor = {
    bg: string
    fg: string
    border: string
    bgDark: string
    fgDark: string
    borderDark: string
}

export function tagColor(name: string): TagColor {
    const h = hueFromIndex(hashToHueIndex(name.toLowerCase()))
    return {
        bg: `hsl(${h} 55% 92%)`,
        fg: `hsl(${h} 55% 30%)`,
        border: `hsl(${h} 55% 85%)`,
        bgDark: `hsl(${h} 55% 22%)`,
        fgDark: `hsl(${h} 55% 80%)`,
        borderDark: `hsl(${h} 55% 32%)`,
    }
}

/**
 * coverGradient(seed) —— 给卡片 Hero 区生成 HSL 双色 linear-gradient。
 *
 * 用 doc.id 或 doc.title 作 seed；同一 seed 永远相同渐变。
 * 取两档相邻 H（差 72°）让色调有跳但不撞，亮度都偏高（94-96%）做温和铺底。
 */
export type CoverGradient = {
    from: string
    to: string
    fromDark: string
    toDark: string
    /** angle in degrees for linear-gradient */
    angle: number
}

export function coverGradient(seed: string): CoverGradient {
    const idx = hashToHueIndex(seed)
    const h1 = hueFromIndex(idx)
    const h2 = hueFromIndex((idx + 2) % PALETTE_SIZE)
    // 角度也从 hash 取一档（避开 0/90/180/270 这种太规整的角度让卡片有差异）
    const angles = [120, 135, 150, 165, 195, 210, 225, 240]
    const angle = angles[fnv1a(seed + ':angle') % angles.length]
    return {
        from: `hsl(${h1} 60% 94%)`,
        to: `hsl(${h2} 60% 88%)`,
        fromDark: `hsl(${h1} 40% 18%)`,
        toDark: `hsl(${h2} 40% 22%)`,
        angle,
    }
}

/**
 * extractFirstParagraph(markdown, maxLen) —— 从 markdown 抽第一非空段落。
 *
 * 跳过：
 * - 空行
 * - `# ## ###` 等标题（卡片主标题用 doc.title，摘要不重复）
 * - ` ``` 代码 fence` 整段
 * - `> 引用` 起始行
 * - `- * +` 列表项
 * - `| 表格 |`
 *
 * 取第一段普通段落，去掉行内 markdown 标记（**bold** / *italic* / `code` / [link](url)），
 * 截断到 maxLen（带省略号）。
 */
export function extractFirstParagraph(markdown: string, maxLen = 80): string {
    if (!markdown) return ''
    const lines = markdown.replace(/\r\n/g, '\n').split('\n')
    let inFence = false
    const paragraph: string[] = []
    for (const raw of lines) {
        const line = raw.trim()
        if (/^```/.test(line)) {
            inFence = !inFence
            continue
        }
        if (inFence) continue
        if (!line) {
            if (paragraph.length > 0) break // 段落结束
            continue
        }
        if (/^#{1,6}\s+/.test(line)) continue
        if (/^>/.test(line)) continue
        if (/^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line)) continue
        if (line.includes('|') && /^\s*\|/.test(raw)) continue
        paragraph.push(line)
    }
    let text = paragraph.join(' ').trim()
    if (!text) return ''
    // 去 inline markdown 标记
    text = text
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim()
    if (text.length > maxLen) {
        text = text.slice(0, maxLen - 1).trimEnd() + '…'
    }
    return text
}

/**
 * firstEmoji(s) —— 抽字符串的第一个 emoji；用于卡片 Hero 区的视觉锚点。
 *
 * 当 doc.icon 为空时，可用 title 的首字符（中文 / 英文首字母）作 fallback；
 * 此函数仅识别 emoji；fallback 由调用方处理。
 */
export function firstEmoji(s: string): string | null {
    if (!s) return null
    // 用 surrogate pair 字面 + 几段 BMP 内 emoji 区段匹配。
    // 不用 \p{Extended_Pictographic}（需要 ES2018 target，tsconfig 当前没开）；
    // 也不用 u 标志（带 u 后 surrogate pair 字面会被当 lone surrogate 报错）。
    // 覆盖区段：
    //   U+2600-26FF  Miscellaneous Symbols（☀☂♥ 等）
    //   U+2700-27BF  Dingbats（✂✈✓ 等）
    //   U+1F000-1FFFF (surrogate pair)：所有现代 emoji，含📊🎯📘
    const re = /([☀-⛿✀-➿]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])/
    const m = s.match(re)
    return m ? m[0] : null
}
