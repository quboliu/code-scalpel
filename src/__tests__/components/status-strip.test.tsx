import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StatusStrip, summarizeCells, type StatusCell } from '@/components/viz/StatusStrip'

const cell = (key: string, status: StatusCell['status']): StatusCell => ({ key, status })

describe('StatusStrip', () => {
    afterEach(() => cleanup())

    it('summarizes the status distribution of the shown cells', () => {
        const cells = [
            cell('a', 'success'),
            cell('b', 'success'),
            cell('c', 'failed'),
            cell('d', 'running'),
            cell('e', 'pending'),
            cell('f', 'other'),
        ]
        expect(summarizeCells(cells)).toEqual({ total: 6, success: 2, failed: 1, running: 1, pending: 1, other: 1 })
    })

    it('announces the distribution, not just the count, in the default aria-label', () => {
        render(<StatusStrip cells={[cell('a', 'success'), cell('b', 'success'), cell('c', 'failed')]} />)

        const strip = screen.getByRole('img', { name: '近 3 次运行：2 成功，1 失败' })
        expect(strip.querySelectorAll('span')).toHaveLength(3)
    })

    it('omits zero-count statuses from the summary', () => {
        render(<StatusStrip cells={[cell('a', 'failed'), cell('b', 'failed')]} />)

        expect(screen.getByRole('img', { name: '近 2 次运行：2 失败' })).not.toBeNull()
    })

    it('limits the summary and the cells to the max window', () => {
        const cells = Array.from({ length: 5 }, (_, index) => cell(`k${index}`, index < 2 ? 'failed' : 'success'))
        render(<StatusStrip cells={cells} max={3} />)

        const strip = screen.getByRole('img', { name: '近 3 次运行：1 成功，2 失败' })
        expect(strip.querySelectorAll('span')).toHaveLength(3)
    })

    it('lets consumers localize the aria-label through the label callback', () => {
        const label = vi.fn(
            (summary: ReturnType<typeof summarizeCells>) =>
                `Last ${summary.total} runs: ${summary.success} succeeded, ${summary.failed} failed`,
        )
        render(<StatusStrip cells={[cell('a', 'success'), cell('b', 'failed')]} label={label} title="Latest 50 runs globally" />)

        expect(label).toHaveBeenCalledWith({ total: 2, success: 1, failed: 1, running: 0, pending: 0, other: 0 })
        const strip = screen.getByRole('img', { name: 'Last 2 runs: 1 succeeded, 1 failed' })
        expect(strip.getAttribute('title')).toBe('Latest 50 runs globally')
    })

    it('renders a dash without role="img" when there are no cells', () => {
        const { container } = render(<StatusStrip cells={[]} />)

        expect(screen.queryByRole('img')).toBeNull()
        expect(container.textContent).toBe('—')
    })
})
