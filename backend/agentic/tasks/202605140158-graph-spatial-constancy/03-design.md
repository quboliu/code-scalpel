# 空间恒常性设计文档 · 图谱模块

> 本文是一篇**专题设计文档**，按用户要求把"空间恒常性（spatial constancy）"在 code-scalpel 图谱模块里的应用单独讲透。
> 因用户明确要求"一篇"，本文把 P 级流程的需求分析（§2）、现状分析（§3）、方案设计（§4 及之后）折叠进同一份文档；进入实施前会再拆出独立的实施清单与验证文档。

## 文档信息

- Task ID: 202605140158-graph-spatial-constancy
- 任务分级: **P 级**（图谱核心交互模型重塑 + 渲染架构变更）
- 日期: 2026-05-14
- 关联前序任务: [202605131408-graph-module-enhancement](../202605131408-graph-module-enhancement/05-delivery.md)（M1–M7 的 "代码城市地图" Phase 1）
- 状态: **设计讨论稿** —— 已锁定 A2 / B1 / C / M1 重做四项决策，待用户确认整体方案后进入实施

---

## 1. 一句话结论

> 图谱要真正"像地图"，缺的不是更多面板，而是一条底层性质：**每个节点有一个永不改变的绝对坐标；缩放、平移、钻取、过滤、搜索全部只是视口（viewport）在这个固定坐标空间上的变换，绝不重新布局。**

当前图谱模块违反这条性质——每次操作都重新跑 layout，等于"每次操作都重新发一张牌"，用户上一秒建立的空间记忆瞬间作废。本文给出把它改成"固定坐标空间 + 视口变换"的方案。

---

## 2. 需求分析（折叠）

### 2.1 什么是空间恒常性

空间恒常性是地图类应用最被低估、却最核心的性质：

- 真实地图有一个**固定坐标系**（经纬度），每个实体的绝对位置由物理现实决定，永不改变。
- 平移、缩放、切图层、搜索定位——**全都只是视口变换**，不是重新布局。
- 因此用户的**空间记忆可复用**："我刚才看到 A 在 B 的左上角"，任何操作之后这个相对关系都还在。
- 找点靠的是肌肉记忆 + 空间记忆，而不是每次重新阅读全图。这**大幅降低视觉搜索成本与心智负担**。

### 2.2 为什么这条性质对"代码图谱"尤其重要

代码图谱的节点动辄上万（实测 gin 2.7w、etcd 4.5w 个 Entity 节点）。在这种规模下：

- 如果每次操作都重排，用户**永远无法建立稳定的心智地图**，每次都在"重新认识这张图"。
- 代码理解本身是高认知负荷任务；如果工具还要额外耗费认知去"重新找点"，等于雪上加霜。
- 反过来，一旦坐标稳定，用户可以像熟悉自己常去的城市街区一样熟悉一个代码库的"地形"——这正是 `原型设计/图谱前端模块设计.html` 的核心立意。

### 2.3 目标

- O1：建立**固定坐标空间**——每个节点（至少 Package / File / Function 三类）有一个确定的 `(x, y)`，在一次会话内永不改变。
- O2：缩放 / 平移 / 钻取 / 过滤 / 搜索全部重构为**视口变换 + 节点显隐**，不触发任何重排。
- O3：M1 三档缩放从"离散按钮切档 + 重排"重做为**连续缩放 + LOD（细节分级）**，档位退化为"飞到某个 zoom 的快捷预设"。
- O4：支撑万级节点——固定坐标是数据模型，G6 任意时刻只接收"视口内 + 当前 LOD 可见"的子集（viewport culling）。

### 2.4 非目标

