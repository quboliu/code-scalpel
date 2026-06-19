import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ProjectOverviewPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel'
import type {
    CardsFile,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsSelection,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type { CardsDiffOverlay } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDiffOverlay'
import { buildCardsTourSteps } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards ProjectOverviewPanel diff summary', () => {
    it('renders real project metadata when the model provides UA project meta', () => {
        renderOverview(undefined, modelFixture({
            name: 'Understand Anything',
            description: 'Native UA project metadata.',
            languages: ['TypeScript', 'Go'],
            frameworks: ['Next.js', 'Gin'],
            analyzedAt: '2026-06-19T12:00:00.000Z',
            gitCommitHash: 'abc123',
        }))

        expect(screen.getByRole('heading', { name: 'Understand Anything' })).toBeTruthy()
        expect(screen.getByText('Native UA project metadata.')).toBeTruthy()
        expect(screen.getByText('TypeScript')).toBeTruthy()
        expect(screen.getByText('Go')).toBeTruthy()
        expect(screen.getByText('框架')).toBeTruthy()
        expect(screen.getByText('Next.js')).toBeTruthy()
        expect(screen.getByText('Gin')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-project-analyzed-at').textContent).toContain('2026-06-19')
    })

    it('falls back to the existing stats summary when project metadata is missing', () => {
        renderOverview()

        expect(screen.getByRole('heading', { name: 'Code Scalpel Cards' })).toBeTruthy()
        expect(screen.getByText('2 包，2 文件，3 符号。')).toBeTruthy()
        expect(screen.queryByText('框架')).toBeNull()
        expect(screen.queryByTestId('ua-cards-project-analyzed-at')).toBeNull()
    })

    it('hides the diff summary when no diff overlay is available', () => {
        renderOverview()

        expect(screen.queryByTestId('ua-cards-diff-summary')).toBeNull()
    })

    it('renders changed and affected diff metrics in the sidebar overview', () => {
        renderOverview(diffOverlayFixture())

        const summary = screen.getByTestId('ua-cards-diff-summary')
        expect(summary.textContent).toContain('差异')
        expect(summary.textContent).toContain('变更节点')
        expect(summary.textContent).toContain('受影响节点')
        expect(summary.textContent).toContain('相关关系')
        expect(summary.textContent).toContain('pkg/agent/tool.go')
        expect(summary.textContent).toContain('Runtime agent')
        expect(summary.textContent).toContain('Runtime api')
        expect(summary.textContent).toContain('1 个变更文件没有映射到图谱')
    })

    it('renders overview distribution colors from UA theme variables', () => {
        renderOverview(undefined, mixedCategoryModelFixture())

        expect(screen.getByTestId('ua-cards-type-dot-package').getAttribute('style')).toContain('--color-node-module')
        expect(screen.getByTestId('ua-cards-type-dot-file').getAttribute('style')).toContain('--color-node-file')
        expect(screen.getByTestId('ua-cards-type-progress-symbol').getAttribute('style')).toContain('--color-node-function')
        expect(screen.getByTestId('ua-cards-file-category-dot-code').getAttribute('style')).toContain('--color-node-function')
    })

    it('hides the file category breakdown for code-only projects like UA', () => {
        renderOverview()

        expect(screen.queryByTestId('ua-cards-file-category-breakdown')).toBeNull()
    })

    it('renders file categories in the UA canonical order when non-code files exist', () => {
        renderOverview(undefined, mixedCategoryModelFixture())

        const breakdown = screen.getByTestId('ua-cards-file-category-breakdown')
        const text = breakdown.textContent ?? ''
        expect(text.indexOf('代码')).toBeLessThan(text.indexOf('配置'))
        expect(text.indexOf('配置')).toBeLessThan(text.indexOf('文档'))
        expect(text.indexOf('文档')).toBeLessThan(text.indexOf('基础设施'))
    })
})

function renderOverview(diffOverlay?: CardsDiffOverlay, model = modelFixture()) {
    const locale = getCardsLocale('zh')
    render(
        <ProjectOverviewPanel
            model={model}
            locale={locale}
            diffOverlay={diffOverlay}
            activeLayerId={null}
            tourActive={false}
            tourIndex={0}
            tourSteps={buildCardsTourSteps(model, locale)}
            onStartTour={vi.fn()}
            onTourStep={vi.fn()}
            onReveal={vi.fn()}
        />,
    )
}

