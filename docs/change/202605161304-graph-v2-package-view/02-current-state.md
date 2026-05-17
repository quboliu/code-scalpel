# 02 现状分析 —— V2 加 Package 视图

## 文档信息

- Task ID: 202605161304-graph-v2-package-view
- 日期: 2026-05-16

## 数据可用性

后端 `KGNode` 自带字段（`_v2/lib/types.ts`）：
- `package?: string`
- `raw.qualified_name?: string`
- `getNodeFilePath(node)` —— 优先 file_path，回退 `qualified_name`/label 派生路径

`containers.ts:getNodePathLike` 已经把 `.` 替换为 `/`，等同把 Go qname (`go.etcd.io/etcd/server/v3/etcdserver/api.NewClusterServer`) 转成 `/` 分隔路径。所以 packageDetector 可以复用同样的派生逻辑。

## 当前 Layer 派生链路

```
[KGNode[]]
   ↓ V2GraphView L94: groupByLayer(kgNodes)            ← layerDetector.ts，启发式
[layerGroups: {layers: [{layer: LayerDef, nodeIds}], ungrouped}]
   ↓ V2GraphView L96-98: onLayersDerived → V2GraphPage
[v2Layers state]
   ↓ V2GraphPage L635-636: <LayerTabs layers={v2Layers}>
[LayerTabs 渲染 tab 列表]

用户点 tab → setActiveLayerId
   ↓ V2GraphView L127-128: LAYER_DEFS.find(id) + layerGroups.layers.find
[layerNodes + layerEdges]
   ↓ V2GraphView L134: buildLayerDetail(...) → deriveContainers
[Container 节点 + custom 节点]
```

## 当前 Container 派生链路

`containers.ts:deriveContainers(nodes, edges)`：

1. `groupByFolder(nodes)`：找节点 path 的 `commonPrefix`，每个节点路径剥掉前缀 → 取 `firstSegment` → 作为 bucket key
2. 若 bucket 数 < 2 或 单 bucket 占比 > 70% → 回退到 Louvain 社区
3. 单子节点 container 在节点总数 ≥ 3 时打散 ungrouped

**关键洞察**：现有 `commonPrefix + firstSegment` 算法本身就是"按下一段子包切"。在 package view 下，进入某顶级包后，传给 deriveContainers 的就是该顶级包内的节点 + 边；它派生出的 commonPrefix 会自然延伸到该顶级包路径，剥掉后的 firstSegment 就是子包名。所以 deriveContainers **无需修改**，复用即可。

## 当前 LayerTabs 紧耦合点

- props 类型直接吃 `LayerDef`：`layers: Array<{ layer: LayerDef; nodeCount: number }>`
- 没有 mode 切换 UI
- 没有 Overview 之外的视觉状态切换

需要改成接受抽象的 GraphGroup，并新增 mode toggle。

## 当前 V2GraphPage Layer 相关引用

| 位置 | 用途 | 改造方向 |
| --- | --- | --- |
| L21 import LAYER_DEFS, groupByLayer, LayerDef | 派生 + 类型 | 改为可选 import（layer mode 才用） |
| L89 v2Layers state | LayerTabs 数据源 | 改为 v2Groups: GraphGroup[] |
| L263, L412 groupByLayer(allNodes) | 用于辅助派生 | 抽象为 deriveGroups(allNodes, viewMode) |
| L438 LAYER_DEFS.find(id) | 取 layer 元数据 | 改为从 v2Groups 里 find |
| L635 `<LayerTabs layers={v2Layers}>` | 渲染 | 加 viewMode + onViewModeChange |

## URL state 现状

V2GraphPage.tsx 没用 useSearchParams 读 view 参数。现有 dispatch 在 `page.tsx` 用 `?engine=g6` 派发引擎，但 V2GraphPage 自己没读 URL。需要新加 useSearchParams + router.replace 来同步 viewMode。

## 数据规模参考（go-etcd-v3.5.16）

- 节点总数 538，77 个 packages，853 edges
- 模块前缀大概率是 `go.etcd.io/etcd/server/v3/`（或类似），剥掉后的一级包预估 10~20 个（etcdserver / raft / mvcc / client / pkg / tools / tests / contrib / ...）
- 阈值 5 节点合并后顶层 tab 数应能控制在 10 左右

## 关键风险点的当前防御能力

| 风险 | 当前代码状态 | 需要补充 |
| --- | --- | --- |
| qname 用 `.` 分隔 | `getNodePathLike` 已 `.` → `/` 转换 | 无 |
| Go module 版本路径段 `/v3/` 污染 | 无防御 | packageDetector 需正则过滤 |
| 单一前缀吃光所有段 | commonPrefix 没有保留段数限制 | packageDetector 需限制至少剩 2 段 |
| 非 Go 项目 path 不规则 | 无 | packageDetector 失败时 graceful fallback 到 layer mode |
