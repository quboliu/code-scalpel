import { afterEach, describe, expect, it, vi } from 'vitest'

import { createDocPlan, generateDocPlan } from './docCreation'

describe('studio doc creation paradigm references', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends paradigm and asset references at the top level when creating a plan', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ id: 'plan-1' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await createDocPlan({
      targetDocumentId: 'document-1',
      goal: '重写这篇文档',
      paradigmReferences: [
        { kind: 'paradigm', id: '10010203-0405-4607-8809-0a0b0c0d0e0f' },
        { kind: 'asset', asset_kind: 'document', id: '20010203-0405-4607-8809-0a0b0c0d0e0f' },
      ],
    })

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('/api/cs/doc-creation/plans')
    expect(JSON.parse(String(init?.body))).toMatchObject({
      goal: '重写这篇文档',
      target_document_id: 'document-1',
      paradigm_references: [
        { kind: 'paradigm', id: '10010203-0405-4607-8809-0a0b0c0d0e0f' },
        { kind: 'asset', asset_kind: 'document', id: '20010203-0405-4607-8809-0a0b0c0d0e0f' },
      ],
    })
  })

  it('keeps resolved references alongside the generated proposal', async () => {
    const response = {
      proposal: {
        id: 'proposal-1',
        status: 'pending',
        operation_type: 'rewrite_document',
        preview_markdown: '# Draft',
      },
      resolved_references: [
        {
          paradigm_id: '30010203-0405-4607-8809-0a0b0c0d0e0f',
          title: '证据驱动写作',
          origin: 'user',
          latest_version_no: 0,
        },
      ],
    }
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify(response), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(generateDocPlan('plan-1')).resolves.toEqual(response)
  })
})
