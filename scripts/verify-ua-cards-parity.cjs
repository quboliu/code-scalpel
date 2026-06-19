#!/usr/bin/env node
/**
 * Cards UA parity live smoke.
 *
 * Uses a real browser and real endpoints. Secrets stay in environment
 * variables and are never printed.
 */

const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_BASE_URL = 'http://localhost:3000'
const DEFAULT_API_URL = 'http://localhost:8080/api/v1'
const DEFAULT_VIEWPORT = '1500x920'
const DEFAULT_TIMEOUT_MS = 12000
const SETTLE_MS = 900
const ONBOARDING_KEY = 'ua-cards-onboarding-dismissed'
const MOBILE_VIEWPORT_MAX_WIDTH = 767

const SELECTORS = {
    shell: tid('ua-cards-dashboard-shell'),
    main: tid('ua-cards-dashboard-main'),
    flowWrap: tid('ua-cards-flow-wrap'),
    viewSwitch: tid('graph-view-switch'),
    graphViewCards: tid('graph-view-cards'),
    graphViewMap: tid('graph-view-map'),
    modeStructural: tid('ua-cards-mode-structural'),
    modeDomain: tid('ua-cards-mode-domain'),
    modeKnowledge: tid('ua-cards-mode-knowledge'),
    sidebarInfo: tid('ua-cards-sidebar-tab-info'),
    sidebarFiles: tid('ua-cards-sidebar-tab-files'),
    filesPanel: tid('ua-cards-sidebar-files-panel'),
    fileSearchInput: tid('ua-cards-file-search-input'),
    fileSearchCount: tid('ua-cards-file-search-count'),
    fileSearchEmpty: tid('ua-cards-file-search-empty'),
    fileTree: tid('ua-cards-file-tree'),
    fileTreeFolder: tid('ua-cards-file-tree-folder'),
    fileTreeFile: tid('ua-cards-file-tree-file'),
    knowledgeCanvas: tid('cards-knowledge-canvas'),
    knowledgeNode: '[data-testid^="cards-knowledge-node-"]',
    knowledgeInfo: tid('ua-cards-knowledge-info-panel'),
    knowledgeRelations: tid('ua-cards-knowledge-relations'),
    knowledgeRelationsEmpty: tid('ua-cards-knowledge-relations-empty'),
    searchInput: tid('ua-cards-search-input'),
    helpOverlay: tid('ua-cards-help-overlay'),
    exportMenu: tid('ua-cards-export-menu'),
    pathFinderDialog: '[role="dialog"][aria-labelledby="ua-cards-path-title"]',
    personaLearn: tid('ua-cards-persona-learn'),
    learnPanel: tid('ua-cards-learn-panel'),
    learnStart: tid('ua-cards-learn-start'),
    learnActiveStep: tid('ua-cards-learn-active-step'),
    learnEmpty: tid('ua-cards-learn-empty'),
    filterButton: tid('ua-cards-filter-button'),
    filterPanel: tid('ua-cards-filter-panel'),
    mobileMain: tid('ua-cards-mobile-main'),
    mobileBottomNav: tid('ua-cards-mobile-bottom-nav'),
    mobileMenu: tid('ua-cards-mobile-menu'),
    mobileSearch: tid('ua-cards-mobile-search'),
    mobileDrawer: tid('ua-cards-mobile-drawer'),
    mobileControls: tid('ua-cards-mobile-controls'),
    mobileTabGraph: tid('ua-cards-mobile-tab-graph'),
    mobileTabInfo: tid('ua-cards-mobile-tab-info'),
    mobileTabFiles: tid('ua-cards-mobile-tab-files'),
    mobilePaneGraph: tid('ua-cards-mobile-pane-graph'),
    mobilePaneInfo: tid('ua-cards-mobile-pane-info'),
    mobilePaneFiles: tid('ua-cards-mobile-pane-files'),
    mobileModeKnowledge: tid('ua-cards-mobile-mode-knowledge'),
    mobilePathButton: tid('ua-cards-mobile-path-button'),
}

function tid(value) {
    return `[data-testid="${value}"]`
}

