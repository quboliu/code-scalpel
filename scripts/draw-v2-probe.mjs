#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const url = baseUrl + '/draw'
const browserPort = 9231
const userDataDir = '/tmp/chrome-draw-probe'
fs.rmSync(userDataDir, { recursive: true, force: true })

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

const browser = spawn('/usr/bin/chromium', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--window-size=1440,900',
    `--remote-debugging-port=${browserPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] })

try {
    // wait debug
    const t0 = Date.now()
    while (Date.now() - t0 < 10000) {
        try { const r = await fetch(`http://127.0.0.1:${browserPort}/json/version`); if (r.ok) break } catch {}
        await sleep(150)
    }
    const targets = await (await fetch(`http://127.0.0.1:${browserPort}/json`)).json()
    const ws = (targets.find(t => t.type === 'page') || targets[0]).webSocketDebuggerUrl
    const sock = new WebSocket(ws)
    let nid = 0
    const pend = new Map()
    sock.onmessage = (e) => {
        const m = JSON.parse(e.data.toString())
        if (m.id && pend.get(m.id)) {
            const p = pend.get(m.id); pend.delete(m.id)
            m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result)
        }
    }
    await new Promise((r, e) => { sock.onopen = r; sock.onerror = e })
    const send = (method, params = {}) => new Promise((r, e) => { const id = ++nid; pend.set(id, { resolve: r, reject: e }); sock.send(JSON.stringify({ id, method, params })) })
    await send('Page.enable'); await send('Runtime.enable')

    await send('Page.navigate', { url })
    await sleep(8000)

    const summary = (await send('Runtime.evaluate', {
        expression: `(() => ({
            title: document.title,
            bodyLen: document.body.innerText.length,
            bodyHead: document.body.innerText.slice(0, 300),
            hasMonacoEditor: !!document.querySelector('.monaco-editor'),
            monacoCount: document.querySelectorAll('.monaco-editor').length,
            hasMonacoGlobal: typeof window.monaco !== 'undefined',
            buttons: [...document.querySelectorAll('button')].map(b => b.innerText).filter(Boolean).slice(0, 20),
            svgs: document.querySelectorAll('svg').length,
            canvases: document.querySelectorAll('canvas').length,
            errors: (() => {
                const errs = []
                // pick up react root error
                const errEl = document.querySelector('[data-nextjs-dialog-overlay]')
                if (errEl) errs.push(errEl.innerText.slice(0, 200))
                return errs
            })(),
        }))()`,
        returnByValue: true,
    })).result.value
    console.log(JSON.stringify(summary, null, 2))

    const ss = await send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync('/tmp/draw-probe.png', Buffer.from(ss.data, 'base64'))
    console.log('screenshot: /tmp/draw-probe.png')
} finally {
    browser.kill('SIGTERM')
}
