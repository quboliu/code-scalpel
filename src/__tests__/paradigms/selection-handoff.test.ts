import { afterEach, describe, expect, it, vi } from 'vitest'

import {
    ENCODED_URL_BUDGET,
    SELECTION_STORAGE_PREFIX,
    SELECTION_TTL_MS,
    encodedUrlWithinBudget,
    readSelection,
    writeSelection,
} from '@/modules/paradigms/selection-handoff'
import { paradigmsApi } from '@/lib/api/domains/paradigms'

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    if (typeof window !== 'undefined') {
        window.sessionStorage.clear()
    }
})

describe('writeSelection / readSelection', () => {
    it('writes a payload that can be read back by UUID without being consumed', () => {
        const data = [{ asset_kind: 'diagram', id: 'a1' }]
        const uuid = writeSelection('draft-assets', data)

        const first = readSelection<typeof data>(uuid)
        expect(first).toMatchObject({ kind: 'draft-assets', data })
        expect(typeof first?.createdAt).toBe('number')

        // 正常读取不删除：刷新后可恢复。
        const second = readSelection<typeof data>(uuid)
        expect(second).toEqual(first)
    })

    it('stores under the cs-paradigm-selection/v1/<uuid> key', () => {
        const uuid = writeSelection('fusion-ids', ['p1', 'p2'])

        const keys = Object.keys(window.sessionStorage)
        expect(keys).toEqual([`${SELECTION_STORAGE_PREFIX}${uuid}`])
        expect(window.sessionStorage.getItem(`${SELECTION_STORAGE_PREFIX}${uuid}`)).not.toBeNull()
    })

    it('honors expectedKind and returns null on kind mismatch', () => {
        const uuid = writeSelection('draft-assets', ['a1'])

        expect(readSelection(uuid, 'draft-assets')).not.toBeNull()
        expect(readSelection(uuid, 'fusion-ids')).toBeNull()
        // kind 不匹配不误删原记录。
        expect(readSelection(uuid)).not.toBeNull()
    })

    it('lazily deletes expired records', () => {
        const now = 1_700_000_000_000
        const dateSpy = vi.spyOn(Date, 'now').mockReturnValue(now)
        const uuid = writeSelection('draft-assets', ['a1'])
        const storageKey = `${SELECTION_STORAGE_PREFIX}${uuid}`
        dateSpy.mockReturnValue(now + SELECTION_TTL_MS + 1)

        expect(readSelection(uuid)).toBeNull()
        expect(window.sessionStorage.getItem(storageKey)).toBeNull()

        dateSpy.mockRestore()
    })

    it('keeps records that are still within the TTL', () => {
        const now = 1_700_000_000_000
        const dateSpy = vi.spyOn(Date, 'now').mockReturnValue(now)
        const uuid = writeSelection('draft-assets', ['a1'])
        dateSpy.mockReturnValue(now + SELECTION_TTL_MS)

        expect(readSelection(uuid)).not.toBeNull()

        dateSpy.mockRestore()
    })

    it('rejects forged keys: full storage key, path, arbitrary string, empty values', () => {
        const uuid = writeSelection('draft-assets', ['a1'])

        expect(readSelection(`${SELECTION_STORAGE_PREFIX}${uuid}`)).toBeNull()
        expect(readSelection('../etc/passwd')).toBeNull()
        expect(readSelection('not-a-uuid')).toBeNull()
        expect(readSelection('')).toBeNull()
        expect(readSelection(null)).toBeNull()
        expect(readSelection(undefined)).toBeNull()
        // 伪造的合法 UUID 但 storage 中无记录。
        expect(readSelection('00000000-0000-0000-0000-000000000000')).toBeNull()
    })

    it('returns null for corrupted JSON payloads', () => {
        const uuid = '11111111-2222-3333-4444-555555555555'
        window.sessionStorage.setItem(`${SELECTION_STORAGE_PREFIX}${uuid}`, '{broken json')

        expect(readSelection(uuid)).toBeNull()
    })

    it('returns null for payloads with an invalid kind or non-numeric createdAt', () => {
        const badKind = '11111111-2222-3333-4444-555555555555'
        window.sessionStorage.setItem(
            `${SELECTION_STORAGE_PREFIX}${badKind}`,
            JSON.stringify({ kind: 'other-kind', data: [], createdAt: Date.now() }),
        )
        expect(readSelection(badKind)).toBeNull()

        const badCreatedAt = '66666666-7777-8888-9999-000000000000'
        window.sessionStorage.setItem(
            `${SELECTION_STORAGE_PREFIX}${badCreatedAt}`,
            JSON.stringify({ kind: 'draft-assets', data: [], createdAt: 'now' }),
        )
        expect(readSelection(badCreatedAt)).toBeNull()
    })
})