- ❌ 本期不做坐标的后端持久化（B2）——见 §5 决策，B1 先上，B2 留后续独立 task。
- ❌ 不改 Neo4j schema。
- ❌ 不引入新的图可视化库（仍基于 @antv/g6 v5，但**禁用其内置 layout**）。
- ❌ 不做跨设备/跨用户的坐标一致性（那是 B2 的范畴）；本期只保证"确定性算法 → 同一份图每次算出来坐标一致"。
- ❌ 不重写 M2/M3/M4/M7-A 已交付的能力；它们在固定坐标空间上继续工作（甚至更好——书签跳转、导航高亮在稳定坐标下体验提升）。

### 2.5 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 坐标恒常 | 连续做 20 次操作（缩放/平移/钻取/过滤/切档），任意节点的绝对坐标全程不变（可在 console 打点验证） |
| AC-2 | 视觉恒常 | 录屏：操作前后，任取两个同时可见的节点，相对位置关系（谁在谁左上角）保持一致 |
| AC-3 | 连续缩放 | 滚轮/双指可连续缩放，不是只能点三个按钮 |
| AC-4 | LOD 生效 | 缩小 → 只剩 Package；放大 → File 在所属 Package 区域内浮现；再放大 → Function 在所属 File 子块内浮现 |
| AC-5 | 大图性能 | etcd 4.5w 节点项目，首屏 ≤ 3s，缩放/平移 60fps 不掉帧（viewport culling 生效，G6 实际持有节点数 ≤ 视口可见上限） |
| AC-6 | 确定性 | 同一项目刷新两次，坐标完全一致（B1 的确定性算法保证） |
| AC-7 | 已交付能力无回归 | M2 形状/调色板、M3 导航、M4 书签、M7-A 时间滑块在新坐标空间下全部可用 |
| AC-8 | 旧体验可退 | `?legacy=1` 仍能回到旧的"每次重排"体验（feature flag 隔离） |

---

## 3. 现状分析（折叠）—— 当前实现如何违反空间恒常性

当前图谱模块**系统性地违反**空间恒常性，违反点遍布渲染链路：

| # | 违反点 | 代码位置 | 后果 |
| --- | --- | --- | --- |
| V1 | 每次 `showHierarchicalView` / 切 zoom 档都让 G6 重新跑 layout | `useGraphState.ts` showHierarchicalView + `GraphRenderer.tsx` renderData → `graph.render()` | 切一次档，全图位置重算，空间记忆清零 |
| V2 | `force`(d3-force) 布局非确定性 | `GraphRenderer.tsx:resolveLayout` | 同一份数据刷新两次，位置都不一样 |
| V3 | 切布局（dagre/circular/radial/grid）= 整张图重排 | `GraphRenderer.tsx:resolveLayout` + `setLayout` | 等于"换了一张地图" |
| V4 | 展开/折叠节点，G6 重新 layout，周围节点被挤开 | `useGraphState.ts` expandNode/collapseNode + renderData | 局部操作引发全局漂移 |
| V5 | M1 三档按钮切换 = 调 `showHierarchicalView(level)` = 重排 | `202605131408` 任务的 M1 实现 | 三档切换本质是"反地图"的 |
| V6 | 后端分层抽样：`max_nodes` 截断 + 按 degree 采样 | `pkg/graph/neo4j/client.go:GetProjectGraph` | 每次请求返回的节点子集可能不同，坐标无从谈起 |

**根因**：G6 v5 的渲染模型是"数据进来 → 跑 layout → 出位置"。我们一直把"布局"当成渲染的一部分，而地图的模型是"布局是一次性的、坐标是数据的固有属性、渲染只是把固定坐标投影到视口"。

**值得庆幸的是**：刚在 `a5e9fea` 把渲染串行化（修 stale-layout 竞态）时，已经把 `renderData` 收敛成单一入口——这为"在这个入口禁用 layout、改喂固定坐标"留好了切入点。

---

## 4. 核心概念模型

把图谱的坐标语义从"每次重排"改成"固定空间"，需要引入三层概念：

### 4.1 世界坐标空间（World Space）

