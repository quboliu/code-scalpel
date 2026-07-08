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
        borrow: () => ({ kind: 'diagram_paradigm', id: 'test-asset', label: 'Test Asset' }),
    }),
}))

const t = (key: string) => key

function assetWithActions(actions: MarketAsset['actions']): MarketAsset {
    return {
        kind: 'diagram_paradigm',
        id: 'test-asset',
        title: 'Test Asset',
        owner_id: '00000000-0000-0000-0000-000000000001',
        actions,
        capabilities: ['versioned', 'referenceable', 'has_published_snapshot'],
        description: 'Reusable diagram paradigm',
        visibility: 'public',
        updated_at: '2026-07-08T00:00:00Z',
        created_at: '2026-07-08T00:00:00Z',
    }
}

function renderQuickLook(asset: MarketAsset, handlers = { onFork: vi.fn(), onBorrow: vi.fn() }) {
    render(
        <MarketQuickLook
            asset={asset}
            open
            onOpenChange={vi.fn()}
            onFork={handlers.onFork}
            onBorrow={handlers.onBorrow}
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
        expect(screen.queryByRole('button', { name: 'reference.borrow' })).toBeNull()
    })

    it('renders and executes actions allowed by the backend asset contract', () => {
        const handlers = renderQuickLook(assetWithActions(['view', 'fork', 'borrow']))

        fireEvent.click(screen.getByRole('button', { name: 'market.fork' }))
        fireEvent.click(screen.getByRole('button', { name: 'reference.borrow' }))

        expect(handlers.onFork).toHaveBeenCalledWith(expect.objectContaining({ id: 'test-asset' }))
        expect(handlers.onBorrow).toHaveBeenCalledWith(expect.objectContaining({ id: 'test-asset' }))
    })
})
