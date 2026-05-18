'use client'

import { openDB, type IDBPDatabase } from 'idb'
import type { EngineId } from './engines/types'

/**
 * IndexedDB 持久化层 —— 项目 + 历史 + 自动保存。
 *
 * Schema:
 *   db: 'draw-v2'
 *   stores:
 *     projects (keyPath 'id'):  { id, name, engine, source, createdAt, updatedAt }
 *     history  (keyPath 'id', index 'byProject' on 'projectId'):
 *                                { id, projectId, at, source, author }
 *
 * 项目模型有意识只存最新 source（不是 elements/canvasData）—— 因为 source 就是真相。
 */

export interface DrawProject {
    id: string
    name: string
    engine: EngineId
    source: string
    createdAt: number
    updatedAt: number
}

export interface HistoryEntry {
    id: string
    projectId: string
    at: number
    source: string
    author: 'user' | 'ai'
}

const DB_NAME = 'draw-v2'
const DB_VERSION = 1
const STORE_PROJECTS = 'projects'
const STORE_HISTORY = 'history'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
    if (!dbPromise) {
        dbPromise = openDB(DB_NAME, DB_VERSION, {
            upgrade(db) {
                if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
                    db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' })
                }
                if (!db.objectStoreNames.contains(STORE_HISTORY)) {
                    const store = db.createObjectStore(STORE_HISTORY, { keyPath: 'id' })
                    store.createIndex('byProject', 'projectId')
                }
            },
        })
    }
    return dbPromise
}

function uid(): string {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

// ── Projects ──────────────────────────────────────────────────────────

export async function listProjects(): Promise<DrawProject[]> {
    const db = await getDb()
    const all = (await db.getAll(STORE_PROJECTS)) as DrawProject[]
    return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getProject(id: string): Promise<DrawProject | undefined> {
    const db = await getDb()
    return (await db.get(STORE_PROJECTS, id)) as DrawProject | undefined
}

export async function createProject(input: { name: string; engine: EngineId; source: string }): Promise<DrawProject> {
    const now = Date.now()
    const project: DrawProject = {
        id: uid(),
        name: input.name,
        engine: input.engine,
        source: input.source,
        createdAt: now,
        updatedAt: now,
    }
    const db = await getDb()
    await db.put(STORE_PROJECTS, project)
    return project
}

export async function updateProject(id: string, patch: Partial<Omit<DrawProject, 'id' | 'createdAt'>>): Promise<DrawProject | undefined> {
    const db = await getDb()
    const existing = (await db.get(STORE_PROJECTS, id)) as DrawProject | undefined
    if (!existing) return undefined
    const updated: DrawProject = { ...existing, ...patch, updatedAt: Date.now() }
    await db.put(STORE_PROJECTS, updated)
    return updated
}

export async function deleteProject(id: string): Promise<void> {
    const db = await getDb()
    await db.delete(STORE_PROJECTS, id)
    // 顺手删除该项目的历史
    const tx = db.transaction(STORE_HISTORY, 'readwrite')
    const idx = tx.store.index('byProject')
    for await (const cursor of idx.iterate(id)) {
        await cursor.delete()
    }
    await tx.done
}

// ── History ───────────────────────────────────────────────────────────

export async function pushHistory(projectId: string, source: string, author: 'user' | 'ai'): Promise<void> {
    const entry: HistoryEntry = { id: uid(), projectId, at: Date.now(), source, author }
    const db = await getDb()
    await db.put(STORE_HISTORY, entry)
}

export async function listHistory(projectId: string, limit = 50): Promise<HistoryEntry[]> {
    const db = await getDb()
    const tx = db.transaction(STORE_HISTORY, 'readonly')
    const idx = tx.store.index('byProject')
    const all: HistoryEntry[] = []
    for await (const cursor of idx.iterate(projectId)) {
        all.push(cursor.value as HistoryEntry)
    }
    return all.sort((a, b) => b.at - a.at).slice(0, limit)
}
