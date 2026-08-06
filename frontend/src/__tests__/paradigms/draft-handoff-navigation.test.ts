import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CanvasAssetReference } from '@/components/paradigms/canvas-model'
import {
    buildDraftHref,
    filterCanvasAssets,
    parseCanvasAssets,
    resolveDraftSelection,
} from '@/modules/paradigms/draft-navigation'
import {
    ENCODED_URL_BUDGET,
    SELECTION_STORAGE_PREFIX,
    writeSelection,
} from '@/modules/paradigms/selection-handoff'

const sampleAssets: CanvasAssetReference[] = [
    { asset_kind: 'codeset', id: 'c1', name: 'Alpha', description: 'first' },
    { asset_kind: 'diagram', id: 'd1', name: 'Beta' },
]

function oversizedAssets(): CanvasAssetReference[] {
    // 中文经 encodeURIComponent 每字符占 9 字节，确保编码后超出预算。
    const heavy = '界'.repeat(ENCODED_URL_BUDGET)
    return [{ asset_kind: 'document', id: 'doc1', name: 'Heavy', description: heavy }]
}

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    if (typeof window !== 'undefined') {
        window.sessionStorage.clear()
    }
})

describe('buildDraftHref', () => {
    it('keeps short selections on the legacy ?assets= deep link with from', () => {
        const result = buildDraftHref(sampleAssets, '/codesets')

        expect(result).toMatchObject({ ok: true, via: 'url' })
        if (!result.ok) return
        expect(result.href.startsWith('/paradigms/draft?assets=')).toBe(true)
        expect(result.href).toContain('from=%2Fcodesets')
        // 深链内容可逆解析回原始 assets。
        const url = new URL(result.href, 'https://app.local')
        expect(parseCanvasAssets(url.searchParams.get('assets'))).toEqual(sampleAssets)
        // 短 payload 不得触碰 sessionStorage。
        expect(window.sessionStorage.length).toBe(0)
    })

    it('hands oversized selections off via ?selection_key= and sessionStorage', () => {
        const assets = oversizedAssets()
        const result = buildDraftHref(assets, '/diagram-sets')

        expect(result).toMatchObject({ ok: true, via: 'selection-key' })
        if (!result.ok) return
        const url = new URL(result.href, 'https://app.local')
        const key = url.searchParams.get('selection_key')
        expect(key).toMatch(/^[0-9a-f-]{36}$/i)
        expect(url.searchParams.get('from')).toBe('/diagram-sets')
        // storage 中的 payload 可完整读回。
        const raw = window.sessionStorage.getItem(`${SELECTION_STORAGE_PREFIX}${key}`)
        expect(raw).not.toBeNull()
        expect(JSON.parse(raw!).data).toEqual(assets)
    })

    it('refuses to navigate when sessionStorage write fails', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('quota exceeded', 'QuotaExceededError')
        })

        const result = buildDraftHref(oversizedAssets(), '/doc-collections')

        expect(result).toEqual({ ok: false, error: 'storage-unavailable' })
        // 失败结果不携带 href，调用方据此不导航。
        expect('href' in result).toBe(false)
    })

    it('rejects empty selections before any storage or URL work', () => {
        const result = buildDraftHref([], '/codesets')

        expect(result).toEqual({ ok: false, error: 'empty-selection' })
        expect(window.sessionStorage.length).toBe(0)
    })
})

describe('parseCanvasAssets / filterCanvasAssets', () => {
    it('parses the legacy ?assets= JSON payload', () => {
        expect(parseCanvasAssets(JSON.stringify(sampleAssets))).toEqual(sampleAssets)
    })

    it('returns [] for malformed JSON, non-arrays, null and empty input', () => {
        expect(parseCanvasAssets('{broken')).toEqual([])
        expect(parseCanvasAssets('{"a":1}')).toEqual([])
        expect(parseCanvasAssets(null)).toEqual([])
        expect(parseCanvasAssets('')).toEqual([])
    })

    it('drops entries with bad asset_kind or missing string id/name', () => {
        const mixed = [
            { asset_kind: 'codeset', id: 'c1', name: 'Alpha' },
            { asset_kind: 'table', id: 't1', name: 'Nope' },
            { asset_kind: 'diagram', id: 42, name: 'Bad id' },
            { asset_kind: 'document', id: 'd1' },
            null,
            'garbage',
        ]
        expect(filterCanvasAssets(mixed)).toEqual([{ asset_kind: 'codeset', id: 'c1', name: 'Alpha' }])
        expect(filterCanvasAssets('not-an-array')).toEqual([])
    })
})

describe('resolveDraftSelection', () => {
    it('reads assets from the legacy ?assets= channel', () => {
        const resolved = resolveDraftSelection({ assets: JSON.stringify(sampleAssets), selectionKey: null })

        expect(resolved).toEqual({ assets: sampleAssets, handoffFailed: false })
    })

    it('reads assets back from a valid selection_key', () => {
        const key = writeSelection('draft-assets', sampleAssets)

        const resolved = resolveDraftSelection({ assets: null, selectionKey: key })

        expect(resolved).toEqual({ assets: sampleAssets, handoffFailed: false })
    })

    it('prefers ?assets= when both channels are present', () => {
        const storedAssets: CanvasAssetReference[] = [{ asset_kind: 'document', id: 'stored', name: 'Stored' }]
        const key = writeSelection('draft-assets', storedAssets)

        const resolved = resolveDraftSelection({ assets: JSON.stringify(sampleAssets), selectionKey: key })

        expect(resolved).toEqual({ assets: sampleAssets, handoffFailed: false })
    })

    it('survives invalid, unknown, expired or cross-kind keys with a recoverable failure flag', () => {
        for (const selectionKey of ['not-a-uuid', '00000000-0000-0000-0000-000000000000']) {
            const resolved = resolveDraftSelection({ assets: null, selectionKey })
            expect(resolved).toEqual({ assets: [], handoffFailed: true })
        }
        // kind 不匹配（fusion-ids 不能当 draft-assets 用）。
        const fusionKey = writeSelection('fusion-ids', ['p1'])
        expect(resolveDraftSelection({ assets: null, selectionKey: fusionKey })).toEqual({ assets: [], handoffFailed: true })
        // payload 数据形状非法。
        const badDataKey = writeSelection('draft-assets', { nope: true })
        expect(resolveDraftSelection({ assets: null, selectionKey: badDataKey })).toEqual({ assets: [], handoffFailed: true })
    })

    it('returns an empty, non-failed selection when no channel is present', () => {
        expect(resolveDraftSelection({ assets: null, selectionKey: null })).toEqual({ assets: [], handoffFailed: false })
    })
})
