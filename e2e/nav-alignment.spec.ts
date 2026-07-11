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
