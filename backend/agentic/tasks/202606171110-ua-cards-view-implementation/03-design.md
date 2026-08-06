# 方案设计：UA 风格 Cards graph 首版

## 候选方案

### 方案 A：继续基于 MapLibre 画 Cards

已被用户否定。旧实现缩放与 UI 展示不符合 Understand Anything 的交互形态，且线条无法做到 React Flow 默认曲线边的观感。

### 方案 B：直接引入 React Flow，前端适配现有 GeoJSON

优点是能快速对齐 Understand Anything 的画布、节点、边和交互手感，并复用现有后端事实源。缺点是首版仍需要前端限制大图规模和做投影布局。

### 方案 C：新增专门后端 Cards API

优点是数据契约更干净。缺点是会扩大后端范围，当前用户要求先开干，不适合作为第一片。

## 最终方案

采用方案 B，并按 Understand Anything 源码对照升级为三层 React Flow 视图：

1. 项目概览层：先展示 layer cluster，不一次性铺开所有文件与符号。
2. Layer 包层：点击 layer 后展示该 layer 下的 package card 与 package 间聚合关系。
3. Package 详情层：点击 package 后展示该 package 内 file/symbol card 和外部 package portal 关系。

## 实施切片

1. 路由壳：恢复 `view=cards`，dynamic import 新 `CardsGraphPage`。
2. 数据适配：新增 `buildUaCardsModel(data)`，从 GeoJSON 构造 package/file/symbol 节点和关系边，并同步构造 `GraphInfoPanel` 所需索引。
3. 布局：
   - overview 与 layer package view 使用 ELK layered，对齐 UA 的结构视图。
   - package detail 使用 d3-force，并按 file community 聚类。
   - relEdge 优先连接真实 symbol；如果 symbol 未进入渲染预算，则聚合到 file 节点。
4. Renderer：使用 React Flow：
   - `BackgroundVariant.Dots`。
   - `Controls`。
   - `MiniMap`。
   - 默认曲线边。
   - nodes 不可拖拽，不可连线。
5. UA 风格 UI：
   - 深色根背景、gold accent、elevated cards。
   - 顶部 header + 独立 SearchBar 双行结构。
   - Overview / Learn / Deep Dive、Structural / Domain、Diff、Detail、类型筛选、Filter / Export / Path / Theme / Help 入口。
   - 右侧未选中态为 ProjectOverview + Project Tour；选中态为实体信息面板。
   - 节点点击高亮选中节点、邻居节点和一跳边。
   - 首次进入显示 onboarding overlay，可 Skip forever。
6. 搜索：
   - 搜索覆盖 layer/package/file/rendered symbol。
   - 对未渲染 symbol 也做全量搜索；命中后导航到所属 file，并在右侧文件信息里展示符号列表。
   - 点击搜索结果会切换到目标所在 layer/package，并把选中节点居中。
7. i18n：
   - `locales.ts` 提供 `zh` 和 `en`。
   - 默认语言固定为中文，不跟随浏览器语言。
   - 使用 `code-scalpel-cards-locale` localStorage key 持久化用户选择。
   - header 提供语言切换按钮：中文态显示 `English`，英文态显示 `中文`。
   - 节点卡片、搜索、右侧 ProjectOverview 和实体信息面板都通过 locale 字典或渲染期本地化处理。
8. Package detail container 展开：
   - `buildUaCardsModel` 仍然产出完整事实图：file node、rendered symbol node、hierarchy edge、relation edge 和 portal edge。
   - `CardsGraphView` 在 package 详情层增加 `expandedFileIdsByPackage` UI 状态，默认所有文件折叠。
   - 可见节点投影规则：
     - file node 和 portal package node 默认可见。
     - symbol node 仅在所属 file 已展开且 symbol 类型筛选开启时可见。
     - 搜索/信息栏选择 file 或 symbol 时，自动展开对应 file；点击 file card 切换展开/收起。
   - 可见边投影规则：
     - hierarchy edge 只在 file 与 symbol 都可见时显示。
     - relation / aggregated edge 按端点当前可见状态重新映射：可见 symbol 保留 symbol 端点，隐藏 symbol 映射到所属 file。
     - 投影后 source/target 相同的自环丢弃。
     - 多条关系投影到同一可见端点对时合并为一条 aggregated edge，label 显示数量，线宽按 log 比例计算。
   - 高亮规则：
     - 一跳邻接表基于“投影后的当前可见边”重新计算。
     - 选中节点只强化同一套边，不绘制独立 focus 线。
   - 该方案保持后端 GeoJSON 契约不变，也不影响默认 MapLibre 地图。
9. Code Viewer：
   - `CardsGraphPage` 把 `projectId` 传入 `CardsGraphView`。
   - `InfoPanel` 在 file / symbol 详情中提供 `打开代码` 按钮，按钮触发 `codeViewerSelection`。
   - 新增 `CardsCodeViewer` 组件：
     - 用 `api.files.content(projectId, filePath)` 读取源码。
     - file selection 展示完整文件。
     - symbol selection 使用 `startLine/endLine` 高亮对应行。
     - 底部 dock 模式高度约 40vh，支持 expand 为居中 modal。
     - 不新增后端 API，不影响默认地图。
   - 首版用轻量 `<pre>` + 行号 + 高亮行，避免引入新的语法高亮依赖；后续可替换成 Monaco 或 Prism。
