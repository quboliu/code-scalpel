/* 全站导航对齐回归钉子：导航内容盒必须与页面主体盒左右对齐（|Δ| ≤ 8px）。
   全出血应用页（studio / codesets 详情家族）导航全宽；内容页导航居中
   container 与主体天然对齐。清单登记处：top-navbar.tsx FULL_BLEED_ROUTES。
   运行：E2E_BASE_URL=<edge> npx playwright test e2e/nav-alignment.spec.ts */

import { test, expect, type Page } from '@playwright/test'
import { login } from './helpers/auth'

const ROUTES = [
  '/codesets',
  '/studio',
  '/doc-collections',
  '/diagram-sets',
  '/market',
  '/tack',
  '/tasks',
  '/account',
]

test.setTimeout(180_000)

async function measure(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector('header') || document.querySelector('nav')
    if (!header) return null
    const inner = header.querySelector(':scope > div') || header
    const nb = inner.getBoundingClientRect()
    let mainEl = header.nextElementSibling
    while (mainEl && mainEl.getBoundingClientRect().height < 50) mainEl = mainEl.nextElementSibling
    if (!mainEl) return null
    const mb = mainEl.getBoundingClientRect()
    let left = mb.left
    let right = mb.right
    for (const c of mainEl.children) {
      const r = c.getBoundingClientRect()
      if (r.width < 40 || r.height < 40) continue
      left = Math.min(left, r.left)
      right = Math.max(right, r.right)
    }
    return { navL: nb.left, navR: nb.right, mainL: left, mainR: right }
  })
}

