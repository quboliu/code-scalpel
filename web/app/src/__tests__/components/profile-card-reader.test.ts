import { describe, expect, it } from 'vitest'
import { getProfileCardMetrics } from '@/app/(dashboard)/codesets/[id]/profile-card-reader'

describe('getProfileCardMetrics', () => {
    it('counts sections and Chinese reading size without code noise', () => {
        const markdown = [
            '# Gin Web Framework 深度画像',
            '',
            'Gin 是一个高性能 HTTP Web 框架，适合构建 RESTful API。',
            '',
            '```go',
            'func main() {}',
            '```',
            '',
            '## 项目结构',
        ].join('\n')

        const metrics = getProfileCardMetrics(markdown, 2, 'zh')

        expect(metrics.sections).toBe(2)
        expect(metrics.words).toBeGreaterThan(15)
        expect(metrics.readingMinutes).toBe(1)
    })

    it('uses English word count for English profile cards', () => {
        const markdown = [
            '# Project Profile: Gin Web Framework',
            '',
            'Gin is a high-performance HTTP web framework for Go services.',
            '',
            '## Architecture',
        ].join('\n')

        const metrics = getProfileCardMetrics(markdown, 2, 'en')

        expect(metrics.sections).toBe(2)
        expect(metrics.words).toBeGreaterThanOrEqual(12)
        expect(metrics.readingMinutes).toBe(1)
    })
})
