import { afterEach, describe, expect, it, vi } from 'vitest'

import { docCreationApi } from './docCreation'
import { generationApi } from './generation'

function okJson(body: unknown = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('paradigm reference request contracts', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('passes plan references on create and preserves an explicit empty array on update', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => okJson())
    vi.stubGlobal('fetch', fetchMock)
    const references = [
      { kind: 'paradigm' as const, id: '10010203-0405-4607-8809-0a0b0c0d0e0f' },
      {
        kind: 'asset' as const,
        asset_kind: 'codeset' as const,
        id: '20010203-0405-4607-8809-0a0b0c0d0e0f',
      },
    ]

    await docCreationApi.createPlan({ goal: '起草文档', paradigm_references: references })
    await docCreationApi.updatePlan('plan-1', { paradigm_references: [] })

    const createBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))
    const updateBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))
    expect(createBody.paradigm_references).toEqual(references)
    expect(updateBody).toEqual({ paradigm_references: [] })
  })

  it('keeps direct-generation references at the top level rather than request_config', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => okJson())
    vi.stubGlobal('fetch', fetchMock)
    const references = [
      {
        kind: 'asset' as const,
        asset_kind: 'document' as const,
        id: '30010203-0405-4607-8809-0a0b0c0d0e0f',
      },
    ]

    await generationApi.create('project-1', {
      mode: 'document',
      target_kind: 'architecture',
      diagram_set_id: 'diagram-set-1',
      diagram_set_version_id: 'diagram-version-1',
      request_config: { temperature: 0.2 },
      paradigm_references: references,
    })

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))
    expect(body.paradigm_references).toEqual(references)
    expect(body.request_config).toEqual({ temperature: 0.2 })
    expect(body.request_config).not.toHaveProperty('paradigm_references')
  })
})
