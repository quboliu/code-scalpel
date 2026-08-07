/* Golden Path 回归钉子（task 202607110846）：全新账号走「注册 → 空态 → 新建
   codeset 弹窗 → 上传 ZIP → 自动分析 → 状态推进」。钉住的历史断点：
   ① 详情页无上传入口（前端上传链路整体缺失）；
   ② 详情端点 analysis_status 恒为 none（未聚合 job 元数据），分析完成后 UI 卡死在上传态。
   打真实栈（rust worker 对 mini-redis ~20s），不依赖 LLM。 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'

test.setTimeout(180_000)

let fixtureDir = ''
let sourceZip = ''

function crc32(input: Buffer): number {
    let crc = 0xffffffff
    for (const byte of input) {
        crc ^= byte
        for (let bit = 0; bit < 8; bit += 1) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
        }
    }
    return (crc ^ 0xffffffff) >>> 0
}

function createStoredZip(filename: string, content: string): Buffer {
    const name = Buffer.from(filename)
    const data = Buffer.from(content)
    const checksum = crc32(data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(name.length, 28)

    const centralOffset = local.length + name.length + data.length
    const centralSize = central.length + name.length
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(1, 8)
    end.writeUInt16LE(1, 10)
    end.writeUInt32LE(centralSize, 12)
    end.writeUInt32LE(centralOffset, 16)

    return Buffer.concat([local, name, data, central, name, end])
}

test.beforeAll(() => {
    fixtureDir = mkdtempSync(path.join(tmpdir(), 'code-scalpel-golden-path-'))
    sourceZip = path.join(fixtureDir, 'synthetic-rust-source.zip')
    writeFileSync(sourceZip, createStoredZip('src/lib.rs', 'pub fn add(a: i32, b: i32) -> i32 { a + b }\n'))
})

test.afterAll(() => {
    if (fixtureDir) rmSync(fixtureDir, { recursive: true, force: true })
})

test('新账号注册 → 建 codeset → 上传 ZIP → 分析完成解锁 Profile 入口', async ({ page }) => {
    const email = `st-gp-${Date.now()}@codescalpel.local`

    // 注册（自动登录跳 /codesets）
    await page.goto('/register')
    await page.locator('form input[placeholder="Username"]').fill('ST Golden Path')
    await page.locator('form input[type="email"]').fill(email)
    for (const pw of await page.locator('form input[type="password"]').all()) {
        await pw.fill('GoldenPath123!')
    }
    await page.locator('form button[type="submit"]').click()
    await expect(page).toHaveURL(/\/codesets/, { timeout: 20_000 })

    // 新建 codeset（弹窗）
    await page.getByTestId('new-codeset-button').click()
    const dialog = page.getByTestId('new-codeset-dialog')
    await expect(dialog).toBeVisible()
    await dialog.locator('input').first().fill(`st-gp-${Date.now()}`)
    await dialog.locator('select').selectOption('rust')
    await dialog.locator('button[type="submit"]').click()
    await expect(page).toHaveURL(/\/codesets\/[0-9a-f-]{36}/, { timeout: 20_000 })

    // 断点①钉子：上传引导卡必须存在
    const card = page.getByTestId('source-upload-card')
    await expect(card).toBeVisible()

    // 上传 ZIP → 自动触发分析 → 进度态
    await card.locator('input[type="file"]').setInputFiles(sourceZip)
    await expect(page.getByText(/Analyzing source code|正在分析源码/)).toBeVisible({ timeout: 30_000 })

    // 断点②钉子：analysis_status 必须推进（analyzed 后 UI 切出上传/进度态，Profile 入口解锁）
    await expect(page.getByText(/Generate Profile|生成 Profile/)).toBeVisible({ timeout: 120_000 })
    await expect(page.getByTestId('source-upload-card')).toHaveCount(0)
})