- 一个固定的、抽象的 2D 平面，单位无量纲。
- 每个节点有一个 `world: { x, y }`，在一次会话内**永不改变**（B1）；未来 B2 会把它持久化到 Neo4j 做到永久不变。
- 这是**数据模型**，不是渲染产物。

### 4.2 嵌套区域分配（A2 —— 已锁定）

世界坐标不是"对全图跑一次 layout 算出来的"，而是**层级嵌套分配**的，对应真实城市的 行政区 → 街区 → 建筑：

```
World Space
└── Package 区域（每个 Package 占一块互不重叠的矩形/圆形区域）
    └── File 子块（File 在所属 Package 区域内再分子块）
        └── Function/Method/Field 位置（在所属 File 子块内排布）
```

- **第一层**：所有 Package 在世界空间里布一次（可用确定性的 dagre/circular，按 Package 间依赖边）。每个 Package 分到一个**有面积的区域**，而不是一个点。
- **第二层**：每个 Package 区域内部，对它的 File 再布一次（局部坐标），映射进该 Package 的区域范围。
- **第三层**：每个 File 子块内部，对 Function/Method/Field 再布一次。
- 关键：**子节点的坐标永远落在父区域的范围内**。这样缩放钻取时，"放大 Package A" = 视口聚焦到 A 的区域矩形，A 里的 File 自然就在视野里，且它们的相对位置和缩小时看到的 A 的位置完全自洽。

这正是地图"City→District→Building"三档天然对应的根本原因——因为坐标本身就是嵌套的。

### 4.3 视口（Viewport）与 LOD

- **视口** = 用户当前能看到的世界坐标矩形 + 缩放比例。由 G6 的 `zoom` / `translate` 表达。
- 缩放 / 平移 / 钻取 / 搜索定位 = **只改视口**，不碰任何节点的 `world` 坐标。
- **LOD（Level of Detail）**：根据当前 zoom 比例决定"哪一层级的节点参与渲染"：
  - zoom 很小（看全貌）→ 只渲染 Package（在它们区域的中心点）
  - zoom 中等 → Package 区域 + 视口内的 File
  - zoom 很大 → 视口内的 File + Function
- **Viewport culling**：即使某层级"应该显示"，也只把**视口矩形内**的节点喂给 G6。这是 4.5w 节点能跑起来的唯一办法。

### 4.4 三个概念的关系

```
world 坐标（固定，数据模型，A2 嵌套分配，B1 确定性算法）
        │
        │  视口变换（zoom/translate，用户操作只动这一层）
        ▼
LOD 过滤（按 zoom 决定渲染哪一层级）
        │
        │  viewport culling（只保留视口矩形内的）
        ▼
G6 实际持有的可见子集（layout 被禁用，直接读 world 坐标投影）
```

---

## 5. 关键决策（已与用户锁定）

| 决策点 | 选择 | 理由 |
| --- | --- | --- |
| **A 坐标怎么算** | **A2 嵌套区域分配** | 天然对应 City/District/Building 三档 LOD，最忠实于地图心智；子坐标恒在父区域内，钻取自洽 |
| **B 坐标存哪** | **B1 前端确定性算法先上；B2 后端持久化留后续独立 task** | B1 不碰 schema、改动可控、能先让空间恒常性落地；B2（Neo4j 加 layout_x/layout_y）是更重的 P 级，单独立项不阻塞本期 |
| **C 大图性能** | **固定坐标是数据模型，G6 只接收视口内可见子集；彻底禁用 G6 内置 layout** | 连续缩放 + 万级节点的唯一可行解；G6 的 layout 与"固定坐标"语义直接冲突，必须禁用 |
| **M1 去留** | **M1 重做：三档离散按钮 → 连续缩放 + LOD** | 离散按钮 + 重排是"反地图"的；档位保留为"飞到某 zoom 的快捷预设"，但不再触发重排 |

### 5.1 B1 的"确定性"如何保证

B1 不碰后端，但必须保证"同一份图每次算出来坐标一致"（否则刷新一次就破功）。手段：

