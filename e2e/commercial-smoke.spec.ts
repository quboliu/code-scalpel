import { expect, test, type Page } from '@playwright/test'
import { login } from './helpers/auth'
import { attachCommercialDiagnostics, fetchJsonThroughPage, installApiProxy } from './helpers/commercial'

type MarketAsset = {
    kind: 'codeset' | 'diagram' | 'doc' | 'skill' | 'diagram_paradigm'
    id: string
    title: string
    owner_id: string
    actions: Array<'view' | 'fork' | 'reference' | 'install' | 'run' | 'borrow' | 'report'>
    capabilities: Array<'versioned' | 'publishable' | 'runnable' | 'referenceable' | 'installable' | 'has_published_snapshot'>
}

type MarketListResponse = {
    items: MarketAsset[]
    total: number
    page: number
    page_size: number
}

type Project = {
    id: string
    name: string
}

type ProjectListResponse = {
    projects: Project[]
    total: number
}

type SpaceNode = {
    name: string
    path: string
    type: 'file' | 'directory'
    children?: SpaceNode[]
}

type SpaceTreeResponse = {
    root: SpaceNode
    total_files: number
}

function attr(value: string) {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function firstFile(node: SpaceNode | undefined): SpaceNode | null {
    if (!node) return null
    if (node.type === 'file' && node.path) return node
    for (const child of node.children ?? []) {
        const found = firstFile(child)
        if (found) return found
    }
    return null
}

async function readMarketAssetsFromPage(page: Page, type: MarketAsset['kind']) {
    const responsePromise = page.waitForResponse((response) => {
        const url = response.url()
        return response.request().method() === 'GET' &&
            (url.includes('/api/v1/market/assets') || url.includes('/api/cs/market/assets')) &&
            url.includes(`type=${type}`)
    })

    await page.goto(`/market?type=${type}`, { waitUntil: 'domcontentloaded' })

    const response = await responsePromise
    expect(response.ok(), `GET ${response.url()} should succeed`).toBe(true)
    return response.json() as Promise<MarketListResponse>
}

async function findFirstProjectSpaceFile(page: Page) {
    const projects = await fetchJsonThroughPage<ProjectListResponse>(page, '/api/v1/projects?page_size=20')
    expect(projects.status, `GET ${projects.url}`).toBe(200)
    expect(Array.isArray(projects.body.projects), 'projects response shape').toBe(true)

    for (const project of projects.body.projects) {
        const tree = await fetchJsonThroughPage<SpaceTreeResponse>(
            page,
            `/api/v1/projects/${project.id}/space/tree`,
        )
        expect(tree.status, `GET ${tree.url}`).toBe(200)

        const file = firstFile(tree.body.root)
        if (file) {
            return { project, file }
        }
    }

    throw new Error('No project space file found for Studio deep-link validation.')
}

test.describe('商业路径最小全栈验证', () => {
    test.describe.configure({ timeout: 60_000 })

    test('Market doc asset 使用真实响应 owner_id 绑定渲染卡片', async ({ page }, testInfo) => {
        await installApiProxy(page)
        await login(page)
        const diagnostics = attachCommercialDiagnostics(page, testInfo)

        const payload = await readMarketAssetsFromPage(page, 'doc')
        const doc = payload.items.find((item) => item.kind === 'doc' && item.owner_id)

        expect(doc, 'Market must expose at least one doc asset with owner_id').toBeTruthy()
        const card = page.locator(
            `[data-testid="market-asset-card"][data-asset-kind="doc"][data-asset-id="${attr(doc!.id)}"]`,
        )

        await expect(card).toBeVisible()
        await expect(card).toHaveAttribute('data-owner-id', doc!.owner_id)
        await expect(card.getByText(doc!.title, { exact: true })).toBeVisible()

        expect(doc!.actions, 'doc actions should come from backend contract').toEqual(
            expect.arrayContaining(['view', 'fork']),
        )
        expect(doc!.capabilities, 'doc capabilities should come from backend contract').toEqual(
            expect.arrayContaining(['versioned', 'has_published_snapshot']),
        )

        await card.click()
        const dialog = page.getByRole('dialog')
        await expect(dialog.getByRole('button', { name: /复刻|Fork/i })).toBeVisible()
        await expect(dialog.getByRole('button', { name: /借用|Use|Borrow/i })).toHaveCount(0)
        await diagnostics.assertClean()
    })

    test('Market diagram_paradigm 暴露 fork 与 reference affordance 且不触发写请求', async ({ page }, testInfo) => {
        await installApiProxy(page)
        await login(page)
        const diagnostics = attachCommercialDiagnostics(page, testInfo)

        const payload = await readMarketAssetsFromPage(page, 'diagram_paradigm')
        const paradigm = payload.items.find((item) => item.kind === 'diagram_paradigm')

        if (!paradigm) {
            testInfo.annotations.push({
                type: 'fixture-gap',
                description: 'No diagram_paradigm Market asset exists in this endpoint; set E2E_REQUIRE_MARKET_REFERENCE=1 to make this fail closed.',
            })
            expect(process.env.E2E_REQUIRE_MARKET_REFERENCE).not.toBe('1')
            await diagnostics.assertClean()
            return
        }

        expect(paradigm.actions, 'diagram_paradigm actions should come from backend contract').toEqual(
            expect.arrayContaining(['view', 'fork', 'borrow', 'reference']),
        )
        expect(paradigm.capabilities, 'diagram_paradigm capabilities should come from backend contract').toEqual(
            expect.arrayContaining(['versioned', 'referenceable', 'has_published_snapshot']),
        )

        await page.locator(
            `[data-testid="market-asset-card"][data-asset-kind="diagram_paradigm"][data-asset-id="${attr(paradigm!.id)}"]`,
        ).click()

        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        await expect(dialog.getByRole('button', { name: /复刻|Fork/i })).toBeVisible()
        await expect(dialog.getByRole('button', { name: /借用|Use|Borrow/i })).toBeVisible()

        diagnostics.expectNoMutatingApiRequests()
        await diagnostics.assertClean()
    })

    test('Studio shell 和 Space 深链可从真实项目文件打开', async ({ page }, testInfo) => {
        await installApiProxy(page)
        await login(page)

        const target = await findFirstProjectSpaceFile(page)
        const diagnostics = attachCommercialDiagnostics(page, testInfo)

        await page.goto(`/studio?space=${encodeURIComponent(target.project.id)}&path=${encodeURIComponent(target.file.path)}`)

        await expect(page.locator('[data-testid="studio-shell"]')).toBeVisible()
        await expect(page.locator('[data-testid="space-switcher"]')).toBeVisible()
        await expect(page.locator('[data-testid="studio-selected-path"]')).toHaveAttribute('data-selected-id', target.file.path, {
            timeout: 15_000,
        })
        await expect(page).toHaveURL(new RegExp(`/studio\\?space=${attr(target.project.id)}`))
        await diagnostics.assertClean()
    })

    test('legacy /workbench alias 永久落到 Studio', async ({ page }, testInfo) => {
        await installApiProxy(page)
        await login(page)
        const diagnostics = attachCommercialDiagnostics(page, testInfo)

        await page.goto('/workbench')

        await expect(page).toHaveURL(/\/studio(?:$|[?#])/)
        await expect(page.locator('[data-testid="studio-shell"]')).toBeVisible()
        await diagnostics.assertClean()
    })
})
