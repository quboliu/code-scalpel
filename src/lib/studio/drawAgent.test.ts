import { afterEach, describe, expect, it, vi } from 'vitest'

import { diagramSetIdForDrawAgent, streamDrawAgent } from './drawAgent'
import type { StudioNode } from './store'

const baseNode = {
  id: 'node-1',
  parentId: null,
  name: 'Draft',
  updatedAt: '2026-07-01T00:00:00.000Z',
  sortOrder: 0,
} satisfies Partial<StudioNode>

describe('diagramSetIdForDrawAgent', () => {
  it('returns refId for diagram nodes', () => {
    const node: StudioNode = { ...baseNode, kind: 'diagram', engine: 'drawio', refId: 'diagram-set-1' } as StudioNode

    expect(diagramSetIdForDrawAgent(node)).toBe('diagram-set-1')
  })

  it('does not return document ids for markdown nodes', () => {
    const node: StudioNode = { ...baseNode, kind: 'document', refId: 'document-1' } as StudioNode

    expect(diagramSetIdForDrawAgent(node)).toBeUndefined()
  })

  it('omits empty diagram refs', () => {
    const node: StudioNode = { ...baseNode, kind: 'diagram', engine: 'drawio' } as StudioNode

    expect(diagramSetIdForDrawAgent(node)).toBeUndefined()
    expect(diagramSetIdForDrawAgent(null)).toBeUndefined()
  })
})

describe('streamDrawAgent', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps conversation and diagram identity in the POST body', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('event: done\ndata: {}\n\n'))
          controller.close()
        },
      })
      return new Response(body, { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await streamDrawAgent(
      {
        engine: 'drawio',
        source: '<mxGraphModel />',
        message: '把选中的节点改成绿色',
        conversation_id: '00010203-0405-4607-8809-0a0b0c0d0e0f',
        diagram_set_id: 'diagram-set-1',
        paradigm_references: [
          { kind: 'paradigm', id: '10010203-0405-4607-8809-0a0b0c0d0e0f' },
          { kind: 'asset', asset_kind: 'diagram', id: '20010203-0405-4607-8809-0a0b0c0d0e0f' },
        ],
      },
      {},
    )

    const init = fetchMock.mock.calls[0]?.[1]
    if (!init) throw new Error('fetch init missing')
    expect(JSON.parse(String(init.body))).toMatchObject({
      conversation_id: '00010203-0405-4607-8809-0a0b0c0d0e0f',
      diagram_set_id: 'diagram-set-1',
      paradigm_references: [
        { kind: 'paradigm', id: '10010203-0405-4607-8809-0a0b0c0d0e0f' },
        { kind: 'asset', asset_kind: 'diagram', id: '20010203-0405-4607-8809-0a0b0c0d0e0f' },
      ],
    })
  })

  it('dispatches the references.resolved array before the stream completes', async () => {
    const resolved = [
      {
        paradigm_id: '30010203-0405-4607-8809-0a0b0c0d0e0f',
        title: '分层单体',
        origin: 'system' as const,
        latest_version_no: 3,
        via_asset: {
          asset_kind: 'diagram' as const,
          id: '40010203-0405-4607-8809-0a0b0c0d0e0f',
        },
        truncated: true,
      },
    ]
    const fetchMock = vi.fn(async () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              `event: references.resolved\ndata: ${JSON.stringify(resolved)}\n\nevent: done\ndata: {}\n\n`,
            ),
          )
          controller.close()
        },
      })
      return new Response(body, { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const onReferencesResolved = vi.fn()

    await streamDrawAgent(
      { engine: 'drawio', source: '', message: '创建架构图' },
      { onReferencesResolved },
    )

    expect(onReferencesResolved).toHaveBeenCalledOnce()
    expect(onReferencesResolved).toHaveBeenCalledWith(resolved)
  })
})