- 区域分配、子布局全部用**确定性算法**（dagre 是确定性的；不用 d3-force 这种带随机的，或用固定 seed）。
- 节点排序、区域分配顺序按**稳定 key**（如 `qualified_name` 字典序），不依赖 Map 迭代序、不依赖网络返回顺序。
- 坐标计算的输入只来自图数据本身，不掺入时间戳 / 随机数 / 会话状态。

这样 B1 在"会话内恒常"之上，额外白送"跨刷新恒常"。B2 的价值就只剩"跨设备 / 跨用户 / 跨重新解析"——可以从容地放后续。

---

## 6. 方案设计

### 6.1 新增模块：坐标引擎

**`web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/worldLayout.ts`（新）**

职责：输入全量图数据（nodes + edges），输出每个节点的 `world: {x, y}` + 每个 Package/File 的 `region: {x, y, w, h}`。

```
computeWorldLayout(allNodes, allEdges) → {
    nodeWorld: Map<nodeId, {x, y}>
    packageRegions: Map<pkgId, {x, y, w, h}>
    fileRegions: Map<fileId, {x, y, w, h}>
    bounds: {x, y, w, h}   // 整个世界空间的边界
}
```

三步（对应 §4.2）：
1. `layoutPackages`：对 Package 子图跑确定性 dagre → 每个 Package 一个区域矩形。
2. `layoutFilesInPackage`：对每个 Package，取其 CONTAINS 的 File，局部布局 → 映射进 Package 区域。
3. `layoutSymbolsInFile`：对每个 File，取其 CONTAINS 的 Function/Method/Field，局部布局 → 映射进 File 子块。

纯函数、确定性、可单测。

### 6.2 改造：GraphState 持有 world 坐标

`useGraphState.ts`：
- `loadData` 时调用一次 `computeWorldLayout`，结果存进 state（`stateRef.current.world`）。
- 之后任何操作（expand/collapse/filter/zoom）**只改"哪些节点可见"，绝不改 world 坐标**。
- 删掉 / 架空 `showHierarchicalView` 里"重排"的语义——它现在只决定"按当前 LOD 哪些节点进入可见集"。

### 6.3 改造：GraphRenderer 禁用 G6 layout

`GraphRenderer.tsx`：
- `resolveLayout` 改为返回 G6 的 **preset/fixed 布局**（`type: 'preset'` 或不设 layout，让 G6 直接读 `node.style.x/y`）。
- `toG6Nodes` 给每个节点带上 `style.x = world.x, style.y = world.y`。
- `setLayout` / 6 种布局切换：在 city-map 模式下隐藏或改为"视图预设"（飞到某 zoom）；`?legacy=1` 下保留旧行为。
- 缩放/平移交给 G6 原生的 `zoom-canvas` / `drag-canvas` behavior（已经启用），它们本来就只动视口。

### 6.4 LOD + viewport culling

新增 `_lib/lodPolicy.ts`：
- `lodLevelForZoom(zoom) → 'city' | 'district' | 'building'`：连续 zoom → 离散 LOD 档。
- `cullToViewport(nodeWorld, viewportRect, lodLevel) → visibleNodeIds`：只保留视口内 + 当前 LOD 该显示的。
- GraphRenderer 监听 G6 的 `viewportchange` / `afterrender`，节流后重算可见集，把子集喂回去。
- 注意：这一步喂数据**不会触发重排**，因为 layout 已禁用，G6 只是显示/隐藏。

### 6.5 M1 重做

- `ZoomLevelSwitcher` 三个按钮语义从"切档重排"改成"飞到对应 zoom"（`graph.zoomTo(targetZoom, animate)`），不碰坐标。
- 连续缩放本来就有（G6 `zoom-canvas`）；M1 重做主要是把"按钮 = 重排"的连线剪断，改成"按钮 = 视口动画"。

### 6.6 已交付能力如何在新空间里工作

