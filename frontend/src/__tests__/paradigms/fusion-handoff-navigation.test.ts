import { readFileSync } from 'node:fs'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Paradigm } from '@/lib/api'
import {
    buildFusionHref,
    parseFusionIds,
    partitionFusionSources,
    resolveFusionSelection,
} from '@/modules/paradigms/fusion-navigation'
import {
    ENCODED_URL_BUDGET,
    SELECTION_STORAGE_PREFIX,
    readSelection,
    writeSelection,
} from '@/modules/paradigms/selection-handoff'

const sampleIds = ['p-1', 'p-2', 'p-3']

function oversizedIds(): string[] {
    // 单 id 经 encodeURIComponent 后远超预算，确保走 storage 交接。
    return ['p-1', 'p-2', `p-${'x'.repeat(ENCODED_URL_BUDGET)}`]
}

const source = (id: string): Paradigm => ({
    id, owner_id: '11111111-1111-4111-8111-111111111111', visibility: 'private',
    target_kind: 'document', origin: 'user', title: id, summary: '', body_markdown: '',
    engine: null, applicability: '', user_edited: false, forked_from: null,
    published_version_id: null, source_meta: {}, created_at: '2026-07-15T00:00:00Z', updated_at: '2026-07-15T00:00:00Z',
})

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    if (typeof window !== 'undefined') {
        window.sessionStorage.clear()
    }
})

describe('parseFusionIds', () => {
    it('keeps non-empty trimmed ids, deduped and in order', () => {
        expect(parseFusionIds('p-1, p-2,,p-1,p-3')).toEqual(['p-1', 'p-2', 'p-3'])
    })

    it('returns [] for null and empty input', () => {
        expect(parseFusionIds(null)).toEqual([])
        expect(parseFusionIds('')).toEqual([])
        expect(parseFusionIds(',,,')).toEqual([])
    })
})

describe('buildFusionHref', () => {
    it('keeps short selections on the ?ids= deep link with from and never touches storage', () => {
        const result = buildFusionHref(sampleIds, '/paradigms')

        expect(result).toMatchObject({ ok: true, via: 'url' })
        if (!result.ok) return
        expect(result.href.startsWith('/paradigms/fuse?ids=')).toBe(true)
        expect(result.href).toContain('from=%2Fparadigms')
        const url = new URL(result.href, 'https://app.local')
        expect(parseFusionIds(url.searchParams.get('ids'))).toEqual(sampleIds)
        expect(window.sessionStorage.length).toBe(0)
    })

    it('hands oversized selections off via ?selection_key= with a readable fusion-ids payload', () => {
        const ids = oversizedIds()
        const result = buildFusionHref(ids, '/paradigms/diagram')

        expect(result).toMatchObject({ ok: true, via: 'selection-key' })
        if (!result.ok) return
        const url = new URL(result.href, 'https://app.local')
        const key = url.searchParams.get('selection_key')
        expect(key).toMatch(/^[0-9a-f-]{36}$/i)
        expect(url.searchParams.get('from')).toBe('/paradigms/diagram')
        // storage payload kind 为 fusion-ids 且可完整读回。
        const payload = readSelection<string[]>(key, 'fusion-ids')
        expect(payload).toMatchObject({ kind: 'fusion-ids', data: ids })
        expect(window.sessionStorage.getItem(`${SELECTION_STORAGE_PREFIX}${key}`)).not.toBeNull()
    })

    it('refuses to navigate when the sessionStorage write fails', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('quota exceeded', 'QuotaExceededError')
        })

        const result = buildFusionHref(oversizedIds(), '/paradigms')

        expect(result).toEqual({ ok: false, error: 'storage-unavailable' })
        // 失败结果不携带 href，调用方据此不导航、不清空选择。
        expect('href' in result).toBe(false)
    })

    it('rejects selections with fewer than two valid ids before any storage or URL work', () => {
        expect(buildFusionHref([], '/paradigms')).toEqual({ ok: false, error: 'empty-selection' })
        expect(buildFusionHref(['only-one'], '/paradigms')).toEqual({ ok: false, error: 'empty-selection' })
        expect(buildFusionHref(['only-one', 'only-one', ' '], '/paradigms')).toEqual({ ok: false, error: 'empty-selection' })
        expect(window.sessionStorage.length).toBe(0)
    })
})