10. Path Finder：
   - `Path` header 按钮打开 `CardsPathFinderModal`，弹层风格对齐 UA `PathFinderModal.tsx`：深色 backdrop、标题、起点/终点 select、Find Path 按钮、结果列表。
   - 候选节点取当前 slice 中未隐藏的 `baseNodes`，即用户当前画布真正可见的 layer/package/file/symbol。
   - 候选边取 `displayGraphEdges`，即已按 file container 展开状态投影/聚合后的当前可见边。
   - 路径算法采用 UA 相同语义的无向 BFS，但记录 parent edge id；返回 `nodeIds` 和 `edgeIds`。
   - 找到路径后：
     - modal 内展示路径节点列表，点击节点调用既有 `revealNode`。
     - React Flow 节点叠加 `isPathHit` 状态。
     - React Flow 边在 `decorateEdge` 中叠加 path highlight 样式。
   - 路径高亮与一跳高亮复用同一批 `displayGraphEdges`，不创建额外 path/focus edge。
   - 切换 layer/package slice 或关闭 modal 时清理路径结果，避免旧路径残留到新视图。
11. Filter Panel：
   - 对照 UA `components/FilterPanel.tsx` 实现 header dropdown：
     - 点击 `Filter` 展开/收起。
     - 点击外部关闭。
     - 有 active filter 时按钮使用 gold active 态。
     - 包含 Node Types、Complexity、Layers、Edge Categories、Reset All。
   - 状态结构从原来的 `Record<CardsNodeKind, boolean>` 扩展为 Cards 专用 filter state：
     - `nodeKinds: Record<package|file|symbol, boolean>`。
     - `complexities: Record<simple|moderate|complex, boolean>`。
     - `layerIds: Set<string>`，空集合表示 layer filter 未启用；非空时只显示选中 layer 的节点。
     - `edgeTypes: Record<string, boolean>`，来源为当前 model 中的真实 `relType`，并补入 hierarchy `contains`。
   - 复杂度派生规则：
     - layer/package 以 package/file/symbol 数量、spread/cohesion 粗略分档。
     - file 以 LOC 与 symbol count 分档。
     - symbol 以 degree 与 LOC 分档。
     - portal/未知节点默认 moderate。
   - 过滤管线：
     - `baseNodes` 先应用 node kind、complexity、layer filter，再应用 package detail 的 file container 可见性。
     - `graphSlice.edges` 先应用 edge type filter，再进入 `buildVisibleEdges` 的端点投影/聚合。
     - 一跳邻接表、Path Finder 候选节点和候选边继续从过滤后的当前可见图派生。
   - Header 上原有的 `package/file/symbol` 小按钮保留为快捷切换，并与 Filter Panel 共用同一份 `nodeKinds` 状态。
12. `/graph` 视图切换入口与主分支部署：
   - `graph/page.tsx` 作为唯一 dispatcher，维护公开视图状态 `map/cards`。
   - 默认 `/graph` 仍解析为 `map`；点击 Cards 后写入 `?view=cards`；点击地图后移除 `view` 参数。
   - `?engine=rf` / `?engine=g6` 隐藏入口继续保留，不展示公开切换按钮。
   - 同一个 `GraphViewSwitch` 组件注入 MapLibre 和 Cards：
     - MapLibre 视图挂在左上角，避开右上角 `TopControls`。
     - Cards 视图挂在 header 内，且 `z-index` 高于 onboarding overlay，避免首次引导层阻断切换。
   - 分支内容快进合并到 `main` 后，后续 Cards 开发和测试都以 `main` 为基线；正式部署走主 compose 的 `frontend` 容器。
13. 验证：
   - 单元测试覆盖 GeoJSON → Cards model。
   - 构建验证。
   - 本地部署 3002 进行 feature 前端冒烟。
   - 合并主分支后正式部署 3000，并用真实浏览器验证 Map/Cards 切换、onboarding 遮挡和 console error。

## 兼容性

- 默认 `view=map` 和缺省 `/graph` 不变。
- `view=cards` 仅加载新增 React Flow bundle。
- 不影响 `_v2` / `_legacy` 隐藏入口。

## 风险与控制

- 大图渲染风险：首版设置 symbol 预算，优先显示 degree 高、loc 高或排序靠前的 symbol；其余通过 file 聚合。
- 展开性能风险：symbol 只在文件展开时进入可见图；折叠态关系边按可见端点聚合，避免一次性展示完整 symbol 网。
- UI 完整度风险：先对齐 UA 的核心工作台和画布交互，tour/diff 作为后续片段。
- Path Finder 语义风险：不同层级的可见图是聚合/投影图，路径结果表达的是当前 LOD 下的最短可见路径，不声称等同完整符号图的全局最短路径；弹层标题和说明中需要明确“当前视图”。
- Filter Panel 复杂度风险：复杂度是 Cards 适配层派生，不是后端事实字段；本轮只作为 UI 筛选维度，不写回后端，也不用于解释/分析结论。
- 数据语义风险：GeoJSON 是地图视图契约，不是 Cards 专属契约；适配层集中封装，后续可替换为专门 API。

## 回滚方案

回滚本次提交即可移除新 `view=cards` 入口，不影响默认地图。
