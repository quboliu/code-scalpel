# 代码级对照：Understand Anything Dashboard 与本项目 Cards 视图

## 对照基准

参考项目源码位于 `/tmp/understand-anything-src/understand-anything-plugin/packages/dashboard/src`。

本项目当前实现位于：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodes.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`

## 应用外壳

UA `App.tsx` 的桌面结构：

1. 顶部 header：项目名、`Overview / Learn / Deep Dive`、结构/领域模式、Diff、Detail、节点类型筛选、Filter/Export/Path/Theme/Help。
2. 第二行 `SearchBar`：搜索输入、fuzzy/semantic 切换、结果数、下拉结果。
3. 主体：左侧 React Flow 画布，右侧固定 sidebar。
4. 右侧 sidebar：未选中时 `ProjectOverview`，选中时 `NodeInfo`，learn 模式显示 `LearnPanel`。
5. 可选浮层：Code viewer、Path finder、Keyboard shortcuts、Onboarding。

本项目已对齐：

1. `CardsGraphView.tsx` 已改成 header + SearchBar 双行结构。
2. 已有 Overview / Learn / Deep Dive、Structural / Domain、Diff、Detail、类型筛选、Filter / Export / Path / Theme / Help 入口。
3. 右侧未选中态已升级为 `ProjectOverviewPanel`，含项目统计、Project Tour、节点类型分布、layer 分布、top connected nodes、平均连接数。
4. 已新增 onboarding overlay，支持 Skip forever。

剩余差距：

1. Diff、Theme、Export 目前有入口与基础动作，但还不是 UA 全量业务能力。
2. Code Viewer 已补上 slide-up dock、expanded modal、源码加载和 symbol 行高亮。
3. Path Finder 已有基础能力：modal、当前可见图 BFS、结果列表和同图边高亮。
4. Filter Panel 已有基础能力：dropdown、node/complexity/layer/edge type 筛选和 reset。

## 首屏层级

UA `GraphView.tsx` 在 `navigationLevel === "overview"` 时渲染 layer cluster：

- 节点类型：`layer-cluster`
- 节点组件：`LayerClusterNode.tsx`
- 点击逻辑：`drillIntoLayer(node.id)`
- 首屏不是文件/符号全展开，而是 layer 概览。

本项目已对齐为三层：

1. 项目层：`overviewNodes` 为 layer card。
2. layer 层：`packageOverviewByLayer` 为 package card。
3. package 层：`detailByPackage` 为 file/symbol card 与外部 package portal。

真实验证中 overview 首屏为 8 个 layer card、6 条聚合边。

## 节点组件

UA `LayerClusterNode.tsx` 与 `CustomNode.tsx` 的共同点：

- 左侧色条。
- `Handle` 上下各一个。
- selected/search/tour/diff/neighbor 通过样式叠加 ring、opacity、glow。

本项目已对齐：

- `CardsNodes.tsx` 已实现 package/file/symbol 卡片、左侧色条、Handle、selected/neighbor/search/dim 样式。
- `CardsGraphView.tsx` 选中节点时复用同一批边做一跳高亮。

剩余差距：

- 本项目仍按 package/file/symbol 三类业务卡片拆分组件，未完全折叠为 UA 的单一 `custom` 节点视觉模型。
- complexity、tags、tested、diff affected 等 UA 节点状态尚未接入。

## 边与一跳高亮

UA `edgeAggregation.ts` 与 `GraphView.tsx`：

- overview：跨 layer 关系聚合为 count label，线宽 `min(1 + log2(count + 1), 5)`。
- detail：container 间边聚合；容器展开后把聚合边替换为真实 file-to-file 边。
- selected node：只改同一批拓扑边的视觉样式，不额外画 focus edge。
- 非 selected 边弱化到 `rgba(212,165,116,0.08)`。

本项目已对齐：

- overview：layer pair 聚合边。
- layer：package pair 聚合边。
- package detail：file/symbol 真实关系边和外部 package portal 边。
- package detail：file container 默认折叠，展开后露出已渲染 symbol，并按当前可见端点投影/聚合边。
- selected node：复用当前 slice 的边做一跳高亮，不额外画 focus 线。

剩余差距：

- overview 当前为控制杂乱取 top 6 聚合边；后续可改为完整聚合加样式弱化。

## 布局

UA `layout.ts`：

- overview/detail 结构布局主要走 ELK layered。
- knowledge/domain 视图走 d3-force。
- 进入新层级后 pending fit，节点真实进入后再 fit。
- 选中节点后可定位到目标节点。

本项目已对齐：

- overview 与 package overview 使用 ELK。
- package detail 使用 d3-force，并按 file community 聚类。
- `AutoFitOnModel` 在 slice 切换后 fit。
- `SelectedNodeFitView` 在搜索或选中后把节点居中。

剩余差距：

- package detail 已使用 file container 折叠模型；符号量大的 package 后续仍可继续优化展开后的局部布局和预算策略。

## 搜索

UA `SearchBar.tsx`：

- 独立第二行。
- fuzzy/semantic segmented control。
- top 5 结果下拉。
- 点击结果导航到节点所在 layer 并居中。

本项目已对齐：

- 独立 SearchBar。
- fuzzy/semantic segmented control。
- top 5 结果下拉。
- 点击结果会切换 layer/package 并居中节点。
- 搜索覆盖 layer/package/file/rendered symbol。
- 未渲染 symbol 也参与搜索；命中后导航到所属 file，并在右侧文件面板列出该 symbol。

验证样例：

- 搜索 `ContextAssembler` 返回 5 个结果。
- 点击首个结果后进入 `Project Overview / Shared Packages / pkg/rag`，选中 `context.go`。

## 右侧信息区

UA `ProjectOverview.tsx`：

- 项目标题和描述。
- nodes/edges/layers/types 四格统计。
- 类型分布、top connected nodes、avg connections、tour 入口。

本项目已对齐：

- 未选中态：`ProjectOverviewPanel`。
- 选中态：`InfoPanel` 展示 layer/package/file/symbol 基本信息、内聚性、符号列表、入边/出边。

剩余差距：

- UA 的 `LearnPanel` 与完整 tour step 内容尚未实现。
- UA 的 `NodeInfo` 更完整地整合 summary、tags、complexity，本项目目前依赖现有图谱字段。

## Code Viewer

UA `CodeViewer.tsx`：

- 从底部 slide-up 展开。
- 可扩大为 modal。
- 选中代码实体时展示源码内容。

本项目已对齐：

- file / symbol 信息面板提供 `打开代码`。
- `CardsCodeViewer` 复用现有 `api.files.content(projectId, sourcePath)`。
- file selection 展示完整文件；symbol selection 按 `startLine/endLine` 高亮并自动滚动到可见区域。
- 源码路径统一从 `/tmp/job-.../source/...` 归一化为源码树相对路径。

## Path Finder

UA `PathFinderModal.tsx`：

- `Path` 按钮打开 modal。
- modal 中选择 From Node / To Node。
- 以无向 BFS 计算两个节点间最短路径。
- 展示路径节点列表，点击节点选中并关闭 modal。

本项目本轮对齐方案：

- 候选节点来自当前 React Flow 画布可见节点。
- 候选边来自当前 `displayGraphEdges`，也就是已投影/聚合后的同一套可见关系边。
- BFS 额外记录 edge id，使结果可直接高亮当前已有边。
- 路径高亮复用当前节点和边样式，不新增第二套 path/focus edge。

## Filter Panel

UA `FilterPanel.tsx`：

- `Filter` 按钮打开 dropdown。
- 点击外部关闭。
- active filter 时按钮变成 gold active 态。
- 面板包含 node types、complexity、layers、edge categories。
- `resetFilters` 恢复默认筛选。

本项目已对齐：

- 将 `Filter` 从重置按钮改为 dropdown 入口。
- 保留 header 的 `package/file/symbol` 快捷筛选，但与 panel 共用状态。
- 节点类型、层级、边类型都作用于同一套当前可见图。
- complexity 使用 Cards 适配层派生，不作为后端事实字段。

## 国际化

UA 有 `contexts/I18nContext.tsx` 与多语言 locale。

本项目已对齐：

- Cards 文案集中到 `lib/locales.ts`。
- 当前提供中文和英文。
- 默认语言固定为中文，用户可在 header 通过语言按钮切换英文。
- 用户选择持久化到 `code-scalpel-cards-locale`。
- 节点卡片中来自 model 的英文单位在渲染期通过 `localizedNodeData` 转换为当前语言。

剩余差距：

- 尚未补齐 UA 的 `zh-TW / ja / ko / ru` 等语言。

## 结论

本轮已完成从旧 Cards 平铺版到 UA 三层 React Flow 工作台的代码级第一轮对齐，并补上 package detail 的 file container 折叠/展开、聚合边投影、Code Viewer、Path Finder 和 Filter Panel 基础能力。后续剩余较大的 UA 差距是 ExportMenu、ThemePicker、KeyboardShortcutsHelp、Diff overlay、完整 LearnPanel、移动端布局和 NodeInfo/Tooltip 细节。
