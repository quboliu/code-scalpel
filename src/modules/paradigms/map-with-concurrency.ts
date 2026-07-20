/**
 * mapWithConcurrency：有界并发映射（P25 #2 融合页批量拉取）。
 *
 * worker-pool 实现并发上限（默认 4），输出顺序与输入一致；单项 reject
 * 不中断整体，以 `{ status: 'rejected', reason }` 形式返回。不使用原生
 * `Promise.allSettled`——本 helper 的职责正是提供并发上限。
 */

export type MapWithConcurrencyResult<T> =
    | { status: 'fulfilled'; value: T }
    | { status: 'rejected'; reason: unknown }

function normalizeConcurrency(concurrency: number, itemCount: number): number {
    if (!Number.isFinite(concurrency) || concurrency < 1) return 1
    return Math.min(Math.floor(concurrency), itemCount)
}

export async function mapWithConcurrency<TInput, TOutput>(
    items: readonly TInput[],
    mapper: (item: TInput, index: number) => Promise<TOutput> | TOutput,
    concurrency = 4,
): Promise<Array<MapWithConcurrencyResult<TOutput>>> {
    if (items.length === 0) return []

    const limit = normalizeConcurrency(concurrency, items.length)
    const results = new Array<MapWithConcurrencyResult<TOutput>>(items.length)
    let nextIndex = 0

    const worker = async (): Promise<void> => {
        while (nextIndex < items.length) {
            const index = nextIndex
            nextIndex += 1
            try {
                results[index] = { status: 'fulfilled', value: await mapper(items[index], index) }
            } catch (reason) {
                results[index] = { status: 'rejected', reason }
            }
        }
    }

    await Promise.all(Array.from({ length: limit }, () => worker()))
    return results
}