function diffOverlayFixture(): CardsDiffOverlay {
    return {
        changedFiles: ['pkg/agent/tool.go'],
        mappedFiles: [],
        unmappedFiles: ['pkg/missing.go'],
        changedNodeIds: new Set(['layer:Runtime agent', 'pkg:pkg/agent', 'file:pkg/agent/tool.go']),
        affectedNodeIds: new Set(['layer:Runtime api']),
        impactedRelationIds: new Set(['rel:1', 'rel:2']),
    }
}

function mixedCategoryModelFixture(): CardsGraphModel {
    const base = modelFixture()
    const files: CardsFile[] = [
        ...base.files,
        fileFixture('app.config.json', 'pkg/agent'),
        fileFixture('settings.yaml', 'pkg/agent'),
        fileFixture('docs/overview.md', 'pkg/api'),
        fileFixture('docs/api.md', 'pkg/api'),
        fileFixture('docs/runbook.md', 'pkg/api'),
        fileFixture('deployments/docker-compose.yml', 'pkg/api'),
    ]
    return {
        ...base,
        files,
        stats: {
            ...base.stats,
            files: files.length,
        },
    }
}

function fileFixture(id: string, packageId: string): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name: id.split('/').pop() ?? id,
        packageId,
        color: '#d4a574',
        loc: 20,
        symbolCount: 0,
        renderedSymbolCount: 0,
        hiddenSymbolCount: 0,
        symbols: [],
    }
}

function modelFixture(project: CardsGraphModel['project'] = null): CardsGraphModel {
    const agentFile: CardsFile = {
        id: 'pkg/agent/tool.go',
        nodeId: 'file:pkg/agent/tool.go',
        name: 'tool.go',
        packageId: 'pkg/agent',
        color: '#d4a574',
        loc: 100,
        symbolCount: 2,
        renderedSymbolCount: 2,
        hiddenSymbolCount: 0,
        symbols: [],
    }
    const apiFile: CardsFile = {
        id: 'pkg/api/server.go',
        nodeId: 'file:pkg/api/server.go',
        name: 'server.go',
        packageId: 'pkg/api',
        color: '#4a7c9b',
        loc: 80,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [],
    }
    const agentPkg: CardsPackage = packageFixture('pkg/agent', [agentFile])
    const apiPkg: CardsPackage = packageFixture('pkg/api', [apiFile])
    const agentLayer: CardsLayer = layerFixture('Runtime agent', [agentPkg])
    const apiLayer: CardsLayer = layerFixture('Runtime api', [apiPkg])
    const nodeToSelection = new Map<string, CardsSelection>([
        [agentLayer.nodeId, { kind: 'layer', id: agentLayer.id, nodeId: agentLayer.nodeId, layer: agentLayer }],
        [apiLayer.nodeId, { kind: 'layer', id: apiLayer.id, nodeId: apiLayer.nodeId, layer: apiLayer }],
        [agentPkg.nodeId, { kind: 'package', id: agentPkg.id, nodeId: agentPkg.nodeId, pkg: agentPkg }],
        [agentFile.nodeId, { kind: 'file', id: agentFile.id, nodeId: agentFile.nodeId, file: agentFile, pkg: agentPkg }],
    ])

    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map([[agentPkg.id, agentLayer], [apiPkg.id, apiLayer]]),
        detailByPackage: new Map(),
        layers: [agentLayer, apiLayer],
        packages: [agentPkg, apiPkg],
        files: [agentFile, apiFile],
        symbols: [],
        relations: [],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 2,
            files: 2,
            symbols: 3,
            renderedSymbols: 3,
            hiddenSymbols: 0,
            relations: 2,
            renderedRelations: 2,
        },
        issues: [],
        project,
    }
}

function packageFixture(id: string, files: CardsFile[]): CardsPackage {
    return {
        id,
        nodeId: `pkg:${id}`,
        title: id,
        color: files[0]?.color ?? '#d4a574',
        islandCount: 1,
        fileCount: files.length,
        spread: 0.1,
        files,
    }
}

function layerFixture(id: string, packages: CardsPackage[]): CardsLayer {
    return {
        id,
        nodeId: `layer:${id}`,
        title: id,
        color: packages[0]?.color ?? '#d4a574',
        packageCount: packages.length,
        fileCount: packages.reduce((sum, pkg) => sum + pkg.files.length, 0),
        symbolCount: packages.reduce((sum, pkg) => sum + pkg.files.reduce((fileSum, file) => fileSum + file.symbolCount, 0), 0),
        packages,
    }
}