| 能力 | 在固定坐标空间下 |
| --- | --- |
| M2 形状/调色板 | 不受影响，纯样式 |
| M3 导航 | 路径高亮在稳定坐标下**体验更好**——用户能记住路径"走向" |
| M4 书签 | 书签跳转 = `zoomTo(node.world)` 视口飞行，不再是"重排后碰运气找点" |
| M7-A 时间滑块 | diff 的节点高亮也落在稳定坐标上，"哪里变了"一眼定位 |

---

## 7. 变更点清单（预估）

| 文件 | 变更类型 | 说明 |
| --- | --- | --- |
| `_lib/worldLayout.ts` | 新增 | 嵌套区域坐标引擎（A2） |
| `_lib/lodPolicy.ts` | 新增 | zoom → LOD + viewport culling |
| `components/kg-graph/useGraphState.ts` | 改 | 持有 world 坐标；操作不再重排 |
| `components/kg-graph/GraphRenderer.tsx` | 改 | 禁用 G6 layout，节点读 world 坐标；viewportchange 监听 |
| `_components/ZoomLevelSwitcher.tsx` | 改 | 三档语义改为"飞到 zoom" |
| `_lib/zoomLevels.ts` | 改 | 与 lodPolicy 合并/对齐 |
| `page.tsx` | 改 | 串接 worldLayout / LOD；feature flag 分支 |
| `_lib/worldLayout.test.ts` | 新增 | 确定性 + 嵌套包含关系单测 |

后端：本期 **0 改动**（B1）。

---

## 8. 兼容性、回滚、风险

### 8.1 兼容性

- `?legacy=1` 继续走旧的"每次重排"渲染路径；新空间模型只在 city-map flag 下启用。
- M2/M3/M4/M7-A 接口不变。
- 后端零改动。

### 8.2 回滚

- 前端：关 city-map flag，即时回旧体验。
- `git revert` 本 task 的 commit 即可，无 DB / schema 牵连。

### 8.3 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 嵌套区域分配在超大 Package（上千文件）下区域过挤 | 视觉拥挤 | 区域尺寸按子节点数自适应；超大 Package 内部再分组 |
| viewport culling 节流没调好 → 缩放掉帧 | 性能 | 用 `requestAnimationFrame` + 节流；建立 fps 基线 |
| G6 v5 "preset/fixed layout" 行为与预期不符 | 渲染异常 | 先做隔离 demo 验证 G6 在禁用 layout 下能否纯靠 x/y 渲染 |
| 确定性没守住（某处掺了 Map 迭代序） | 刷新后坐标漂移 | 所有排序显式按 qualified_name；单测固定输入比对输出 |
| 与刚修的渲染串行化（a5e9fea）交互 | 渲染逻辑冲突 | 串行化逻辑保留；新模型下 setData 不再带 layout，竞态面更小 |

---

## 9. 待用户确认

1. **本文方案是否成立**——固定坐标空间 + 嵌套区域 + 视口变换 + LOD culling，作为图谱模块的新底层模型。
2. 是否同意：本 task 只做 B1（前端确定性算法）；B2（Neo4j 持久化）单独立 task。
3. 是否同意：M1 三档按钮**保留但语义重做**（飞到 zoom，不重排），而不是删掉。
4. 确认后我再拆出独立的实施清单 + 04-verification，进入第四步代码改动。

---

## 10. 结论

空间恒常性不是一个"功能点"，是图谱模块的**底层坐标语义**。当前实现把"布局"当成"渲染的一部分"，所以每次操作都重排，违反了地图心智最核心的一条。本文提出把坐标变成"数据的固有属性"——A2 嵌套区域分配生成、B1 确定性算法保证会话内+跨刷新恒常、C viewport culling 支撑万级节点、M1 重做成连续缩放+LOD。后端本期零改动，前端通过 feature flag 隔离、可即时回滚。

待用户确认 §9 四点后进入实施。
