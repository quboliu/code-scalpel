import type { KGNode } from './types'

/** 文件树节点（与原型 Understand-Anything FileExplorer 数据形态一致）*/
export interface FileEntry {
    name: string
    path: string
    type: 'folder' | 'file'
    children: FileEntry[]
    /** 关联回图节点的 id，便于"点击文件 → 在画布上聚焦"*/
    nodeId?: string
}

/** 从 KGNode.raw 提取文件路径——后端在不同处用了不同字段名，做容错。*/
export function getNodeFilePath(node: KGNode): string | null {
    const raw = node.raw as
        | { file_path?: unknown; filePath?: unknown; FilePath?: unknown; path?: unknown }
        | undefined
    const candidate = raw?.file_path ?? raw?.filePath ?? raw?.FilePath ?? raw?.path
    return typeof candidate === 'string' && candidate.length > 0 ? candidate : null
}

/**
 * 当后端 graph endpoint 不返回 file_path（当前 codescalpel 主仓的情况）时，
 * 用 qualified_name 派生一个"包路径树"作为 fallback：
 *   - "go.etcd.io/etcd/server/v3/storage.Store.Get" → "go.etcd.io/etcd/server/v3/storage/Store/Get"
 *   - "main.runServer" → "main/runServer"
 *
 * 既保留语义层级（用户能按包浏览），又能直接通过 nodeId 联动画布。
 * file_path 一旦可用，该 fallback 自动让位。
 */
function deriveSyntheticPath(node: KGNode): string | null {
    const raw = node.raw as { qualified_name?: unknown } | undefined
    const q = typeof raw?.qualified_name === 'string' ? raw.qualified_name : null
    const base = q || node.label || node.displayLabel || node.id
    if (!base) return null
    // 把 . 拆成层级，斜杠保留；防止以 / 开头
    return base.replace(/\./g, '/').replace(/\/+/g, '/').replace(/^\/+/, '')
}

/** 标准化文件路径：去 windows 反斜杠、去重复斜杠、丢弃 ../ 等危险段。*/
export function normalizeFilePath(filePath: string): string | null {
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '').trim()
    if (!normalized || normalized === '.' || normalized.includes('\0')) return null
    if (normalized.split('/').some((part) => part === '..')) return null
    return normalized
}

/** 当多节点指向同一路径时，优先保留 type='file' 的节点引用。*/
function pickBetterNode(existing: KGNode | undefined, candidate: KGNode): KGNode {
    if (!existing) return candidate
    const lower = (s: string | undefined) => (s || '').toLowerCase()
    if (lower(existing.type) !== 'file' && lower(candidate.type) === 'file') return candidate
    return existing
}

/** 由节点列表派生文件树。文件夹按字母升序，每层文件夹优先于文件。
 *
 * 优先级：node.raw.file_path（真实文件路径）> node.raw.qualified_name 派生（包路径 fallback）。
 * 两条路径同时启用：file_path 的节点走真路径树，无 file_path 的节点走 qualified_name 派生路径——
 * 在同一棵树里浏览。
 */
export function buildFileTree(nodes: KGNode[]): FileEntry[] {
    const filesMap = new Map<string, KGNode>()
    for (const node of nodes) {
        const rawPath = getNodeFilePath(node) ?? deriveSyntheticPath(node)
        if (!rawPath) continue
        const normalized = normalizeFilePath(rawPath)
        if (!normalized) continue
        filesMap.set(normalized, pickBetterNode(filesMap.get(normalized), node))
    }

    const root: FileEntry = { name: '', path: '', type: 'folder', children: [] }
    const folderIndex = new Map<string, FileEntry>([['', root]])

    filesMap.forEach((node, filePath) => {
        const parts = filePath.split('/')
        let parent = root
        let currentPath = ''

        for (let i = 0; i < parts.length; i += 1) {
            const name = parts[i]
            currentPath = currentPath ? `${currentPath}/${name}` : name
            const isFile = i === parts.length - 1

            if (isFile) {
                parent.children.push({
                    name,
                    path: currentPath,
                    type: 'file',
                    children: [],
                    nodeId: node.id,
                })
                continue
            }

            let folder = folderIndex.get(currentPath)
            if (!folder) {
                folder = { name, path: currentPath, type: 'folder', children: [] }
                folderIndex.set(currentPath, folder)
                parent.children.push(folder)
            }
            parent = folder
        }
    })

    // 排序：每个 children 数组，文件夹在前、文件在后，同类按字母升序
    const sortChildren = (entry: FileEntry) => {
        entry.children.sort((a, b) => {
            if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
            return a.name.localeCompare(b.name)
        })
        for (const child of entry.children) {
            if (child.type === 'folder') sortChildren(child)
        }
    }
    sortChildren(root)

    return root.children
}
