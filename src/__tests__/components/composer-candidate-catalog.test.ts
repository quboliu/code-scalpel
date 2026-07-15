import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    fetchCodesetCandidates,
    fetchDiagramParadigmCandidates,
    fetchDiagramSetCandidates,
    fetchDiagramSetWithBuiltinCandidates,
    fetchDocumentCandidates,
    fetchMyMarkdownFileCandidates,
    fetchParadigmAssetCandidates,
    fetchProjectFileCandidates,
    fetchProjectSymbolCandidates,
    fetchReferenceLabel,
    fetchWritingParadigmCandidates,
} from '@/components/composer/candidateCatalog'
import { api } from '@/lib/api'

vi.mock('@/lib/api', () => ({
    api: {
        composer: {
            candidatesCodeset: vi.fn(),
            candidatesDiagramSet: vi.fn(),
            candidatesDocument: vi.fn(),
            candidatesWritingParadigm: vi.fn(),
            candidatesDiagramParadigm: vi.fn(),
            candidatesSymbol: vi.fn(),
            candidatesFile: vi.fn(),
        },
        space: {
            listMyFiles: vi.fn(),
        },
        paradigms: {
            listByAsset: vi.fn(),
        },
    },
}))

describe('composer candidate catalog', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('normalises shared asset candidates to Composer CandidateItem shape', async () => {
        vi.mocked(api.composer.candidatesCodeset).mockResolvedValue({
            projects: [{ id: 'p1', name: 'code-scalpel', language: 'Go', description: 'Agent IDE' }],
            total: 1,
        } as any)
        vi.mocked(api.composer.candidatesDocument).mockResolvedValue({
            documents: [{ id: 'd1', title: '目标文档', markdown: '# Goal', word_count: 120 }],
            total: 1,
        } as any)
        vi.mocked(api.composer.candidatesWritingParadigm).mockResolvedValue({
            templates: [{ id: 'tpl-v1', template_name: '架构反思', version_no: 3, body_markdown: '# 模板' }],
            total: 1,
        } as any)
        vi.mocked(api.composer.candidatesDiagramParadigm).mockResolvedValue({
            paradigms: [{ id: 'gp1', name: 'D2 架构图', engine: 'd2', description: '清晰分层' }],
            total: 1,
        } as any)

        await expect(fetchCodesetCandidates({ q: 'code', pageSize: 9 })).resolves.toEqual({
            items: [
                {
                    id: 'p1',
                    name: 'code-scalpel',
                    meta: { sub: 'Go', description: 'Agent IDE' },
                },
            ],
        })
        await expect(fetchDocumentCandidates({ q: '目标' })).resolves.toEqual({
            items: [{ id: 'd1', name: '目标文档', meta: { preview: '# Goal', count: 120 } }],
        })
        await expect(fetchWritingParadigmCandidates({ q: '架构' })).resolves.toEqual({
            items: [{ id: 'tpl-v1', name: '架构反思 v3', meta: { preview: '# 模板' } }],
        })
        await expect(fetchDiagramParadigmCandidates({ q: 'D2', engine: 'd2' })).resolves.toEqual({
            items: [
                {
                    id: 'gp1',
                    name: 'D2 架构图',
                    meta: { engine: 'd2', sub: '清晰分层', description: '清晰分层' },
                },
            ],
        })

        expect(api.composer.candidatesCodeset).toHaveBeenCalledWith({ q: 'code', page_size: 9 })
        expect(api.composer.candidatesDiagramParadigm).toHaveBeenCalledWith({
            q: 'D2',
            engine: 'd2',
            page_size: 8,
        })
    })

    it('keeps diagram engine filtering and dedupes Cody builtin diagram candidates', async () => {
        vi.mocked(api.composer.candidatesDiagramSet)
            .mockResolvedValueOnce({
                items: [
                    {
                        id: 'mine-1',
                        name: '我的图',
                        engine: 'mermaid',
                        thumbnail: 'thumb',
                        source: 'flowchart TD',
                        summary: 'summary',
                    },
                ],
                total: 1,
            } as any)
            .mockResolvedValueOnce({
                items: [
                    { id: 'mine-1', name: '重复图', engine: 'mermaid' },
                    { id: 'builtin-1', name: '内置图', engine: 'mermaid', description: 'builtin' },
                ],
                total: 2,
            } as any)

        await expect(fetchDiagramSetWithBuiltinCandidates({ q: '图', engine: 'mermaid', pageSize: 5 })).resolves.toEqual({
            items: [
                {
                    id: 'mine-1',
                    name: '我的图',
                    meta: {
                        engine: 'mermaid',
                        thumbnail: 'thumb',
                        source: 'flowchart TD',
                        description: 'summary',
                    },
                },
                {
                    id: 'builtin-1',
                    name: '内置图',
                    meta: {
                        engine: 'mermaid',
                        thumbnail: undefined,
                        source: undefined,
                        description: 'builtin',
                    },
                },
            ],
        })

        expect(api.composer.candidatesDiagramSet).toHaveBeenNthCalledWith(1, {
            q: '图',
            engine: 'mermaid',
            page_size: 5,
            scope: 'mine',
        })
        expect(api.composer.candidatesDiagramSet).toHaveBeenNthCalledWith(2, {
            q: '图',
            engine: 'mermaid',
            page_size: 5,
            scope: 'public',
            source_kind: 'builtin',
        })
    })

    it('normalises project-scoped symbol and file candidates', async () => {
        vi.mocked(api.composer.candidatesSymbol).mockResolvedValue({
            items: [
                {
                    element_id: 'sym-1',
                    name: 'Run',
                    qualified_name: 'agent.Run',
                    file: 'pkg/agent/run.go',
                    start_line: 42,
                },
                {
                    element_id: 'sym-2',
                    name: 'Loop',
                    qualified_name: 'agent.Loop',
                },
            ],
        } as any)
        vi.mocked(api.composer.candidatesFile).mockResolvedValue([
            { path: 'pkg/agent/run.go', name: 'run.go' },
        ] as any)

        await expect(fetchProjectSymbolCandidates('project-1', { q: 'run', pageSize: 4 })).resolves.toEqual({
            items: [
                {
                    id: 'sym-1',
                    name: 'Run',
                    meta: { sub: 'pkg/agent/run.go:42', description: 'agent.Run' },
                },
                {
                    id: 'sym-2',
                    name: 'Loop',
                    meta: { sub: 'agent.Loop', description: 'agent.Loop' },
                },
            ],
        })
        await expect(fetchProjectFileCandidates('project-1', { q: 'agent' })).resolves.toEqual({
            items: [{ id: 'pkg/agent/run.go', name: 'run.go', meta: { sub: 'pkg/agent/run.go' } }],
        })

        expect(api.composer.candidatesSymbol).toHaveBeenCalledWith({
            projectId: 'project-1',
            q: 'run',
            page_size: 4,
        })
    })

    it('normalises Cody markdown file candidates and label lookup through the catalog', async () => {
        vi.mocked(api.space.listMyFiles).mockResolvedValue({
            items: [
                {
                    id: 'file-1',
                    name: 'GOAL.md',
                    path: 'docs/GOAL.md',
                    project_id: 'project-1',
                    project_name: 'code-scalpel',
                    file_kind: 'markdown',
                },
            ],
            total: 1,
        } as any)
        vi.mocked(api.composer.candidatesWritingParadigm).mockResolvedValue({
            templates: [{ id: 'tpl-v2', template_name: '复盘', version_no: 2, body_markdown: '# 复盘' }],
            total: 1,
        } as any)

        await expect(fetchMyMarkdownFileCandidates({ q: 'goal', pageSize: 3 })).resolves.toEqual({
            items: [
                {
                    id: 'file-1',
                    name: 'GOAL.md',
                    meta: {
                        sub: 'code-scalpel · docs/GOAL.md',
                        description: 'docs/GOAL.md',
                        file_kind: 'markdown',
                        project_id: 'project-1',
                    },
                },
            ],
        })
        await expect(fetchReferenceLabel('file', 'file-1')).resolves.toBe('GOAL.md')
        await expect(fetchReferenceLabel('writing_paradigm', 'tpl-v2')).resolves.toBe('复盘 v2')
        await expect(fetchReferenceLabel('symbol', 'sym-1')).resolves.toBeNull()

        expect(api.space.listMyFiles).toHaveBeenCalledWith({ kinds: 'markdown', q: 'goal', page_size: 3 })
        expect(api.space.listMyFiles).toHaveBeenCalledWith({ kinds: 'markdown', q: '', page_size: 50 })
    })

    it('still supports plain mine-only diagram set lookup for non-Cody surfaces', async () => {
        vi.mocked(api.composer.candidatesDiagramSet).mockResolvedValue({
            items: [{ id: 'diagram-1', name: '图集', engine: 'd2', description: 'desc' }],
            total: 1,
        } as any)

        await expect(fetchDiagramSetCandidates({ q: '图', pageSize: 6 })).resolves.toEqual({
            items: [
                {
                    id: 'diagram-1',
                    name: '图集',
                    meta: {
                        engine: 'd2',
                        thumbnail: undefined,
                        source: undefined,
                        description: 'desc',
                    },
                },
            ],
        })
        expect(api.composer.candidatesDiagramSet).toHaveBeenCalledWith({
            q: '图',
            engine: undefined,
            page_size: 6,
            scope: undefined,
            source_kind: undefined,
        })
    })

    it('keeps scanning fetched owner assets when the first page-sized batch has no paradigms', async () => {
        vi.mocked(api.composer.candidatesCodeset).mockResolvedValue({
            projects: [
                { id: 'codeset-empty', name: 'Empty codeset' },
                { id: 'codeset-linked', name: 'Linked codeset' },
            ],
            total: 2,
        } as any)
        vi.mocked(api.composer.candidatesDocument).mockResolvedValue({
            documents: [
                { id: 'document-empty-1', title: 'Empty document 1' },
                { id: 'document-empty-2', title: 'Empty document 2' },
            ],
            total: 2,
        } as any)
        vi.mocked(api.composer.candidatesDiagramSet).mockResolvedValue({ items: [], total: 0 } as any)
        vi.mocked(api.paradigms.listByAsset).mockImplementation(async ({ asset_id }) => ({
            paradigms: [],
            total: asset_id === 'codeset-linked' ? 2 : 0,
        } as any))

        await expect(fetchParadigmAssetCandidates({ q: '', pageSize: 2 })).resolves.toMatchObject({
            items: [
                {
                    id: 'codeset-linked',
                    reference: {
                        kind: 'asset',
                        assetKind: 'codeset',
                        id: 'codeset-linked',
                        paradigmCount: 2,
                    },
                },
            ],
        })

        expect(api.paradigms.listByAsset).toHaveBeenCalledWith({
            asset_kind: 'codeset',
            asset_id: 'codeset-linked',
        })
    })
})