function usage() {
    return `Cards UA parity live smoke

Usage:
  CS_BASE_URL=http://localhost:3000 \\
  CS_API_URL=http://localhost:8080/api/v1 \\
  CS_EMAIL=<email> CS_PASSWORD=<password> \\
  CS_CODESET_ID=<codeset-id> \\
  node scripts/verify-ua-cards-parity.cjs

Environment:
  CS_BASE_URL       Frontend base URL. Default: ${DEFAULT_BASE_URL}
  CS_API_URL        API base URL. Default: ${DEFAULT_API_URL}
  CS_EMAIL          Login email when CS_TOKEN is not provided.
  CS_PASSWORD       Login password when CS_TOKEN is not provided.
  CS_TOKEN          Existing JWT. Optional, preferred for local shells.
  CS_CODESET_ID     Target codeset/project id. Optional; script tries /projects when omitted.
  CS_CHROMIUM       Chromium executable. Default: /usr/bin/chromium
  CS_VIEWPORT       Browser viewport, e.g. 1500x920. Default: ${DEFAULT_VIEWPORT}
                    Width <= ${MOBILE_VIEWPORT_MAX_WIDTH} runs the mobile Cards profile.
  CS_HEADFUL        Set to 1 to run non-headless.

Options:
  --help            Show this message without loading Puppeteer.
  --dry-run         Print sanitized config and dependency hints without network/browser work.

The script prints a JSON summary. It exits non-zero on failed checks or console errors.`
}

function parseArgs(argv) {
    return {
        help: argv.includes('--help') || argv.includes('-h'),
        dryRun: argv.includes('--dry-run'),
    }
}

function configFromEnv() {
    const baseUrl = normalizeBaseUrl(process.env.CS_BASE_URL || DEFAULT_BASE_URL)
    const apiUrl = normalizeBaseUrl(process.env.CS_API_URL || DEFAULT_API_URL)
    return {
        baseUrl,
        apiUrl,
        email: process.env.CS_EMAIL || '',
        password: process.env.CS_PASSWORD || '',
        token: process.env.CS_TOKEN || '',
        codesetId: process.env.CS_CODESET_ID || '',
        chromium: process.env.CS_CHROMIUM || '/usr/bin/chromium',
        viewport: parseViewport(process.env.CS_VIEWPORT || DEFAULT_VIEWPORT),
        headless: process.env.CS_HEADFUL ? false : 'new',
    }
}

function normalizeBaseUrl(value) {
    return String(value).replace(/\/+$/, '')
}

function parseViewport(value) {
    const match = /^(\d+)x(\d+)$/i.exec(value)
    if (!match) return { width: 1500, height: 920, raw: DEFAULT_VIEWPORT }
    return {
        width: Number.parseInt(match[1], 10),
        height: Number.parseInt(match[2], 10),
        raw: value,
    }
}

function sanitizedConfig(config) {
    return {
        baseUrl: config.baseUrl,
        apiUrl: config.apiUrl,
        hasEmail: Boolean(config.email),
        hasPassword: Boolean(config.password),
        hasToken: Boolean(config.token),
        codesetId: config.codesetId || null,
        chromium: config.chromium,
        viewport: config.viewport.raw,
        headless: config.headless !== false,
    }
}

function loadPuppeteer() {
    const candidates = [
        'puppeteer-core',
        path.resolve(__dirname, 'node_modules/puppeteer-core'),
        path.resolve(__dirname, 'node_modules/puppeteer'),
        path.resolve(__dirname, '../web/app/node_modules/puppeteer-core'),
        path.resolve(__dirname, '../web/app/node_modules/puppeteer'),
    ]
    const failures = []
    for (const candidate of candidates) {
        try {
            return require(candidate)
        } catch (error) {
            failures.push(`${candidate}: ${error.code || error.message}`)
        }
    }
    const err = new Error(
        'Cannot load Puppeteer. Install web app dependencies or scripts dependencies before live smoke.',
    )
    err.details = failures
    throw err
}

function puppeteerDependencyHints() {
    return [
        path.resolve(__dirname, 'node_modules/puppeteer-core'),
        path.resolve(__dirname, 'node_modules/puppeteer'),
        path.resolve(__dirname, '../web/app/node_modules/puppeteer-core'),
        path.resolve(__dirname, '../web/app/node_modules/puppeteer'),
    ].map((candidate) => ({ path: candidate, exists: fs.existsSync(candidate) }))
}

