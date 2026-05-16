// 按 Go 原生包结构派生顶层分组。
//
// 数据现实：后端 graph endpoint 经常不返 file_path（codescalpel 当前情形），
// 而 KGNode.package 字段可能被截断或不一致。
// qualified_name (qname) 才是最权威的完整 Go import path，形如：
//   - "go.etcd.io/etcd/server/v3/etcdserver/api/v3rpc.NewClusterServer"
//   - "go.etcd.io/etcd/client/v3"
//   - "encoding/json"  (stdlib)
//   - "(raftNode).Run" (receiver-only，无 import path)
//
// 算法：
//   1. 拿每个节点的 qname；qname 为空 → ungrouped
//   2. qname 第一段 (按 '/' 切) 投票 → 主域 (mainFirstSeg)，如 "go.etcd.io"
//   3. 主域内节点的 qname 算 LCP → 项目根 (root)，如 "go.etcd.io/etcd/"
//   4. 主域内节点：剥 root + 跳 Go 版本段 (v3 / v3.5) + 取第一段为顶层 tab
//   5. 主域外节点（stdlib / 三方 / receiver-only）合并为 "External"
//   6. 节点数 < MIN_NODES_PER_TOP_PKG 的小包合并为 "Other"
import type { KGNode } from './types'
import type { GraphGroup, GroupDerivation } from './graphGroup'

const VERSION_SEG_RE = /^v\d+(\.\d+)*$/
const MIN_NODES_PER_TOP_PKG = 5

const COLOR_PALETTE = [
    'var(--color-node-endpoint)',
    'var(--color-node-table)',
    'var(--color-node-service)',
    'var(--color-node-resource)',
    'var(--color-node-module)',
    'var(--color-node-pipeline)',
    'var(--color-node-document)',
    'var(--color-node-concept)',
    'var(--color-node-process)',
    'var(--color-node-system)',
]

/** 拿到节点的完整 import path（qualified_name），trim 后返回。空则 null。*/
function getQname(node: KGNode): string | null {
    const raw = node.raw as { qualified_name?: unknown } | undefined
    const q = typeof raw?.qualified_name === 'string' ? raw.qualified_name : null
    const trimmed = q ? q.trim() : ''
    return trimmed || null
}

function longestCommonPrefix(strings: string[]): string {
    if (strings.length === 0) return ''
    let prefix = strings[0]
    for (const s of strings) {
        while (!s.startsWith(prefix)) {
            prefix = prefix.slice(0, -1)
            if (!prefix) return ''
        }
    }
    return prefix
}

/** 项目根 LCP：对主域内所有 qname 取 LCP，trim 到最后一个 '/'。
 *  防御：剥完后所有 remainder 的非版本段都为空 → 回退一段。*/
export function deriveProjectRoot(mainQnames: string[]): string {
    if (mainQnames.length === 0) return ''
    const lcp = longestCommonPrefix(mainQnames)
    const lastSlash = lcp.lastIndexOf('/')
    let prefix = lastSlash >= 0 ? lcp.slice(0, lastSlash + 1) : ''
    const allEmpty = mainQnames.every(q => {
        const rest = q.slice(prefix.length)
        const segs = rest.split('/').filter(s => s && !VERSION_SEG_RE.test(s))
        return segs.length === 0
    })
    if (allEmpty && prefix) {
        const trimmed = prefix.slice(0, -1)
        const second = trimmed.lastIndexOf('/')
        prefix = second >= 0 ? trimmed.slice(0, second + 1) : ''
    }
    return prefix
}

export function groupByPackage(nodes: KGNode[]): GroupDerivation {
    const ungrouped: string[] = []
    const qnameByNode = new Map<string, string>()

    for (const n of nodes) {
        const q = getQname(n)
        if (!q) { ungrouped.push(n.id); continue }
        qnameByNode.set(n.id, q)
    }
    const allQnames = Array.from(qnameByNode.values())

    if (allQnames.length === 0) {
        return { groups: [], ungrouped }
    }

    // First-segment 投票 → 主域
    const firstSegCount = new Map<string, number>()
    for (const q of allQnames) {
        const first = q.split('/')[0]
        firstSegCount.set(first, (firstSegCount.get(first) ?? 0) + 1)
    }
    const sorted = Array.from(firstSegCount.entries()).sort((a, b) => b[1] - a[1])
    const mainFirstSeg = sorted[0]?.[0] ?? ''

    // 主域 LCP
    const mainQnames = allQnames.filter(q => q === mainFirstSeg || q.startsWith(mainFirstSeg + '/'))
    let root = deriveProjectRoot(mainQnames)

    // 把 mainFirstSeg 之外的节点先归到 external
    // （下面再做"单 bucket 占比 > 70% → 自动下钻 root"的自适应）
    const external: string[] = []
    const mainNodes: Array<{ id: string; q: string }> = []
    qnameByNode.forEach((q, nodeId) => {
        const inMain = q === mainFirstSeg || q.startsWith(mainFirstSeg + '/')
        if (!inMain) external.push(nodeId)
        else mainNodes.push({ id: nodeId, q })
    })

    // 在给定 root 下分桶；返回 buckets
    const splitAtRoot = (currentRoot: string): Map<string, string[]> => {
        const out = new Map<string, string[]>()
        for (const { id, q } of mainNodes) {
            const rest = q.startsWith(currentRoot) ? q.slice(currentRoot.length) : q
            const segs = rest.split('/').filter(s => s && !VERSION_SEG_RE.test(s))
            const top = segs[0] || '(root)'
            const arr = out.get(top) ?? []
            arr.push(id)
            out.set(top, arr)
        }
        return out
    }

    // 自动下钻：如果某个 bucket 持有 > 70% 的 main 节点，说明 LCP 被少数 outlier 拉低，
    // 应该把它当作 root 的一部分再切一层。最多下钻 3 次防止死循环。
    let buckets = splitAtRoot(root)
    for (let i = 0; i < 3; i++) {
        const totalMain = mainNodes.length
        const sorted = Array.from(buckets.entries()).sort((a, b) => b[1].length - a[1].length)
        const dominant = sorted[0]
        if (!dominant || dominant[1].length / totalMain <= 0.7) break
        if (dominant[0] === '(root)') break  // 已经无法再下钻
        // 下钻
        root = root + dominant[0] + '/'
        buckets = splitAtRoot(root)
    }

    const sortedBuckets = Array.from(buckets.entries()).sort((a, b) => b[1].length - a[1].length)
    const big = sortedBuckets.filter(([, ids]) => ids.length >= MIN_NODES_PER_TOP_PKG)
    const small = sortedBuckets.filter(([, ids]) => ids.length < MIN_NODES_PER_TOP_PKG)

    const groups: GraphGroup[] = big.map(([name, ids], i) => ({
        id: `pkg:${name}`,
        name,
        accent: COLOR_PALETTE[i % COLOR_PALETTE.length],
        nodeIds: ids,
    }))
    if (small.length > 0) {
        groups.push({
            id: 'pkg:__other__',
            name: 'Other',
            description: `${small.length} small packages merged`,
            accent: COLOR_PALETTE[big.length % COLOR_PALETTE.length],
            nodeIds: small.flatMap(([, ids]) => ids),
        })
    }
    if (external.length > 0) {
        groups.push({
            id: 'pkg:__external__',
            name: 'External',
            description: 'Third-party / stdlib dependencies',
            accent: 'var(--color-text-muted, #6b5f53)',
            nodeIds: external,
        })
    }

    return { groups, ungrouped }
}
