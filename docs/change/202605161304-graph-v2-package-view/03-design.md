# 03 方案设计 —— V2 加 Package 视图

## 文档信息

- Task ID: 202605161304-graph-v2-package-view
- 日期: 2026-05-16

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A. 抽出 GraphGroup 抽象 + packageDetector + LayerTabs 内 mode toggle（**采纳**） | 用统一 GraphGroup 类型解耦 LayerTabs，新增 packageDetector，URL `?view=` 控制 | 干净的二选一架构，layer 完整保留，URL 可分享 | 改动面较大（5 文件） |
| B. 直接在 layerDetector 里加 "package mode" 函数 | 不抽抽象，layerDetector 多导出几个函数 | 改动小 | 概念污染，layerDetector 字面上不该管 package |
| C. 服务端派生 | 让后端给一个 `/projects/:id/graph/package-groups` 返回包结构 | 数据更权威 | 增加后端，不符合"完全前端派生"的非目标 |

## 选 A 的理由

- A 是 V2 范式（独立类型 + 独立 lib + URL state）的标准做法，与 B1–B6 风格一致
- 隔离启发式与原生包逻辑，未来想加第三种视图（如 "By file"）也容易扩
- 完全不动 layerDetector，符合"启发式保留作为可选"的硬约束

## 最终方案

### 类型抽象：`_v2/lib/graphGroup.ts`（新增）

```ts
export type GraphViewMode = 'package' | 'layer'

export interface GraphGroup {
    /** namespace 化的 id，如 'layer:api' / 'pkg:etcdserver' */
    id: string
    /** tab 上显示的名字 */
    name: string
    /** hover 提示 */
    description?: string
    /** tab 上的色条 / dot */
    accent: string
    /** 属于该组的节点 id 列表 */
    nodeIds: string[]
}

export interface GroupDerivation {
    groups: GraphGroup[]
    ungrouped: string[]
}

export function deriveGroups(
    nodes: KGNode[],
    mode: GraphViewMode,
): GroupDerivation {
    if (mode === 'layer') {
        const lg = groupByLayer(nodes)
        return {
            groups: lg.layers.map(({ layer, nodeIds }) => ({
                id: layer.id, name: layer.name,
                description: layer.description, accent: layer.accent,
                nodeIds,
            })),
            ungrouped: lg.ungrouped,
        }
    }
    return groupByPackage(nodes) // 见下
}
```

### 包派生：`_v2/lib/packageDetector.ts`（新增）

#### 核心逻辑

```ts
const VERSION_SEG_RE = /^v\d+(\.\d+)*$/   // v3, v3.5, v3.5.16
const MIN_NODES_PER_TOP_PKG = 5            // 小于此数的小包合并为 Other
const COLOR_PALETTE = [/* 10 个色 token */]

function getNodePackagePath(node: KGNode): string | null {
    // 复用 containers.getNodePathLike 的派生（file_path 优先，再 qname `.`→`/`）
    const path = getNodePathLike(node)
    if (!path) return null
    // 取 dirname（去掉文件名/函数名最后一段）
    const i = path.lastIndexOf('/')
    return i >= 0 ? path.slice(0, i) : path
}

export function deriveModulePrefix(nodes: KGNode[]): string {
    const paths = nodes.map(getNodePackagePath).filter(Boolean) as string[]
    if (paths.length === 0) return ''
    // 最长公共前缀，再 trim 到最后一段 `/`
    const lcp = longestCommonPrefix(paths)
    const lastSlash = lcp.lastIndexOf('/')
    let prefix = lastSlash >= 0 ? lcp.slice(0, lastSlash + 1) : ''
    // 防御：如果剥完后某节点剩余段数 < 2，回滚一段防止"剥光"
    // 即顶层 tab 必须至少能切出"包名"+"子包"两段，否则就放弃 LCP
    if (paths.some(p => p.slice(prefix.length).split('/').filter(s => s && !VERSION_SEG_RE.test(s)).length < 1)) {
        // 退一段
        const second = prefix.slice(0, -1).lastIndexOf('/')
        prefix = second >= 0 ? prefix.slice(0, second + 1) : ''
    }
    return prefix
}

export function groupByPackage(nodes: KGNode[]): GroupDerivation {
    const prefix = deriveModulePrefix(nodes)
    // 按"剥掉 prefix + 跳过 version 段后第一段非空段"分桶
    const buckets = new Map<string, string[]>()
    const ungrouped: string[] = []
    for (const n of nodes) {
        const path = getNodePackagePath(n)
        if (!path) { ungrouped.push(n.id); continue }
        const remainder = path.slice(prefix.length)
        const segs = remainder.split('/').filter(s => s && !VERSION_SEG_RE.test(s))
        if (segs.length === 0) { ungrouped.push(n.id); continue }
        const top = segs[0]
        const arr = buckets.get(top) ?? []
        arr.push(n.id)
        buckets.set(top, arr)
    }
    // 小包合并到 'Other'
    const sorted = [...buckets.entries()].sort((a, b) => b[1].length - a[1].length)
    const big = sorted.filter(([, ids]) => ids.length >= MIN_NODES_PER_TOP_PKG)
    const small = sorted.filter(([, ids]) => ids.length < MIN_NODES_PER_TOP_PKG)
    const groups: GraphGroup[] = big.map(([name, ids], i) => ({
        id: `pkg:${name}`, name, accent: COLOR_PALETTE[i % COLOR_PALETTE.length],
        nodeIds: ids,
    }))
    if (small.length > 0) {
        groups.push({
            id: 'pkg:__other__', name: 'Other',
            description: `${small.length} small packages merged`,
            accent: COLOR_PALETTE[(big.length) % COLOR_PALETTE.length],
            nodeIds: small.flatMap(([, ids]) => ids),
        })
    }
    return { groups, ungrouped }
}
```