function redact(value, config) {
    let text = String(value ?? '')
    const secrets = [config.token, config.password].filter((item) => item && item.length >= 4)
    for (const secret of secrets) {
        text = text.split(secret).join('[REDACTED]')
    }
    text = text.replace(/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer [REDACTED]')
    text = text.replace(/"password"\s*:\s*"[^"]*"/gi, '"password":"[REDACTED]"')
    text = text.replace(/"token"\s*:\s*"[^"]*"/gi, '"token":"[REDACTED]"')
    return text
}

function printJson(value) {
    process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

async function main() {
    const args = parseArgs(process.argv.slice(2))
    if (args.help) {
        process.stdout.write(`${usage()}\n`)
        return
    }

    const config = configFromEnv()
    if (args.dryRun) {
        const hasCredentials = Boolean(config.token || (config.email && config.password))
        printJson({
            ok: true,
            mode: 'dry-run',
            config: sanitizedConfig(config),
            checks: [
                {
                    name: 'credentials',
                    ok: true,
                    detail: hasCredentials ? 'provided for live run' : 'not provided; required for live run',
                },
                { name: 'codeset', ok: Boolean(config.codesetId), detail: config.codesetId ? 'provided' : 'will discover via API' },
            ],
            dependencyHints: puppeteerDependencyHints(),
        })
        return
    }

    const summary = await runLiveSmoke(config)
    printJson(summary)
    if (!summary.ok) process.exitCode = 1
}

async function runLiveSmoke(config) {
    const startedAt = new Date()
    const checks = []
    const consoleErrors = []
    let browser
    let page
    let route = null
    let codesetId = config.codesetId
    const profile = isMobileViewport(config.viewport) ? 'mobile' : 'desktop'

    const runCheck = async (name, fn) => {
        const start = Date.now()
        try {
            const detail = await fn()
            checks.push({ name, ok: true, durationMs: Date.now() - start, ...(detail ? { detail } : {}) })
            return detail
        } catch (error) {
            checks.push({
                name,
                ok: false,
                durationMs: Date.now() - start,
                error: redact(error.message || error, config),
            })
            return null
        }
    }

    try {
        let token = null
        await runCheck('auth token available', async () => {
            token = await getAuthToken(config)
            return { source: config.token ? 'CS_TOKEN' : 'login', present: Boolean(token) }
        })
        if (!token) throw new Error('auth token unavailable')
        process.env.CS_TOKEN = token

        if (!codesetId) {
            const discovered = await runCheck('discover codeset', () => discoverCodesetId(config, token))
            if (!discovered?.codesetId) throw new Error('codeset discovery failed')
            codesetId = discovered.codesetId
        }

        route = `/codesets/${encodeURIComponent(codesetId)}/graph?view=cards`
        const puppeteer = loadPuppeteer()
        browser = await puppeteer.launch({
            executablePath: config.chromium,
            headless: config.headless,
            args: ['--no-sandbox', '--disable-dev-shm-usage'],
            defaultViewport: { width: config.viewport.width, height: config.viewport.height },
        })
        page = await browser.newPage()
        page.on('console', (message) => {
            if (message.type() === 'error') consoleErrors.push(redact(message.text(), config))
        })
        page.on('pageerror', (error) => {
            consoleErrors.push(redact(`pageerror: ${error.message}`, config))
        })

        await runCheck('seed browser auth', () => seedBrowserAuth(page, config, token))
        await runCheck('load cards route', () => loadCardsRoute(page, config, route))
        if (profile === 'mobile') {
            await runCheck('mobile shell and canvas appear', () => checkMobileShell(page))
            await runCheck('mobile tabs and search operate', () => checkMobileTabsAndSearch(page))
            await runCheck('mobile drawer tools operate', () => checkMobileDrawerTools(page))
            await runCheck('mobile knowledge mode selects node', () => checkMobileKnowledgeMode(page))
        } else {
            await runCheck('cards canvas appears', () => checkCardsCanvas(page))
            await runCheck('view switch and mode buttons exist', () => checkModeButtons(page))
            await runCheck('keyboard shortcuts operate panels', () => checkKeyboardShortcuts(page))
            await runCheck('files tab opens and searches', () => checkFilesTab(page))
            await runCheck('knowledge mode selects node and shows panel', () => checkKnowledgeMode(page))
            await runCheck('learn tab starts tour', () => checkLearnTour(page))
            await runCheck('filter panel is not clipped right', () => checkFilterPanel(page))
        }
        await runCheck('console errors', () => {
            if (consoleErrors.length > 0) throw new Error(`${consoleErrors.length} console/page errors captured`)
            return { count: 0 }
        })
    } catch (error) {
        checks.push({
            name: 'fatal',
            ok: false,
            durationMs: 0,
            error: redact(error.message || error, config),
        })
    } finally {
        if (browser) await browser.close()
    }

    const failures = checks.filter((check) => !check.ok)
    return {
        ok: failures.length === 0,
        startedAt: startedAt.toISOString(),
        durationMs: Date.now() - startedAt.getTime(),
        target: {
            baseUrl: config.baseUrl,
            apiUrl: config.apiUrl,
            route,
            codesetId: codesetId || null,
            viewport: config.viewport.raw,
            profile,
        },
        checks,
        consoleErrors: {
            count: consoleErrors.length,
            sample: consoleErrors.slice(0, 8),
        },
        failures: failures.map((check) => ({ name: check.name, error: check.error || null })),
    }
}

function isMobileViewport(viewport) {
    return viewport.width <= MOBILE_VIEWPORT_MAX_WIDTH
}

async function getAuthToken(config) {
    if (config.token) return config.token
    if (!config.email || !config.password) {
        throw new Error('Missing credentials: provide CS_TOKEN, or CS_EMAIL + CS_PASSWORD.')
    }
    const payload = await fetchJson(config, `${config.apiUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: config.email, password: config.password }),
        auth: false,
    })
    const token = payload.token || payload.data?.token
    if (!token) throw new Error('Login succeeded but response did not include token.')
    return token
}

async function discoverCodesetId(config, token) {
    const payload = await fetchJson(config, `${config.apiUrl}/projects?page_size=20&include_public=true`, {
        headers: { Authorization: `Bearer ${token}` },
    })
    const projects = Array.isArray(payload.projects) ? payload.projects : []
    const project = projects.find((item) => item && item.id)
    if (!project) {
        throw new Error('No codeset found from /projects. Set CS_CODESET_ID explicitly.')
    }
    return {
        codesetId: project.id,
        projectName: project.name || null,
        total: payload.total ?? projects.length,
    }
}

async function fetchJson(config, url, options = {}) {
    const response = await fetch(url, options)
    const text = await response.text()
    let payload = {}
    if (text) {
        try {
            payload = JSON.parse(text)
        } catch {
            throw new Error(`HTTP ${response.status} returned non-JSON from ${url}: ${redact(text.slice(0, 240), config)}`)
        }
    }
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${url}: ${redact(JSON.stringify(payload).slice(0, 300), config)}`)
    }
    return payload
}

async function seedBrowserAuth(page, config, token) {
    await page.goto(`${config.baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: DEFAULT_TIMEOUT_MS })
    await page.evaluate(
        ({ tokenValue, onboardingKey }) => {
            localStorage.setItem('token', tokenValue)
            localStorage.setItem('auth-storage', JSON.stringify({ state: { token: tokenValue, isAuthenticated: true }, version: 0 }))
            localStorage.setItem(onboardingKey, '1')
        },
        { tokenValue: token, onboardingKey: ONBOARDING_KEY },
    )
    return { localStorageKeys: ['token', 'auth-storage', ONBOARDING_KEY] }
}

async function loadCardsRoute(page, config, route) {
    await page.goto(`${config.baseUrl}${route}`, { waitUntil: 'networkidle2', timeout: 45000 })
    await sleep(SETTLE_MS)
    await waitFor(page, SELECTORS.shell, 'Cards dashboard shell')
    await dismissOnboardingIfPresent(page)
    const title = await page.title()
    const url = page.url()
    if (!url.includes('/graph')) throw new Error(`Unexpected route after navigation: ${url}`)
    return { title, url: stripOrigin(url, config.baseUrl) }
}

async function checkCardsCanvas(page) {
    await waitFor(page, SELECTORS.main, 'Cards dashboard main')
    await waitFor(page, SELECTORS.flowWrap, 'Cards flow canvas')
    const rect = await measure(page, SELECTORS.flowWrap)
    if (!rect || rect.w < 300 || rect.h < 260) {
        throw new Error(`Cards canvas has invalid geometry: ${JSON.stringify(rect)}`)
    }
    return rect
}

async function checkModeButtons(page) {
    const selectors = [
        SELECTORS.viewSwitch,
        SELECTORS.graphViewCards,
        SELECTORS.graphViewMap,
        SELECTORS.modeStructural,
        SELECTORS.modeDomain,
        SELECTORS.modeKnowledge,
    ]
    const missing = []
    for (const selector of selectors) {
        if (!(await exists(page, selector))) missing.push(selector)
    }
    if (missing.length > 0) throw new Error(`Missing controls: ${missing.join(', ')}`)
    const cardsPressed = await page.$eval(SELECTORS.graphViewCards, (el) => el.getAttribute('aria-pressed'))
    return { controls: selectors.length, cardsPressed }
}

async function checkKeyboardShortcuts(page) {
    await pressShortcut(page, '/')
    await waitFor(page, SELECTORS.searchInput, 'Search input')
    const searchFocused = await page.$eval(SELECTORS.searchInput, (el) => document.activeElement === el)
    if (!searchFocused) throw new Error('Search input did not receive focus after / shortcut.')
    await page.keyboard.press('Escape')
    await blurActiveElement(page)
    await sleep(150)

    await pressShortcut(page, '?')
    await waitFor(page, SELECTORS.helpOverlay, 'Help overlay')
    await pressShortcut(page, '?')
    await waitUntilGone(page, SELECTORS.helpOverlay, 'Help overlay')

    await pressShortcut(page, 'f')
    await waitFor(page, SELECTORS.filterPanel, 'Filter panel from keyboard')
    await page.keyboard.press('Escape')
    await waitUntilGone(page, SELECTORS.filterPanel, 'Filter panel')

    await pressShortcut(page, 'e')
    await waitFor(page, SELECTORS.exportMenu, 'Export menu from keyboard')
    await page.keyboard.press('Escape')
    await waitUntilGone(page, SELECTORS.exportMenu, 'Export menu')

    await pressShortcut(page, 'p')
    await waitFor(page, SELECTORS.pathFinderDialog, 'Path finder dialog from keyboard')
    await page.keyboard.press('Escape')
    await waitUntilGone(page, SELECTORS.pathFinderDialog, 'Path finder dialog')

    return {
        searchFocused,
        checked: ['search', 'help-toggle', 'filter', 'export', 'pathfinder'],
    }
}

async function checkMobileShell(page) {
    await waitFor(page, SELECTORS.mobileMain, 'Mobile main')
    await waitFor(page, SELECTORS.mobileBottomNav, 'Mobile bottom navigation')
    await waitFor(page, SELECTORS.mobilePaneGraph, 'Mobile graph pane')
    await waitFor(page, SELECTORS.flowWrap, 'Mobile Cards flow canvas')
    const main = await measure(page, SELECTORS.mobileMain)
    const nav = await measure(page, SELECTORS.mobileBottomNav)
    const canvas = await measure(page, SELECTORS.flowWrap)
    if (!main || main.w < 300 || main.h < 360) {
        throw new Error(`Mobile main has invalid geometry: ${JSON.stringify(main)}`)
    }
    if (!nav || nav.w < 300 || nav.h < 44) {
        throw new Error(`Mobile bottom nav has invalid geometry: ${JSON.stringify(nav)}`)
    }
    if (!canvas || canvas.w < 300 || canvas.h < 300) {
        throw new Error(`Mobile canvas has invalid geometry: ${JSON.stringify(canvas)}`)
    }
    return { main, nav, canvas }
}

async function checkMobileTabsAndSearch(page) {
    await click(page, SELECTORS.mobileSearch, 'Mobile search button')
    await waitFor(page, SELECTORS.searchInput, 'Mobile search input')
    await clearAndType(page, SELECTORS.searchInput, 'go')
    await sleep(250)
    const searchValue = await page.$eval(SELECTORS.searchInput, (el) => el.value)
    if (searchValue !== 'go') throw new Error(`Mobile search did not accept input, got ${JSON.stringify(searchValue)}`)
    await blurActiveElement(page)

    await click(page, SELECTORS.mobileTabFiles, 'Mobile files tab')
    await waitFor(page, SELECTORS.mobilePaneFiles, 'Mobile files pane')
    await waitFor(page, SELECTORS.filesPanel, 'Mobile files panel')
    const files = await measure(page, SELECTORS.filesPanel)
    if (!files || files.w < 260 || files.h < 220) {
        throw new Error(`Mobile files panel has invalid geometry: ${JSON.stringify(files)}`)
    }

    await click(page, SELECTORS.mobileTabInfo, 'Mobile info tab')
    await waitFor(page, SELECTORS.mobilePaneInfo, 'Mobile info pane')
    const info = await measure(page, SELECTORS.mobilePaneInfo)
    if (!info || info.w < 260 || info.h < 220) {
        throw new Error(`Mobile info pane has invalid geometry: ${JSON.stringify(info)}`)
    }

    await click(page, SELECTORS.mobileTabGraph, 'Mobile graph tab')
    await waitFor(page, SELECTORS.mobilePaneGraph, 'Mobile graph pane')
    return { searchValue, files, info }
}

async function checkMobileDrawerTools(page) {
    await openMobileDrawer(page)
    await waitFor(page, SELECTORS.mobileControls, 'Mobile controls')
    await waitFor(page, SELECTORS.mobileModeKnowledge, 'Mobile knowledge mode button')
    await waitFor(page, SELECTORS.mobilePathButton, 'Mobile path finder button')
    const drawer = await measure(page, SELECTORS.mobileDrawer)
    const controls = await measure(page, SELECTORS.mobileControls)
    if (!drawer || drawer.w < 300 || drawer.h < 500) {
        throw new Error(`Mobile drawer has invalid geometry: ${JSON.stringify(drawer)}`)
    }
    if (!controls || controls.w < 260 || controls.h < 300) {
        throw new Error(`Mobile controls have invalid geometry: ${JSON.stringify(controls)}`)
    }

    await click(page, SELECTORS.mobilePathButton, 'Mobile path finder button')
    await waitForMobileDrawerState(page, false)
    await waitFor(page, SELECTORS.pathFinderDialog, 'Mobile path finder dialog')
    await page.keyboard.press('Escape')
    await waitUntilGone(page, SELECTORS.pathFinderDialog, 'Mobile path finder dialog')
    return { drawer, controls }
}

async function checkMobileKnowledgeMode(page) {
    await click(page, SELECTORS.mobileTabGraph, 'Mobile graph tab')
    await openMobileDrawer(page)
    await click(page, SELECTORS.mobileModeKnowledge, 'Mobile knowledge mode button')
    await page.keyboard.press('Escape')
    await waitForMobileDrawerState(page, false)
    await waitFor(page, SELECTORS.knowledgeCanvas, 'Mobile knowledge canvas')
    await sleep(SETTLE_MS)
    const canvas = await measure(page, SELECTORS.knowledgeCanvas)
    if (!canvas || canvas.w < 300 || canvas.h < 300) {
        throw new Error(`Mobile knowledge canvas has invalid geometry: ${JSON.stringify(canvas)}`)
    }
    const nodeCount = await count(page, SELECTORS.knowledgeNode)
    if (nodeCount < 1) throw new Error('Mobile knowledge mode rendered no selectable knowledge nodes.')
    await page.click(SELECTORS.knowledgeNode)
    await waitFor(page, SELECTORS.mobilePaneInfo, 'Mobile info pane after knowledge node select')
    await waitFor(page, SELECTORS.knowledgeInfo, 'Mobile knowledge info panel')
    const selected = await count(page, `${SELECTORS.knowledgeNode}[data-selected="true"]`)
    return { canvas, nodeCount, selected }
}

async function checkFilesTab(page) {
    await click(page, SELECTORS.sidebarFiles, 'Files tab')
    await waitFor(page, SELECTORS.filesPanel, 'Files panel')
    const folderCount = await count(page, SELECTORS.fileTreeFolder)
    const initialFileCount = await ensureVisibleFileRows(page)
    if (initialFileCount < 1) {
        throw new Error(`Files panel opened but no files are reachable. folders=${folderCount}`)
    }
    const query = await page.$eval(SELECTORS.fileTreeFile, (el) => {
        const text = (el.textContent || '').trim()
        return text.split(/[\/\s.]+/).find((part) => part.length >= 2)?.slice(0, 12) || text.slice(0, 12) || 'go'
    })
    await clearAndType(page, SELECTORS.fileSearchInput, query)
    await sleep(350)
    const value = await page.$eval(SELECTORS.fileSearchInput, (el) => el.value)
    const hasCount = await exists(page, SELECTORS.fileSearchCount)
    const hasEmpty = await exists(page, SELECTORS.fileSearchEmpty)
    const hasTree = await exists(page, SELECTORS.fileTree)
    if (value !== query) throw new Error('Files search input did not retain typed query.')
    if (!hasCount && !hasEmpty && !hasTree) throw new Error('Files search produced no visible result state.')
    await click(page, SELECTORS.sidebarInfo, 'Info tab')
    return { initialFileCount, folderCount, query, hasCount, hasEmpty, hasTree }
}

async function checkKnowledgeMode(page) {
    await click(page, SELECTORS.modeKnowledge, 'Knowledge mode')
    await waitFor(page, SELECTORS.knowledgeCanvas, 'Knowledge canvas')
    await sleep(SETTLE_MS)
    const canvas = await measure(page, SELECTORS.knowledgeCanvas)
    if (!canvas || canvas.w < 300 || canvas.h < 260) {
        throw new Error(`Knowledge canvas has invalid geometry: ${JSON.stringify(canvas)}`)
    }
    const nodeCount = await count(page, SELECTORS.knowledgeNode)
    if (nodeCount < 1) throw new Error('Knowledge mode rendered no selectable knowledge nodes.')
    await page.click(SELECTORS.knowledgeNode)
    await waitFor(page, SELECTORS.knowledgeInfo, 'Knowledge info panel')
    const hasRelations = await exists(page, SELECTORS.knowledgeRelations)
    const hasEmptyRelations = await exists(page, SELECTORS.knowledgeRelationsEmpty)
    if (!hasRelations && !hasEmptyRelations) {
        throw new Error('Knowledge node selected but relation panel state did not appear.')
    }
    const selected = await count(page, `${SELECTORS.knowledgeNode}[data-selected="true"]`)
    return { canvas, nodeCount, selected, hasRelations, hasEmptyRelations }
}

async function ensureVisibleFileRows(page) {
    let fileCount = await count(page, SELECTORS.fileTreeFile)
    for (let attempt = 0; attempt < 12 && fileCount < 1; attempt += 1) {
        const expanded = await page.evaluate((folderSelector) => {
            const folders = Array.from(document.querySelectorAll(folderSelector))
            const target = folders.find((folder) => folder.getAttribute('aria-expanded') !== 'true')
                || folders[0]
            if (!target) return false
            target.click()
            return true
        }, SELECTORS.fileTreeFolder)
        if (!expanded) break
        await sleep(180)
        fileCount = await count(page, SELECTORS.fileTreeFile)
    }
    return fileCount
}

async function checkLearnTour(page) {
    await click(page, SELECTORS.sidebarInfo, 'Info tab')
    await click(page, SELECTORS.personaLearn, 'Learn tab')
    await waitFor(page, `${SELECTORS.learnPanel}, ${SELECTORS.learnEmpty}`, 'Learn panel')
    if (await exists(page, SELECTORS.learnEmpty)) {
        throw new Error('Learn tab opened but this codeset has no tour.')
    }
    if (await exists(page, SELECTORS.learnStart)) {
        await click(page, SELECTORS.learnStart, 'Start tour')
    }
    await waitFor(page, SELECTORS.learnActiveStep, 'Learn active tour step')
    const activeText = await page.$eval(SELECTORS.learnActiveStep, (el) => (el.textContent || '').trim().slice(0, 120))
    return { activeTextLength: activeText.length }
}

async function checkFilterPanel(page) {
    await click(page, SELECTORS.filterButton, 'Filter button')
    await waitFor(page, SELECTORS.filterPanel, 'Filter panel')
    const rect = await measure(page, SELECTORS.filterPanel)
    const viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
    if (!rect || rect.w < 160 || rect.h < 120) {
        throw new Error(`Filter panel has invalid geometry: ${JSON.stringify(rect)}`)
    }
    if (rect.x < -1 || rect.right > viewport.width + 1) {
        throw new Error(`Filter panel is clipped horizontally: rect=${JSON.stringify(rect)} viewport=${JSON.stringify(viewport)}`)
    }
    return { rect, viewport }
}

async function waitFor(page, selector, label, timeout = DEFAULT_TIMEOUT_MS) {
    try {
        await page.waitForSelector(selector, { visible: true, timeout })
    } catch {
        throw new Error(`Timed out waiting for ${label}: ${selector}`)
    }
}

async function waitUntilGone(page, selector, label, timeout = DEFAULT_TIMEOUT_MS) {
    try {
        await page.waitForFunction(
            (targetSelector) => !document.querySelector(targetSelector),
            { timeout },
            selector,
        )
    } catch {
        throw new Error(`Timed out waiting for ${label} to close: ${selector}`)
    }
}

async function openMobileDrawer(page) {
    await click(page, SELECTORS.mobileMenu, 'Mobile menu button')
    await waitForMobileDrawerState(page, true)
}

async function waitForMobileDrawerState(page, open, timeout = DEFAULT_TIMEOUT_MS) {
    try {
        await page.waitForFunction(
            (selector, expected) => {
                const el = document.querySelector(selector)
                return Boolean(el) && el.getAttribute('aria-hidden') === (expected ? 'false' : 'true')
            },
            { timeout },
            SELECTORS.mobileDrawer,
            open,
        )
    } catch {
        throw new Error(`Timed out waiting for mobile drawer open=${open}`)
    }
}

async function exists(page, selector) {
    return Boolean(await page.$(selector))
}

async function count(page, selector) {
    return page.$$eval(selector, (items) => items.length)
}

async function click(page, selector, label) {
    await waitFor(page, selector, label)
    await page.click(selector)
    await sleep(250)
}

async function pressShortcut(page, key) {
    if (key === '?') {
        await page.keyboard.down('Shift')
        await page.keyboard.press('/')
        await page.keyboard.up('Shift')
        await sleep(250)
        return
    }
    await page.keyboard.press(key)
    await sleep(250)
}

async function blurActiveElement(page) {
    await page.evaluate(() => {
        const active = document.activeElement
        if (active instanceof HTMLElement) active.blur()
    })
}

async function clearAndType(page, selector, text) {
    await waitFor(page, selector, selector)
    await page.click(selector, { clickCount: 3 })
    await page.keyboard.press('Backspace')
    await page.type(selector, text)
}

async function measure(page, selector) {
    return page.$eval(selector, (el) => {
        const r = el.getBoundingClientRect()
        return {
            x: Math.round(r.x),
            y: Math.round(r.y),
            w: Math.round(r.width),
            h: Math.round(r.height),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
        }
    })
}

async function dismissOnboardingIfPresent(page) {
    const dismissed = await page.evaluate((selector) => {
        const overlay = document.querySelector(selector)
        if (!overlay) return false
        const buttons = [...overlay.querySelectorAll('button')]
        const target = buttons.find((button) => /skip|close|finish|跳过|关闭|完成/i.test(button.textContent || button.getAttribute('aria-label') || ''))
            || buttons[0]
        if (!target) return false
        target.click()
        return true
    }, tid('ua-cards-onboarding-overlay'))
    if (dismissed) await sleep(350)
}

function stripOrigin(url, baseUrl) {
    return url.startsWith(baseUrl) ? url.slice(baseUrl.length) || '/' : url
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
    const config = configFromEnv()
    printJson({
        ok: false,
        checks: [{ name: 'fatal', ok: false, error: redact(error.message || error, config) }],
        failures: [{ name: 'fatal', error: redact(error.message || error, config) }],
    })
    process.exit(1)
})
