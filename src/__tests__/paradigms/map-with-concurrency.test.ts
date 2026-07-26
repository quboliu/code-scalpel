import { describe, expect, it, vi } from 'vitest'

import { mapWithConcurrency } from '@/modules/paradigms/map-with-concurrency'

function sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function trackConcurrency(mapper: (item: number, index: number) => Promise<number>) {
    const state = { active: 0, maxActive: 0 }
    const tracked = async (item: number, index: number) => {
        state.active += 1
        state.maxActive = Math.max(state.maxActive, state.active)
        try {
            return await mapper(item, index)
        } finally {
            state.active -= 1
        }
    }
    return { state, tracked }
}

describe('mapWithConcurrency', () => {
    it('caps concurrency at 4 by default', async () => {
        const items = Array.from({ length: 10 }, (_, i) => i)
        const { state, tracked } = trackConcurrency(async (item) => {
            await sleep(10)
            return item
        })

        const results = await mapWithConcurrency(items, tracked)

        expect(state.maxActive).toBe(4)
        expect(results.every((r) => r.status === 'fulfilled')).toBe(true)
    })

    it('preserves input order even when later items resolve first', async () => {
        const items = [0, 1, 2, 3, 4, 5]
        const results = await mapWithConcurrency(
            items,
            async (item) => {
                // 越早的 item 等待越久，乱序完成。
                await sleep((items.length - item) * 5)
                return item * 10
            },
            3,
        )

        expect(results.map((r) => (r.status === 'fulfilled' ? r.value : null))).toEqual([
            0, 10, 20, 30, 40, 50,
        ])
    })

    it('does not short-circuit on rejected items and reports them in place', async () => {
        const started: number[] = []
        const items = [0, 1, 2, 3, 4]

        const results = await mapWithConcurrency(
            items,
            async (item) => {
                started.push(item)
                await sleep(1)
                if (item % 2 === 1) throw new Error(`boom-${item}`)
                return item
            },
            2,
        )

        // 全部 item 都被执行，没有因 reject 中断。
        expect(started.sort()).toEqual([0, 1, 2, 3, 4])
        expect(results.map((r) => r.status)).toEqual([
            'fulfilled', 'rejected', 'fulfilled', 'rejected', 'fulfilled',
        ])
        expect(results[1]).toMatchObject({ status: 'rejected' })
        expect((results[1] as { status: 'rejected'; reason: unknown }).reason).toBeInstanceOf(Error)
        expect(results[0]).toEqual({ status: 'fulfilled', value: 0 })
    })

    it('returns an empty array immediately for empty input', async () => {
        const mapper = vi.fn()

        const results = await mapWithConcurrency([], mapper)

        expect(results).toEqual([])
        expect(mapper).not.toHaveBeenCalled()
    })

    it('treats concurrency below 1 or non-finite as fully serial', async () => {
        const items = Array.from({ length: 5 }, (_, i) => i)
        const { state, tracked } = trackConcurrency(async (item) => {
            await sleep(2)
            return item
        })

        const results = await mapWithConcurrency(items, tracked, 0)

        expect(state.maxActive).toBe(1)
        expect(results.map((r) => (r.status === 'fulfilled' ? r.value : null))).toEqual([0, 1, 2, 3, 4])
    })

    it('never exceeds items.length when concurrency is larger than the input', async () => {
        const items = [0, 1, 2]
        const { state, tracked } = trackConcurrency(async (item) => {
            await sleep(5)
            return item
        })

        const results = await mapWithConcurrency(items, tracked, 100)

        expect(state.maxActive).toBe(3)
        expect(results.every((r) => r.status === 'fulfilled')).toBe(true)
    })

    it('passes the input index to the mapper', async () => {
        const indices: number[] = []

        await mapWithConcurrency(['a', 'b', 'c'], async (_item, index) => {
            indices.push(index)
        })

        expect(indices.sort()).toEqual([0, 1, 2])
    })
})