describe('encodedUrlWithinBudget', () => {
    it('accepts values whose encoded form fits the budget', () => {
        expect(encodedUrlWithinBudget('a'.repeat(ENCODED_URL_BUDGET))).toBe(true)
        expect(encodedUrlWithinBudget('?assets=a1,a2')).toBe(true)
    })

    it('rejects values whose encoded form exceeds the budget', () => {
        expect(encodedUrlWithinBudget('a'.repeat(ENCODED_URL_BUDGET + 1))).toBe(false)
        // 中文经 encodeURIComponent 每字符占 9 字节，预算判断基于编码后长度。
        const heavy = '界'.repeat(Math.ceil((ENCODED_URL_BUDGET + 1) / 9))
        expect(encodedUrlWithinBudget(heavy)).toBe(false)
    })
})

describe('SSR / no sessionStorage environments', () => {
    it('readSelection returns null and writeSelection throws a predictable error', () => {
        vi.stubGlobal('window', undefined)

        expect(readSelection('11111111-2222-3333-4444-555555555555')).toBeNull()
        expect(() => writeSelection('draft-assets', ['a1'])).toThrowError(
            'selection handoff storage is unavailable',
        )
    })
})

describe('paradigmsApi draft signal passthrough', () => {
    function stubOkFetch() {
        const fetchMock = vi.fn<typeof fetch>(async () =>
            new Response(JSON.stringify({
                title: 't',
                summary: 's',
                body_markdown: 'b',
                applicability: 'a',
            }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }),
        )
        vi.stubGlobal('fetch', fetchMock)
        return fetchMock
    }

    it('createDraft forwards options.signal to the fetch RequestInit', async () => {
        const fetchMock = stubOkFetch()
        const controller = new AbortController()

        await paradigmsApi.createDraft(
            { target_kind: 'diagram', intent: 'test' },
            { signal: controller.signal },
        )

        expect(fetchMock).toHaveBeenCalledTimes(1)
        const [url, init] = fetchMock.mock.calls[0]
        expect(String(url)).toContain('/paradigms/draft')
        expect(init?.method).toBe('POST')
        expect(init?.signal).toBe(controller.signal)
    })

    it('createFusionDraft forwards options.signal to the fetch RequestInit', async () => {
        const fetchMock = stubOkFetch()
        const controller = new AbortController()

        await paradigmsApi.createFusionDraft(
            { paradigm_ids: ['p1', 'p2'] },
            { signal: controller.signal },
        )

        expect(fetchMock).toHaveBeenCalledTimes(1)
        const [url, init] = fetchMock.mock.calls[0]
        expect(String(url)).toContain('/paradigms/fuse/draft')
        expect(init?.method).toBe('POST')
        expect(init?.signal).toBe(controller.signal)
    })

    it('legacy calls without options still work and carry no signal requirement', async () => {
        const fetchMock = stubOkFetch()

        const draft = await paradigmsApi.createDraft({ target_kind: 'diagram' })
        expect(draft.title).toBe('t')

        const [url, init] = fetchMock.mock.calls[0]
        expect(String(url)).toContain('/paradigms/draft')
        expect(init?.method).toBe('POST')
        expect(init?.signal).toBeUndefined()
    })
})