#### 防御与边界

- 节点路径派生不出来 → ungrouped
- 模块前缀派生失败 → 用 '' 当前缀，让顶层 tab 直接是真实包名（可能很长，但能用）
- 版本段 `v\d+(\.\d+)*` 跳过（含 v3、v3.5、v3.5.16）
- 小包阈值 5（可观察后续调整）

### LayerTabs 改造

新增 props：

```ts
interface LayerTabsProps {
    groups: GraphGroup[]                    // ← 替代 layers: {layer: LayerDef, nodeCount}
    activeId: string | null                 // ← 替代 activeLayerId
    onChange: (id: string | null) => void
    viewMode: GraphViewMode
    onViewModeChange: (mode: GraphViewMode) => void
    locale: string
}
```

UI：

- 最左：模式切换器（两个并排小按钮，📦 Packages / 🏛️ Architecture，currently active 高亮）
- 中间：`Layers (N)` 改为 `Packages (N)` / `Architecture (N)` 根据 mode
- 其余：Overview tab + 各 group tab（沿用现有 Tab 子组件，count 从 group.nodeIds.length 算）

### V2GraphView 改造

- props 加 `viewMode: GraphViewMode`
- L94 `groupByLayer` → `deriveGroups(kgNodes, viewMode)`
- `onLayersDerived` 改名 `onGroupsDerived`，类型 `GraphGroup[]`
- L127 `LAYER_DEFS.find(id)` → `groups.find(g => g.id === activeLayerId)`
- buildOverview / buildLayerDetail 类型签名相应替换 LayerDef → GraphGroup（仅取 name + accent，不依赖 patterns）

### V2GraphPage 改造

- 加 `useSearchParams` + `useRouter`
- viewMode state：初始从 URL 读 `searchParams.get('view') === 'layer' ? 'layer' : 'package'`
- 切换 handler：`onViewModeChange(mode)` 把 mode 写到 URL（router.replace 不刷新页面），并调 `setActiveLayerId(null)`（避免 stale id）
- 把 `<LayerTabs>` 旧 props 改成新 props
- L21 import 重做：`groupByLayer` 用不到了（已被 deriveGroups 封装），但保留 `LayerDef` 用于其它地方（如果有的话）
- L263/L412/L438 那几处旧 groupByLayer/LAYER_DEFS.find 用新的 deriveGroups + groups.find 替代
- `v2Layers` state 改名 `v2Groups: GraphGroup[]`

### 接口/数据结构/配置变更

- 无后端 API 变更
- 无 schema 变更
- URL search param 多了一个 `view`（向后兼容 —— 不带就是默认 package）

### 兼容性影响

- 历史用户的 bookmark URL 如果不带 `?view=`，默认进入 package 视图。这就是设计意图（Package 是默认）
- `?engine=g6` 路径完全不动
- layer 启发式的全部行为 1:1 保留

### 回滚方案

回滚单 commit。新文件直接 git rm，改造文件 revert 即可。无 schema/API 影响。

### 验证方案

1. `next build` 必须通过
2. 单元思维（不写单测，手动推演验证）：
   - 拿 go-etcd qname 样本 `go.etcd.io/etcd/server/v3/etcdserver/api/v3rpc.NewClusterServer`
   - deriveModulePrefix 应输出 `go.etcd.io/etcd/server/v3/` 或近似
   - groupByPackage 在 etcd 数据集上 top 包应包含 `etcdserver / raft / mvcc / client / pkg / ...`
3. headless chromium：
   - 默认进 `/graph`，断言 LayerTabs 上有 `etcdserver` 这样的包名 tab，没有 `API Layer` 这种启发式名
   - 点 🏛️ toggle → URL 应该变成 `?view=layer` 且 tab 文本变成 `API Layer / Data Layer / ...`
   - 点 📦 toggle → URL 回到 `?view=package` 或裸 URL，tab 切回包名
   - 在 package mode 下点 `etcdserver` tab → Container 显示 `api / auth / etcdserverpb / ...` 之类子包名
4. 截图作为证据
