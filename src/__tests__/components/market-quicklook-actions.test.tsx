import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MarketQuickLook } from '@/components/market/MarketQuickLook'
import type { MarketAsset } from '@/lib/api'

const fork = vi.fn()
const borrow = vi.fn()

vi.mock('@/platform/modules/runtime-registry', () => ({
    getMarketAssetRuntime: () => ({
        fullPageHref: () => '/market/assets/test-asset',
        fork,
    }),
}))

const t = (key: string) => key

function assetWithActions(actions: MarketAsset['actions']): MarketAsset {
    return {
        kind: 'diagram',
        id: 'test-asset',
        title: 'Test Asset',
        owner_id: '00000000-0000-0000-0000-000000000001',
        actions,
        capabilities: ['versioned', 'has_published_snapshot'],
        description: 'Reusable diagram set',
        visibility: 'public',
        updated_at: '2026-07-08T00:00:00Z',
        created_at: '2026-07-08T00:00:00Z',
    }
}

function renderQuickLook(asset: MarketAsset, handlers = { onFork: vi.fn() }) {
    render(
        <MarketQuickLook
            asset={asset}
            open
            onOpenChange={vi.fn()}
            onFork={handlers.onFork}
            isForking={false}
            t={t}
        />,
    )
    return handlers
}

describe('MarketQuickLook actions', () => {
    it('hides runtime actions when the backend asset contract does not allow them', () => {
        renderQuickLook(assetWithActions(['view']))

        expect(screen.queryByRole('button', { name: 'market.fork' })).toBeNull()
    })

    it('renders and executes actions allowed by the backend asset contract', () => {
        const handlers = renderQuickLook(assetWithActions(['view', 'fork']))

        fireEvent.click(screen.getByRole('button', { name: 'market.fork' }))

        expect(handlers.onFork).toHaveBeenCalledWith(expect.objectContaining({ id: 'test-asset' }))
    })
})
