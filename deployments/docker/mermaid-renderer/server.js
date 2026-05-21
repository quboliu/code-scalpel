'use strict'
/*
 * mermaid-renderer HTTP 包装服务（task 202605210841）
 *
 * 零第三方依赖（仅用 Node 核心模块）。把命令行的 mermaid-cli (mmdc) 包装成
 * 一个 HTTP 接口，供 server 的 ThumbnailRunner 预渲染 diagram-set 缩略图：
 *
 *   POST /render   body = mermaid 源码(text)        -> 200 image/svg+xml
 *   GET  /health                                    -> 200 ok
 *
 * 每次请求写一个临时 .mmd 文件、调用 mmdc 渲染为 .svg、回读后清理临时目录。
 */

const http = require('http')
const { execFile } = require('child_process')
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = require('fs')
const { tmpdir } = require('os')
const { join } = require('path')

const PORT = parseInt(process.env.PORT || '3000', 10)
const MMDC_BIN = process.env.MMDC_BIN || '/home/mermaidcli/node_modules/.bin/mmdc'
const PUPPETEER_CONFIG = process.env.PUPPETEER_CONFIG || '/srv/puppeteer-config.json'
// 渲染单图超时；略短于调用方 server 端 20s 的 context 超时。
const RENDER_TIMEOUT_MS = 18000
// 源码大小上限，防止畸形/恶意输入。
const MAX_SOURCE_BYTES = 256 * 1024

/** 渲染一段 mermaid 源码为 SVG Buffer。 */
function render(source, cb) {
    let dir
    try {
        dir = mkdtempSync(join(tmpdir(), 'mmd-'))
    } catch (e) {
        return cb(e)
    }
    const inPath = join(dir, 'in.mmd')
    const outPath = join(dir, 'out.svg')
    const cleanup = () => {
        try { rmSync(dir, { recursive: true, force: true }) } catch (_) { /* ignore */ }
    }
    try {
        writeFileSync(inPath, source, 'utf8')
    } catch (e) {
        cleanup()
        return cb(e)
    }
    execFile(
        MMDC_BIN,
        ['-i', inPath, '-o', outPath, '-p', PUPPETEER_CONFIG, '-b', 'transparent'],
        { timeout: RENDER_TIMEOUT_MS },
        (err) => {
            if (err) {
                cleanup()
                return cb(err)
            }
            let svg
            try {
                svg = readFileSync(outPath)
            } catch (e) {
                cleanup()
                return cb(e)
            }
            cleanup()
            cb(null, svg)
        },
    )
}

const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'text/plain' })
        return res.end('ok')
    }
    if (req.method !== 'POST' || req.url !== '/render') {
        res.writeHead(404, { 'Content-Type': 'text/plain' })
        return res.end('not found')
    }

    const chunks = []
    let size = 0
    let aborted = false
    req.on('data', (c) => {
        size += c.length
        if (size > MAX_SOURCE_BYTES) {
            aborted = true
            res.writeHead(413, { 'Content-Type': 'text/plain' })
            res.end('source too large')
            req.destroy()
            return
        }
        chunks.push(c)
    })
    req.on('end', () => {
        if (aborted) return
        const source = Buffer.concat(chunks).toString('utf8').trim()
        if (!source) {
            res.writeHead(400, { 'Content-Type': 'text/plain' })
            return res.end('empty source')
        }
        render(source, (err, svg) => {
            if (err) {
                res.writeHead(400, { 'Content-Type': 'text/plain' })
                return res.end('render failed: ' + (err && err.message ? err.message : String(err)))
            }
            res.writeHead(200, { 'Content-Type': 'image/svg+xml' })
            res.end(svg)
        })
    })
    req.on('error', () => {
        if (aborted) return
        try {
            res.writeHead(400, { 'Content-Type': 'text/plain' })
            res.end('bad request')
        } catch (_) { /* response already started */ }
    })
})

server.listen(PORT, () => {
    console.log('mermaid-renderer listening on :' + PORT)
})
