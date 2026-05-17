#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const baseUrl = 'http://localhost:3210'
const browserPort = 9233
const userDataDir = '/tmp/chrome-d2-probe'
fs.rmSync(userDataDir, { recursive: true, force: true })

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
const browser = spawn('/usr/bin/chromium', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--window-size=1440,900',
    `--remote-debugging-port=${browserPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] })

try {
    const t0 = Date.now()
    while (Date.now() - t0 < 10000) {
        try { const r = await fetch(`http://127.0.0.1:${browserPort}/json/version`); if (r.ok) break } catch {}
        await sleep(150)
    }
    const targets = await (await fetch(`http://127.0.0.1:${browserPort}/json`)).json()
    const ws = (targets.find(t => t.type === 'page') || targets[0]).webSocketDebuggerUrl
    const sock = new WebSocket(ws)
    let nid = 0; const pend = new Map()
    const logs = []
    sock.onmessage = e => {
        const m = JSON.parse(e.data.toString())
        if (m.id && pend.get(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return }
        if (m.method === 'Runtime.consoleAPICalled') {
            const text = (m.params.args||[]).map(a => a.value ?? a.description ?? '').join(' ')
            logs.push({ level: m.params.type, text })
        }
        if (m.method === 'Runtime.exceptionThrown') logs.push({ level: 'exception', text: m.params.exceptionDetails?.text + ' :: ' + m.params.exceptionDetails?.exception?.description })
    }
    await new Promise((r, e) => { sock.onopen = r; sock.onerror = e })
    const send = (method, params = {}) => new Promise((r, e) => { const id = ++nid; pend.set(id, {resolve:r,reject:e}); sock.send(JSON.stringify({id, method, params})) })
    await send('Page.enable'); await send('Runtime.enable')
    await send('Log.enable').catch(() => {})

    // login
    await send('Page.navigate', { url: `${baseUrl}/login` })
    await sleep(3500)
    await send('Runtime.evaluate', { expression: `(() => {
        const inputs = [...document.querySelectorAll('input')]
        const eIn = inputs.find(i => i.type === 'email')
        const pIn = inputs.find(i => i.type === 'password')
        for (const [el, val] of [[eIn, 'admin@codescalpel.local'], [pIn, 'Admin123456!']]) {
            const s = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
            s.call(el, val); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))
        }
        const btn = [...document.querySelectorAll('button')].find(b => /access dashboard|sign in|登录/i.test(b.innerText))
        if (btn.form) btn.form.requestSubmit(btn); else btn.click()
    })()`, returnByValue: true, awaitPromise: true })
    await sleep(3500)

    // go /draw, click D2
    await send('Page.navigate', { url: `${baseUrl}/draw` })
    await sleep(5000)
    await send('Runtime.evaluate', { expression: `(() => {
        const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'D2')
        if (b) b.click()
        return !!b
    })()`, returnByValue: true })

    // Wait long for D2 WASM
    console.log('waiting 20s for D2 wasm...')
    await sleep(20000)

    // Probe: SVG count + preview area state
    const state = (await send('Runtime.evaluate', { expression: `(() => ({
        previewState: (() => {
            const p = [...document.querySelectorAll('div')].find(d => /预览/.test(d.innerText) && d.children.length < 20)
            return p ? { innerText: p.innerText.slice(0, 200), hasSvg: !!p.querySelector('svg'), svgSize: p.querySelector('svg')?.outerHTML?.length ?? 0 } : null
        })(),
        topPreview: (() => {
            const allSvgs = [...document.querySelectorAll('svg')].map(s => ({len: s.outerHTML.length, classList: s.className.baseVal || s.className, dataNames: s.getAttribute('data-name') || ''}))
            return allSvgs.sort((a,b) => b.len - a.len).slice(0, 5)
        })(),
        errorPre: (() => {
            const errs = [...document.querySelectorAll('pre')].map(e => e.innerText.slice(0, 200))
            return errs.filter(e => /error|err|fail|wasm/i.test(e))
        })(),
    }))()`, returnByValue: true })).result.value
    console.log('=== STATE ===')
    console.log(JSON.stringify(state, null, 2))

    console.log('\n=== CONSOLE LOGS ===')
    for (const l of logs.slice(-30)) {
        console.log(`[${l.level}] ${(l.text||'').slice(0, 250)}`)
    }
} finally {
    browser.kill('SIGTERM')
}
