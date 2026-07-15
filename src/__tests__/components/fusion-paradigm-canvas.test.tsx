import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { FusionParadigmCanvas } from '@/components/paradigms/FusionParadigmCanvas'
import { api, type Paradigm } from '@/lib/api'

vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return { ...actual, api: { ...actual.api, paradigms: { createFusionDraft: vi.fn(), create: vi.fn() } } }
})

const source = (id: string): Paradigm => ({
    id, owner_id: '11111111-1111-4111-8111-111111111111', visibility: 'private',
    target_kind: 'document', origin: 'user', title: id, summary: '', body_markdown: '',
    engine: null, applicability: '', user_edited: false, forked_from: null,
    published_version_id: null, source_meta: {}, created_at: '2026-07-15T00:00:00Z', updated_at: '2026-07-15T00:00:00Z',
})

describe('FusionParadigmCanvas', () => {
    it('starts with every inherited link checked and serializes only retained fusion-inherit links', async () => {
        vi.mocked(api.paradigms.createFusionDraft).mockResolvedValue({
            title: '融合', summary: '', body_markdown: '## 章法', applicability: '',
            source_paradigm_ids: ['p-1', 'p-2'],
            inherited_asset_links: [
                { asset_kind: 'document', id: 'asset-1' },
                { asset_kind: 'document', id: 'asset-2' },
            ],
        })
        vi.mocked(api.paradigms.create).mockResolvedValue({ ...source('created'), origin: 'fusion' })

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} />)
        const checkboxes = await screen.findAllByRole('checkbox')
        expect(checkboxes).toHaveLength(2)
        expect((checkboxes[0] as HTMLInputElement).checked).toBe(true)
        expect((checkboxes[1] as HTMLInputElement).checked).toBe(true)

        fireEvent.click(checkboxes[0])
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.fusion.confirm' }))

        await waitFor(() => expect(api.paradigms.create).toHaveBeenCalledWith(expect.objectContaining({
            origin: 'fusion', source_paradigm_ids: ['p-1', 'p-2'],
            asset_links: [{ asset_kind: 'document', id: 'asset-2', link_origin: 'fusion-inherit' }],
        })))
    })
})
