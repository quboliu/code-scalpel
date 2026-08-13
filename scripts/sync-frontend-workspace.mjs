#!/usr/bin/env node

import { spawn } from 'node:child_process'
import { watch, writeFileSync } from 'node:fs'

const [mode, sourceRoot, workspaceRoot, readyFile] = process.argv.slice(2)

if (!['once', 'watch'].includes(mode) || !sourceRoot || !workspaceRoot || (mode === 'watch' && !readyFile)) {
    console.error('usage: sync-frontend-workspace.mjs <once|watch> <source-root> <workspace-root> [ready-file]')
    process.exit(2)
}

const rsyncArgs = [
    '-a',
    '--checksum',
    '--delete-delay',
    '--delete-excluded',
    '--safe-links',
    '--filter=protect /node_modules/***',
    '--filter=protect /.next/***',
    '--include=/.env.example',
    '--exclude=/.env',
    '--exclude=/.env.*',
    '--exclude=/node_modules',
    '--exclude=/.next',
    '--exclude=/coverage',
    '--exclude=/playwright-report',
    '--exclude=/test-results',
    '--exclude=/tsconfig.tsbuildinfo',
    `${sourceRoot}/`,
    `${workspaceRoot}/`,
]

let activeRsync = null
let rerunRequested = false
let syncPromise = null
let debounceTimer = null
let watcher = null
let stopping = false

function rsyncOnce() {
    return new Promise((resolve, reject) => {
        activeRsync = spawn('rsync', rsyncArgs, { stdio: 'inherit' })
        activeRsync.once('error', reject)
        activeRsync.once('exit', (code, signal) => {
            activeRsync = null
            if (code === 0) {
                resolve()
                return
            }
            reject(new Error(`rsync failed (${signal ? `signal ${signal}` : `exit ${code}`})`))
        })
    })
}

function syncWorkspace() {
    if (syncPromise) {
        rerunRequested = true
        return syncPromise
    }

    syncPromise = (async () => {
        do {
            rerunRequested = false
            await rsyncOnce()
        } while (rerunRequested && !stopping)
    })().finally(() => {
        syncPromise = null
    })
    return syncPromise
}

function fail(error) {
    stopping = true
    clearTimeout(debounceTimer)
    watcher?.close()
    console.error(`frontend workspace sync: ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
}

function scheduleSync() {
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
        syncWorkspace().catch(fail)
    }, 100)
}

function stop(signal) {
    if (stopping) return
    stopping = true
    clearTimeout(debounceTimer)
    watcher?.close()
    activeRsync?.kill('SIGTERM')
    process.exit(signal === 'SIGINT' ? 130 : 143)
}

process.on('SIGINT', () => stop('SIGINT'))
process.on('SIGTERM', () => stop('SIGTERM'))

try {
    if (mode === 'once') {
        await syncWorkspace()
    } else {
        watcher = watch(sourceRoot, { recursive: true }, scheduleSync)
        watcher.on('error', fail)
        await syncWorkspace()
        writeFileSync(readyFile, 'ready\n', { flag: 'wx' })
    }
} catch (error) {
    fail(error)
}
