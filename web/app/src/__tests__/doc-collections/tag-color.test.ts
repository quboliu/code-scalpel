import { describe, expect, it } from 'vitest'
import { coverGradient, extractFirstParagraph, firstEmoji, tagColor } from '@/lib/tag-color'

describe('tagColor', () => {
    it('returns stable colors for the same input across calls', () => {
        const a = tagColor('react')
        const b = tagColor('react')
        expect(a).toEqual(b)
    })

    it('case-insensitive: React vs react produce same color', () => {
        expect(tagColor('React')).toEqual(tagColor('react'))
    })

    it('different tags get different hues (basic non-collision smoke check)', () => {
        // 10 个色板槽位；选 10 个常见 tag 名字应至少落 5 个不同槽位
        const tags = ['react', 'vue', 'go', 'rust', 'python', 'ai', 'mysql', 'docker', 'aws', 'k8s']
        const bgs = new Set(tags.map((t) => tagColor(t).bg))
        expect(bgs.size).toBeGreaterThanOrEqual(5)
    })

    it('all fields are non-empty hsl strings', () => {
        const c = tagColor('demo')
        for (const v of Object.values(c)) {
            expect(v).toMatch(/^hsl\(/)
        }
    })
})

describe('coverGradient', () => {
    it('returns stable gradient for same seed', () => {
        const a = coverGradient('doc-1')
        const b = coverGradient('doc-1')
        expect(a).toEqual(b)
    })

    it('from and to are different hsl values', () => {
        const g = coverGradient('seed')
        expect(g.from).not.toEqual(g.to)
    })
})

describe('extractFirstParagraph', () => {
    it('returns empty for empty input', () => {
        expect(extractFirstParagraph('')).toBe('')
    })

    it('skips H1/H2/H3 headings', () => {
        const md = '# Title\n\n## Sub\n\n这是正文段落'
        expect(extractFirstParagraph(md)).toBe('这是正文段落')
    })

    it('skips code fences entirely', () => {
        const md = '```ts\nconst x = 1\n```\n\n这是正文'
        expect(extractFirstParagraph(md)).toBe('这是正文')
    })

    it('skips blockquotes and lists', () => {
        const md = '> quote\n- list item\n1. ordered\n\n真正的段落'
        expect(extractFirstParagraph(md)).toBe('真正的段落')
    })

    it('strips inline markdown markers', () => {
        expect(extractFirstParagraph('一段 **加粗** 和 *斜体* 和 `代码` 文本')).toBe(
            '一段 加粗 和 斜体 和 代码 文本',
        )
    })

    it('strips link syntax keeping label', () => {
        expect(extractFirstParagraph('查看 [文档](https://example.com) 获取详情')).toBe(
            '查看 文档 获取详情',
        )
    })

    it('truncates to maxLen with ellipsis', () => {
        const long = '段落'.repeat(100)
        const out = extractFirstParagraph(long, 20)
        expect(out.length).toBeLessThanOrEqual(20)
        expect(out.endsWith('…')).toBe(true)
    })

    it('returns first paragraph and stops at blank line', () => {
        const md = '第一段\n继续第一段\n\n第二段不应出现'
        const out = extractFirstParagraph(md)
        expect(out).toContain('第一段')
        expect(out).not.toContain('第二段')
    })
})

describe('firstEmoji', () => {
    it('extracts the first emoji from a string', () => {
        expect(firstEmoji('📊 标题')).toBe('📊')
    })

    it('returns null if no emoji', () => {
        expect(firstEmoji('hello world')).toBeNull()
    })

    it('returns null for empty string', () => {
        expect(firstEmoji('')).toBeNull()
    })
})