describe('resolveFusionSelection', () => {
    it('reads ids from the ?ids= channel', () => {
        const resolved = resolveFusionSelection({ ids: 'p-1,p-2', selectionKey: null })

        expect(resolved).toEqual({ ids: ['p-1', 'p-2'], handoffFailed: false })
    })

    it('reads ids back from a valid selection_key', () => {
        const key = writeSelection('fusion-ids', sampleIds)

        const resolved = resolveFusionSelection({ ids: null, selectionKey: key })

        expect(resolved).toEqual({ ids: sampleIds, handoffFailed: false })
    })

    it('prefers ?ids= when both channels are present', () => {
        const key = writeSelection('fusion-ids', ['stored-1', 'stored-2'])

        const resolved = resolveFusionSelection({ ids: 'p-1,p-2', selectionKey: key })

        expect(resolved).toEqual({ ids: ['p-1', 'p-2'], handoffFailed: false })
    })

    it('survives invalid, unknown or cross-kind keys with a recoverable failure flag', () => {
        for (const selectionKey of ['not-a-uuid', '00000000-0000-0000-0000-000000000000']) {
            expect(resolveFusionSelection({ ids: null, selectionKey })).toEqual({ ids: [], handoffFailed: true })
        }
        // kind 不匹配（draft-assets 不能当 fusion-ids 用）。
        const draftKey = writeSelection('draft-assets', [{ asset_kind: 'document', id: 'd1', name: 'Doc' }])
        expect(resolveFusionSelection({ ids: null, selectionKey: draftKey })).toEqual({ ids: [], handoffFailed: true })
        // payload 形状非法（非 string 数组 / 过滤后无可用 id）。
        const badDataKey = writeSelection('fusion-ids', { nope: true })
        expect(resolveFusionSelection({ ids: null, selectionKey: badDataKey })).toEqual({ ids: [], handoffFailed: true })
        const emptyDataKey = writeSelection('fusion-ids', [42, '  '])
        expect(resolveFusionSelection({ ids: null, selectionKey: emptyDataKey })).toEqual({ ids: [], handoffFailed: true })
    })

    it('returns an empty, non-failed selection when no channel is present', () => {
        expect(resolveFusionSelection({ ids: null, selectionKey: null })).toEqual({ ids: [], handoffFailed: false })
    })
})

describe('partitionFusionSources', () => {
    it('keeps fulfilled paradigms in order and lists rejected ids with safe error text', () => {
        const ids = ['p-1', 'p-2', 'p-3']
        const { paradigms, sourceErrors } = partitionFusionSources(ids, [
            { status: 'fulfilled', value: source('p-1') },
            { status: 'rejected', reason: new Error('404 not found') },
            { status: 'fulfilled', value: source('p-3') },
        ])

        // 单个 get 失败不丢弃成功项。
        expect(paradigms.map((paradigm) => paradigm.id)).toEqual(['p-1', 'p-3'])
        // 失败项保留原 id 与错误文本，可被渲染为 role="alert"。
        expect(sourceErrors).toEqual([{ id: 'p-2', message: '404 not found' }])
    })

    it('falls back to an empty message for non-Error rejections so the UI can supply generic copy', () => {
        const { sourceErrors } = partitionFusionSources(['p-1'], [
            { status: 'rejected', reason: { weird: true } },
        ])

        expect(sourceErrors).toEqual([{ id: 'p-1', message: '' }])
    })
})

describe('paradigms.fusion messages parity', () => {
    const LOCALES = ['en', 'zh', 'ja', 'ko', 'ru', 'zh-TW']

    function fusionLeaves(locale: string): Record<string, unknown> {
        const raw = readFileSync(`messages/${locale}.json`, 'utf8')
        const messages = JSON.parse(raw) as { paradigms: { fusion: Record<string, unknown> } }
        return messages.paradigms.fusion
    }

    it('exposes the same non-empty leaf set in all six locales', () => {
        const reference = fusionLeaves('en')
        const referenceKeys = Object.keys(reference).sort()
        expect(referenceKeys.length).toBeGreaterThan(0)

        for (const locale of LOCALES) {
            const leaves = fusionLeaves(locale)
            expect(Object.keys(leaves).sort()).toEqual(referenceKeys)
            for (const key of referenceKeys) {
                expect(typeof leaves[key]).toBe('string')
                expect((leaves[key] as string).trim().length).toBeGreaterThan(0)
            }
        }
    })
})
