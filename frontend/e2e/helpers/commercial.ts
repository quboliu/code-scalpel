import { expect, type Page, type TestInfo } from '@playwright/test'

type JsonResult<T> = {
    ok: boolean
    status: number
    url: string
    body: T
}

type DiagnosticSnapshot = {
    consoleErrors: string[]
    pageErrors: string[]
    apiFailures: string[]
    mutatingApiRequests: string[]
}

function isApiUrl(url: string) {
    return url.includes('/api/v1/') || url.includes('/api/cs/')
}

export function attachCommercialDiagnostics(page: Page, testInfo: TestInfo) {
    const consoleErrors: string[] = []
    const pageErrors: string[] = []
    const apiFailures: string[] = []
    const mutatingApiRequests: string[] = []

    // Playwright 的快速 goto 会打断导航 Link 的 RSC prefetch，Next 打一条
    // console error 后自行回退浏览器导航（用户无感的内部弹性机制）。
    // 门禁只拦产品错误，豁免这类带 fallback 的预取噪音。
    const isPrefetchFallbackNoise = (text: string) =>
        text.startsWith('Failed to fetch RSC payload') && text.includes('Falling back to browser navigation')

    page.on('console', (message) => {
        if (message.type() === 'error' && !isPrefetchFallbackNoise(message.text())) {
            consoleErrors.push(message.text())
        }
    })

    page.on('pageerror', (error) => {
        pageErrors.push(error.stack || error.message)
    })

    page.on('request', (request) => {
        if (!isApiUrl(request.url())) return
        if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return
        mutatingApiRequests.push(`${request.method()} ${request.url()}`)
    })

    page.on('response', (response) => {
        if (!isApiUrl(response.url())) return
        if (response.status() < 400) return
        apiFailures.push(`${response.status()} ${response.request().method()} ${response.url()}`)
    })

    async function attach(name: string, value: unknown) {
        await testInfo.attach(name, {
            body: JSON.stringify(value, null, 2),
            contentType: 'application/json',
        })
    }

    return {
        snapshot(): DiagnosticSnapshot {
            return {
                consoleErrors: [...consoleErrors],
                pageErrors: [...pageErrors],
                apiFailures: [...apiFailures],
                mutatingApiRequests: [...mutatingApiRequests],
            }
        },
        async assertClean() {
            const snapshot = this.snapshot()
            if (
                snapshot.consoleErrors.length ||
                snapshot.pageErrors.length ||
                snapshot.apiFailures.length
            ) {
                await attach('commercial-diagnostics.json', snapshot)
            }

            expect(snapshot.consoleErrors, 'browser console errors').toEqual([])
            expect(snapshot.pageErrors, 'browser page errors').toEqual([])
            expect(snapshot.apiFailures, 'API responses with status >= 400').toEqual([])
        },
        expectNoMutatingApiRequests() {
            expect(mutatingApiRequests, 'unexpected non-GET API requests').toEqual([])
        },
    }
}

function normalizeApiBase(input: string) {
    const trimmed = input.replace(/\/+$/, '')
    return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`
}

export async function installApiProxy(page: Page) {
    const rawApiBase = process.env.E2E_API_BASE_URL
    if (!rawApiBase) return

    const apiBase = normalizeApiBase(rawApiBase)

    await page.route('**/api/v1/**', async (route) => {
        const requestUrl = new URL(route.request().url())
        const endpoint = requestUrl.pathname.replace(/^\/api\/v1/, '')
        const upstreamUrl = `${apiBase}${endpoint}${requestUrl.search}`
        const response = await route.fetch({ url: upstreamUrl })
        await route.fulfill({ response })
    })
}

export async function fetchJsonThroughPage<T>(page: Page, path: string): Promise<JsonResult<T>> {
    return page.evaluate(async (endpoint) => {
        const normalizedEndpoint = endpoint.startsWith('/api/v1/')
            ? `/api/cs${endpoint.slice('/api/v1'.length)}`
            : endpoint
        const headers: Record<string, string> = {
            Accept: 'application/json',
        }

        const response = await fetch(normalizedEndpoint, { headers, credentials: 'same-origin' })
        const text = await response.text()
        let body: unknown = null
        if (text) {
            try {
                body = JSON.parse(text)
            } catch {
                body = text
            }
        }

        return {
            ok: response.ok,
            status: response.status,
            url: response.url,
            body,
        }
    }, path) as Promise<JsonResult<T>>
}
