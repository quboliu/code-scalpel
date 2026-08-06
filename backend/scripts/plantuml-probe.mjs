#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const baseUrl = 'http://localhost:3210'
const port = 9235
const dir = '/tmp/chrome-plantuml-probe'
fs.rmSync(dir, { recursive: true, force: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const browser = spawn('/usr/bin/chromium', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--window-size=1440,900',
    `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] })

try {
    let t0 = Date.now()
    while (Date.now() - t0 < 10000) {
        try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) break } catch {}
        await sleep(150)
    }
    const tgts = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    const ws = (tgts.find(t => t.type === 'page') || tgts[0]).webSocketDebuggerUrl
    const sock = new WebSocket(ws)
    let nid = 0; const pend = new Map(); const logs = []
    sock.onmessage = e => {
        const m = JSON.parse(e.data.toString())
        if (m.id && pend.get(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return }
        if (m.method === 'Runtime.consoleAPICalled') logs.push({ level: m.params.type, text: (m.params.args||[]).map(a => a.value ?? a.description ?? '').join(' ') })
        if (m.method === 'Runtime.exceptionThrown') logs.push({ level: 'exception', text: m.params.exceptionDetails?.text + ' :: ' + (m.params.exceptionDetails?.exception?.description || '') })
        if (m.method === 'Network.responseReceived') {
            const u = m.params.response.url
            if (/draw\/render/.test(u)) logs.push({ level: 'net', text: `${m.params.response.status} ${u}` })
        }
    }
    await new Promise((r, e) => { sock.onopen = r; sock.onerror = e })
    const send = (method, params = {}) => new Promise((r, e) => { const id = ++nid; pend.set(id, {resolve:r,reject:e}); sock.send(JSON.stringify({id, method, params})) })
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')

    // login
    await send('Page.navigate', { url: `${baseUrl}/login` })
    await sleep(3500)
    await send('Runtime.evaluate', { expression: `(() => {
        const inputs = [...document.querySelectorAll('input')]
        for (const [el, val] of [[inputs.find(i => i.type === 'email'), 'admin@codescalpel.local'], [inputs.find(i => i.type === 'password'), 'Admin123456!']]) {
            const s = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
            s.call(el, val); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))
        }
        const btn = [...document.querySelectorAll('button')].find(b => /access dashboard|sign in|登录/i.test(b.innerText))
        if (btn.form) btn.form.requestSubmit(btn); else btn.click()
    })()`, returnByValue: true, awaitPromise: true })
    await sleep(3500)

    await send('Page.navigate', { url: `${baseUrl}/draw` })
    await sleep(5000)
    await send('Runtime.evaluate', { expression: `(() => {
        const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'PlantUML')
        if (b) b.click()
        return !!b
    })()`, returnByValue: true })
    console.log('clicked PlantUML, wait 15s...')
    await sleep(15000)

    const state = (await send('Runtime.evaluate', { expression: `(() => ({
        previewTextFirst200: (() => {
            const containers = [...document.querySelectorAll('div')].filter(d => /预览/.test(d.innerText) && d.childNodes.length < 20)
            return containers.map(c => c.innerText.slice(0, 200)).slice(0, 3)
        })(),
        allSvgs: [...document.querySelectorAll('svg')].map(s => ({size: s.outerHTML.length, dt: s.getAttribute('data-diagram-type'), cls: (s.getAttribute('class')||'').slice(0, 30)})).sort((a,b) => b.size - a.size).slice(0, 5),
        errorPre: [...document.querySelectorAll('pre')].map(p => p.innerText.slice(0, 200)).filter(t => /error|fail|err/i.test(t)),
        monacoVal: (window.monaco?.editor?.getEditors()?.[0]?.getValue() || '').slice(0, 200),
    }))()`, returnByValue: true })).result.value

    console.log('=== STATE ===')
    console.log(JSON.stringify(state, null, 2))
    console.log('=== LOGS (last 30) ===')
    for (const l of logs.slice(-30)) console.log(`[${l.level}] ${(l.text||'').slice(0, 250)}`)
} finally { browser.kill('SIGTERM') }
