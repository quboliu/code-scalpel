import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatTile } from '@/components/viz/StatTile'

describe('StatTile loading 骨架态', () => {
    it('loading 时渲染 aria-busy 骨架，不渲染 value/hint（不用 0/— 冒充最终值）', () => {
        render(<StatTile label="Tools" value="42" hint="3 read-only" loading testId="tools-tile" />)

        const tile = screen.getByTestId('tools-tile')
        expect(tile.getAttribute('aria-busy')).toBe('true')
        expect(screen.getByTestId('tools-tile-skeleton')).toBeTruthy()
        expect(screen.queryByText('42')).toBeNull()
        expect(screen.queryByText('3 read-only')).toBeNull()
        // 标签仍可读，卡片不失语义
        expect(screen.getByText('Tools')).toBeTruthy()
    })

    it('非 loading 时正常渲染 value/hint，且无骨架/无 busy', () => {
        render(<StatTile label="Tools" value="42" hint="3 read-only" testId="tools-tile" />)

        expect(screen.getByTestId('tools-tile').getAttribute('aria-busy')).toBeNull()
        expect(screen.queryByTestId('tools-tile-skeleton')).toBeNull()
        expect(screen.getByText('42')).toBeTruthy()
        expect(screen.getByText('3 read-only')).toBeTruthy()
    })

    it('loading 时保留 href 包装（布局稳定），骨架仍在链接内', () => {
        render(<StatTile label="Feature flags" value="1/2" loading href="/tack/llm#flags" testId="flags-tile" />)

        const link = screen.getByRole('link')
        expect(link.getAttribute('href')).toBe('/tack/llm#flags')
        expect(screen.getByTestId('flags-tile-skeleton')).toBeTruthy()
        expect(link.getAttribute('aria-busy')).toBeNull()
        expect(screen.getByTestId('flags-tile').getAttribute('aria-busy')).toBe('true')
    })
})