for (const width of [1280, 1500, 2200]) {
  test(`导航与主体左右对齐 @ ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await login(page)
    // codesets 详情家族取一个真实 codeset（列表首个）
    const detail = await page
      .locator('a[href^="/codesets/"]:not([href="/codesets"]):not([href^="/codesets/new"])')
      .first()
      .getAttribute('href')
      .catch(() => null)
    // /codesets/new 已改为 redirect 到列表页弹窗，不再是独立页面，无需单独量。
    const routes = detail ? [...ROUTES, detail, `${detail}/files`] : [...ROUTES]

    const misaligned: string[] = []
    for (const route of routes) {
      await page.goto(route)
      await page.waitForTimeout(2000)
      const m = await measure(page)
      if (!m) {
        misaligned.push(`${route}: 无法测量`)
        continue
      }
      const dL = Math.abs(m.navL - m.mainL)
      const dR = Math.abs(m.mainR - m.navR)
      if (dL > 8 || dR > 8) misaligned.push(`${route}: ΔL=${Math.round(dL)} ΔR=${Math.round(dR)}`)
    }
    expect(misaligned, `导航与主体错位的路由:\n${misaligned.join('\n')}`).toHaveLength(0)
  })
}

/* ──────────────────────────────────────────────────────────────────────────
   导航兼容契约（F-GLOBAL-1 T2-A）：旧路由重定向语义钉子。
   与上方像素对齐测试互不干扰：独立 describe、独立用例、无共享状态。
   HTTP 层用 page.request + maxRedirects:0 钉状态码与 Location；
   浏览器层钉最终落地 URL。E9/E10（/draw 上游健康）不在此伪造，见实施报告。
   ────────────────────────────────────────────────────────────────────────── */

const CONTRACT_BASE = 'http://contract.local'

async function expectRedirect(
  page: Page,
  from: string,
  expected: { status: number; pathname: string; search?: Record<string, string> },
) {
  const res = await page.request.get(from, { maxRedirects: 0 })
  expect(res.status(), `${from} 应返回 ${expected.status}`).toBe(expected.status)
  const location = res.headers()['location']
  expect(location, `${from} 应带 Location 头`).toBeTruthy()
  const target = new URL(location, CONTRACT_BASE)
  expect(target.pathname, `${from} → Location 路径`).toBe(expected.pathname)
  for (const [key, value] of Object.entries(expected.search ?? {})) {
    expect(target.searchParams.get(key), `${from} → Location 应保留 query ${key}`).toBe(value)
  }
}

test.describe('导航兼容契约 E1–E8 / P26 / P35', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('E1 /codesets/ 直接服务（不重定向、不去尾斜杠）', async ({ page }) => {
    const res = await page.request.get('/codesets/', { maxRedirects: 0 })
    expect(res.status(), '/codesets/ 应直接 200，不应 3xx').toBe(200)
    await page.goto('/codesets/')
    expect(new URL(page.url()).pathname).toBe('/codesets/')
  })

  test('E2/E3 /workbench* → /studio (308)', async ({ page }) => {
    await expectRedirect(page, '/workbench', { status: 308, pathname: '/studio' })
    await expectRedirect(page, '/workbench/legacy/deep', { status: 308, pathname: '/studio' })
    await page.goto('/workbench')
    expect(new URL(page.url()).pathname).toBe('/studio')
    await page.goto('/workbench/legacy/deep')
    expect(new URL(page.url()).pathname).toBe('/studio')
  })

  test('E4/E5 /projects* → /codesets* 保留深链与 query (308)', async ({ page }) => {
    await expectRedirect(page, '/projects', { status: 308, pathname: '/codesets' })
    await expectRedirect(page, '/projects/legacy-id/files?tab=tree', {
      status: 308,
      pathname: '/codesets/legacy-id/files',
      search: { tab: 'tree' },
    })
    await page.goto('/projects/legacy-id/files?tab=tree')
    const landed = new URL(page.url())
    expect(landed.pathname).toBe('/codesets/legacy-id/files')
    expect(landed.searchParams.get('tab')).toBe('tree')
  })

  test('E6 /templates → /diagram-sets (308)', async ({ page }) => {
    await expectRedirect(page, '/templates', { status: 308, pathname: '/diagram-sets' })
    await page.goto('/templates')
    expect(new URL(page.url()).pathname).toBe('/diagram-sets')
  })

  test('E7 /templates/:id → /diagram-sets/:id 真实深链 (308)', async ({ page }) => {
    // 真实深链：必须先在已登录浏览器的 /diagram-sets 实际 DOM 里找到现存 id，
    // 不得用任意 id + EmptyState 冒充语义保留。
    await page.goto('/diagram-sets')
    await page.waitForTimeout(2000)
    const detailLink = page.locator('a[href^="/diagram-sets/"]:not([href="/diagram-sets"])')
    let href = await detailLink.first().getAttribute('href').catch(() => null)
    if (!href) {
      // 列表卡片是 onClick 开详情抽屉，「打开完整编辑器」链接在抽屉内。
      const firstCard = page.locator('main [class*="cursor-pointer"]').first()
      if (await firstCard.isVisible().catch(() => false)) {
        await firstCard.click()
        await page.waitForTimeout(1000)
        href = await detailLink.first().getAttribute('href').catch(() => null)
      }
    }
    if (!href) {
      throw new Error(
        'E7 深链契约：/diagram-sets 实际 DOM（含详情抽屉）中未找到任何现存 diagram-set id；' +
          '环境无可用 id，按 packet 要求清晰停止，不用任意 id + EmptyState 冒充语义保留。',
      )
    }
    const id = href.split('?')[0].split('/')[2]
    expect(id, `从 DOM 取得的深链 id（${href}）应非空`).toBeTruthy()

    await expectRedirect(page, `/templates/${id}?probe=e7`, {
      status: 308,
      pathname: `/diagram-sets/${id}`,
      search: { probe: 'e7' },
    })
    await page.goto(`/templates/${id}?probe=e7`)
    const landed = new URL(page.url())
    // 详情 URL 必须与从真实 DOM 取到的现存 id 一致（深链段不丢、不改写）。
    expect(landed.pathname, 'E7 落地 URL 必须与 DOM 取到的现存 id 一致').toBe(`/diagram-sets/${id}`)
    expect(landed.searchParams.get('probe')).toBe('e7')
    // fail-closed 正向证明：先等详情页专属编辑区标识（Source，列表页/骨架/空态都没有）
    // 真实渲染；id 无效时只会停在加载骨架或空态，此处将超时失败而非冒充通过。
    await expect(page.getByText(/^Source$/).first()).toBeVisible({ timeout: 15_000 })
    // 明确排除「未找到」空态与列表空态，杜绝任意 id + EmptyState 冒充语义保留。
    await expect(page.getByText(/Diagram set not found|未找到该图集/)).toHaveCount(0)
    await expect(page.getByText(/may have been deleted|已被删除/)).toHaveCount(0)
    await expect(page.locator('h1').first()).toBeVisible()
  })

  test('E8 /observability → /tasks (308)', async ({ page }) => {
    await expectRedirect(page, '/observability', { status: 308, pathname: '/tasks' })
    await page.goto('/observability')
    expect(new URL(page.url()).pathname).toBe('/tasks')
  })

  test('P26 /skills → /tack/skills (307 服务端临时 redirect)', async ({ page }) => {
    await expectRedirect(page, '/skills', { status: 307, pathname: '/tack/skills' })
    await page.goto('/skills')
    expect(new URL(page.url()).pathname).toBe('/tack/skills')
  })

  test('P35 /tack/workflows → /tack/skills?mode=strategy 且 strategy 模式可见（当前为客户端 redirect）', async ({
    page,
  }) => {
    // 本 packet 只钉行为契约；客户端 → 服务端 307 的转换留给后续 Ops lane，
    // 届时本用例应原样继续通过。
    await page.goto('/tack/workflows')
    await page.waitForURL(/\/tack\/skills\?mode=strategy/, { timeout: 15_000 })
    expect(new URL(page.url()).searchParams.get('mode')).toBe('strategy')
    await expect(page.getByText(/^(Strategy|策略工作流)$/).first()).toBeVisible({ timeout: 15_000 })
  })
})
