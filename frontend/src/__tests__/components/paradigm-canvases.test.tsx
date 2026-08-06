import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ConflictAnnotations } from '@/components/paradigms/FusionParadigmCanvas'
import {
    isConflictLine,
    serializeFusionCreate,
    serializeHandmadeCreate,
} from '@/components/paradigms/canvas-model'
import type { Paradigm, ParadigmDraft } from '@/lib/api'

const draft: ParadigmDraft = {
    title: '证据优先',
    summary: '先摆证据，再下结论。',
    body_markdown: '## 章法\n\n正文',
    applicability: '工程叙事',
}

const source = {
    asset_kind: 'document' as const,
    id: '11111111-1111-4111-8111-111111111111',
    name: '根因分析',
}

const paradigm: Paradigm = {
    id: '22222222-2222-4222-8222-222222222222',
    owner_id: '33333333-3333-4333-8333-333333333333',
    visibility: 'private', target_kind: 'document', origin: 'user',
    title: '源范式', summary: '', body_markdown: '', engine: null, applicability: '',
    user_edited: false, forked_from: null, published_version_id: null, source_meta: {},
    created_at: '2026-07-15T00:00:00Z', updated_at: '2026-07-15T00:00:00Z',
}

describe('paradigm canvases', () => {
    it('serializes handmade save with manual links', () => {
        expect(serializeHandmadeCreate({ draft, targetKind: 'document', assets: [source] })).toMatchObject({
            origin: 'user', target_kind: 'document',
            asset_links: [{ asset_kind: 'document', id: source.id, link_origin: 'manual' }],
        })
    })

    it('serializes checked fusion inheritance and source ids', () => {
        const payload = serializeFusionCreate({
            draft: { ...draft, source_paradigm_ids: [paradigm.id, '44444444-4444-4444-8444-444444444444'] },
            paradigms: [paradigm],
            inheritedAssets: [{ asset_kind: 'document', id: source.id }],
        })
        expect(payload).toMatchObject({
            origin: 'fusion',
            source_paradigm_ids: [paradigm.id, '44444444-4444-4444-8444-444444444444'],
            asset_links: [{ asset_kind: 'document', id: source.id, link_origin: 'fusion-inherit' }],
        })
    })

    it('renders fusion conflict annotations', () => {
        render(<ConflictAnnotations markdown={'## 架构\n\n⚠ 冲突：源范式对模块边界结论不同'} />)
        expect(screen.getByTestId('fusion-conflicts')).toBeTruthy()
        expect(screen.getByText('冲突：源范式对模块边界结论不同')).toBeTruthy()
    })

    it('exposes the conflict container as role="note" for assistive technology', () => {
        render(<ConflictAnnotations markdown={'- conflict: divergent ownership'} />)
        expect(screen.getByRole('note')).toBeTruthy()
        expect(screen.getByRole('note').getAttribute('data-testid')).toBe('fusion-conflicts')
    })
})

describe('isConflictLine', () => {
    it('matches the icon, English and Chinese conflict forms', () => {
        expect(isConflictLine('⚠ 冲突：源范式对模块边界结论不同')).toBe(true)
        expect(isConflictLine('- conflict: divergent ownership')).toBe(true)
        expect(isConflictLine('> Conflict about layering')).toBe(true)
        expect(isConflictLine('两源范式在冲突点上的结论不同')).toBe(true)
        expect(isConflictLine('CONFLICT: uppercase marker')).toBe(true)
    })

    it('does not misfire on ordinary words or unrelated lines', () => {
        expect(isConflictLine('')).toBe(false)
        expect(isConflictLine('## 架构分层')).toBe(false)
        expect(isConflictLine('conflicted feelings are not markers')).toBe(false)
        expect(isConflictLine('nonconflict settings stay silent')).toBe(false)
        expect(isConflictLine('突发的流量高峰')).toBe(false)
    })
})
