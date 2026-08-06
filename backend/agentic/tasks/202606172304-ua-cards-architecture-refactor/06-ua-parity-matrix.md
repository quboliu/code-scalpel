# 06 UA 全量功能对照矩阵

## 文档信息

- Task ID: 202606172304-ua-cards-architecture-refactor
- 目标: 将 Understand Anything dashboard 的 UI 与交互能力完整接入 Cards 视图，同时保持本项目同一图谱事实源和同一 `/graph?view=cards` 入口
- 参考源码: `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src`
- 协议: Understand Anything 仓库为 MIT License；实现时允许参考和改写，但必须适配 Code Scalpel 的数据、路由、权限、i18n 与部署体系

## 1. 接入原则

- **同一图谱事实源**: Cards 是 Graph View Variant，只做 View Projection，不重新解释 Relationship Neighborhood、Package Island、实体身份或 RelationshipPath。
- **同一大地图心智**: 不做跳转式 drill-in；symbol、file、package 都在同一画布内通过 In-Card Reveal 与侧栏解释呈现。
- **UA UI/交互对标**: Header、Search、Filter、Export、Theme、Diff、Path、Code Viewer、Learn、Mobile 等能力按 UA 源码逐项补齐。
- **Next 适配优先**: 不接入 UA 的 Vite token gate 和静态 `knowledge-graph.json` 加载方式；数据由本项目后端和 React Query 提供。
- **深模块优先**: 每个能力形成小 interface + 集中实现；禁止继续堆进 `CardsGraphView.tsx`。

## 2. 顶层架构对照

| UA 源码模块 | UA 行为 | Code Scalpel 对应模块 | 当前状态 | 下一步 |
| --- | --- | --- | --- | --- |
| `App.tsx` | TokenGate、数据加载、Theme/I18n Provider、Desktop/Mobile 分流、全局 header/sidebar/modal 编排 | `CardsGraphPage.tsx` + `CardsDashboardShell` + `CardsGraphView.tsx` | 基础完成；已接 Next 路由、React Query、语言切换和 shell slot 编排；token gate 不适用 | 后续接移动端 shell / richer theme provider |
| `store.ts` | Zustand 统一状态真源：选中、搜索、筛选、tour、diff、focus、path、layout cache、view mode | 局部 hooks + `useCardsDashboardChrome` | 部分完成；chrome 状态已收敛，graph/selection/filter 等仍由局部 hooks 管理 | 继续评估是否需要 `useCardsDashboardState` 或 store；有第二个 adapter 需求再升级 |
| `contexts/I18nContext.tsx` + `locales/*` | 完整国际化上下文 | `lib/locales.ts` + 页面语言按钮 | 部分完成；已支持中英切换，默认中文 | 补齐 UA 文案域，语言按钮保留在 Cards header |
| `themes/*` + `ThemePicker.tsx` | CSS variable theme engine，支持 preset/meta theme | 当前只有单一 Cards 主题和暗色样式 | 未完成 | 接 `CardsThemeProvider` 与 theme picker，默认保持 UA 风格 |

## 3. 图层与布局对照

| UA 源码模块 | UA 行为 | Code Scalpel 对应模块 | 当前状态 | 下一步 |
| --- | --- | --- | --- | --- |
| `components/GraphView.tsx` | React Flow 画布、overview/layer detail、fitView、tour fit、container 展开、ELK 布局 | `components/CardsGraphView.tsx` + `components/CardsNodes.tsx` + `lib/cardsVisibleGraph.ts` | 部分完成；画布可用，但主文件仍大，布局与 UA container 体系未完全对齐 | 抽出 `CardsGraphCanvas`，只接收 `nodes/edges/handlers/status` |
| `utils/layout.ts` / `elk-layout.ts` / `layout.worker.ts` | ELK 布局、worker、布局输入修复 | `lib/cardsModel.ts` 当前前端模型投影 | 部分完成；已有后端 map 坐标和前端 React Flow 投影 | 确定 Cards 的 View Projection 是否继续用现有投影，或接 worker/cache 做局部布局 |
| `utils/containers.ts` | 从 layer 内派生 folder/community container | 当前 package/file 模型 | 部分完成；package/file 已是核心结构 | 把 package island/file card 映射为 Cards container，不引入第二套 package 语义 |
| `utils/edgeAggregation.ts` | layer/container 边聚合、portal、跨层节点 | `lib/cardsVisibleGraph.ts` 的 `buildVisibleEdges` | 部分完成；已有 symbol→file 投影与聚合边 | 与 Road Network/RelationshipPath 合并，避免 UA 聚合边成为第二套边事实源 |
| `utils/filters.ts` | 节点、复杂度、layer、edge category 过滤 | `lib/cardsVisibleGraph.ts` | 第一切片完成基础抽离 | 后续补 edge category 语义映射和 UI parity |

## 4. 交互功能对照

| UA 源码模块 | UA 行为 | Code Scalpel 对应模块 | 当前状态 | 下一步 |
| --- | --- | --- | --- | --- |
| `SearchBar.tsx` | 顶部搜索、结果下拉、快捷键聚焦、fuzzy/semantic | `CardsSearchBar` 仍在 `CardsGraphView.tsx` | 部分完成；fuzzy 可用，semantic 只是 UI 状态 | 抽成 `components/CardsSearchBar.tsx`，接后端/本地 semantic adapter |
| `FilterPanel.tsx` | 节点类型、复杂度、layer、edge category 筛选 | `CardsFilterPanel` 仍在 `CardsGraphView.tsx` | 部分完成 | 抽成 feature，并把 filter state 接统一状态真源 |
| `ExportMenu.tsx` | 导出 PNG/SVG/JSON/报告等 | `CardsExportMenu` + `cardsExportPayloads` | 已完成 PNG/SVG/current graph JSON 基础导出，并保留 overview JSON / nodes CSV / edges CSV | 后续补报告导出、边标签和主题精细化导出样式 |
| `PathFinderModal.tsx` | 节点选择、路径查找、结果高亮 | `CardsPathFinderModal` + `cardsPathFinder` | 已完成算法/选项文案模块抽离；当前可见边双向 BFS 与结果高亮可用 | 下一步改为读取 RelationshipPath/RoadSegment 事实源，并补路径说明 |
| `CodeViewer.tsx` | 源码查看、行高亮、展开 | `CardsCodeViewer` 仍在 `CardsGraphView.tsx` | 部分完成；可读文件和 symbol 行范围 | 抽成 feature，补 UA 风格工具栏、复制、折叠和错误态 |
| `DiffToggle.tsx` | diff overlay 入口与 changed/affected 高亮 | Header 有按钮，缺真实数据 | 未完成 | 等后端 diff overlay 契约；前端先保留 adapter interface |
| `KeyboardShortcutsHelp.tsx` + hook | 快捷键 registry 与帮助弹窗 | `cardsShortcutRegistry` + `useCardsKeyboardShortcuts` + `CardsHelpOverlay` | 已完成基础 registry；实际按键处理、帮助面板、命令面板 shortcut 展示共用同一事实源 | 继续补 Path Finder / Filter / Diff / Export 等 UA 快捷键分组 |
| Command action registry | UA 用快捷键数组作为一等交互数据；Cards 需要同等 registry 化命令入口 | `cardsCommandRegistry` + `CardsCommandPalette` | 已完成；命令 id/order/group/shortcut/active/run 集中构建，`CardsGraphView` 只传运行上下文 | 后续新增 UA 功能入口先挂 registry，再补具体 feature 实现 |
| `LearnPanel.tsx` + `PersonaSelector.tsx` | persona、讲解面板、tour 辅助 | 当前只有简单 tour | 部分完成 | 接 persona 状态与 LearnPanel，文案默认中文 |
| `OnboardingOverlay.tsx` | 新手引导、localStorage dismiss | `OnboardingOverlay` 仍在 `CardsGraphView.tsx` | 部分完成 | 抽成独立模块，复用 UA 交互节奏 |
| `WarningBanner.tsx` | validation/layout issue 汇总展示 | `CardsWarningBanner` + `CardsGraphModel.issues` | 已完成基础接入；展示真实 Cards 模型构建与布局诊断 | 后续可继续接后端分析链路的结构化诊断 |

## 5. 侧栏与信息面板对照

| UA 源码模块 | UA 行为 | Code Scalpel 对应模块 | 当前状态 | 下一步 |
| --- | --- | --- | --- | --- |
| `NodeInfo.tsx` | 选中节点详情、关系、解释、操作入口 | `components/CardsInfoPanels.tsx` 的 `InfoPanel` | 第一切片完成模块抽离；内容仍是旧版简化信息 | 升级为 Relationship Info Panel，展示 package/file/symbol 的路径说明和内聚性指标 |
| `ProjectOverview.tsx` | 未选中时项目概览、统计、导览 | `CardsInfoPanels.tsx` 的 `ProjectOverviewPanel` | 第一切片完成模块抽离 | 补 UA 项目概览排版、风险/复杂度摘要 |
| `FileExplorer.tsx` | 文件树/列表浏览，侧栏 tab；folder 展开，双击文件导航并打开源码 | `CardsFilesPanel` + `CardsSidebar` | 已完成文件树切片；Files tab 已挂入侧栏，支持 folder 展开与双击打开 Code Viewer | 后续可补搜索/折叠全部/展开全部等增强能力 |
| `Breadcrumb.tsx` | overview/layer detail 导航 | 当前 breadcrumb 内联在主文件 | 部分完成 | 抽成 `CardsBreadcrumb`，与状态真源连接 |
| `LayerLegend.tsx` | layer legend 和类型开关 | `CardsLayerLegend` 渲染在画布顶部，Header 保留节点类型开关 | 已完成基础接入；layer 图例不再挤入 Header | 后续可评估是否为 legend item 增加导航/筛选动作 |
| `NodeTooltip.tsx` | 节点 hover 信息 | `CardsNodeTooltip` + `CardsGraphCanvas` hover 统计 | 已完成基础接入；使用当前可见边计算入/出/总连接数 | 后续可继续补更丰富的语义摘要 |

## 6. 视图模式对照

| UA 源码模块 | UA 行为 | Code Scalpel 对应模块 | 当前状态 | 下一步 |
| --- | --- | --- | --- | --- |
| `DomainGraphView.tsx` | domain graph 独立视图 | 目前无正式 domain Cards view | 未完成 | 若接入，必须作为同一图谱的 View Projection，不能变成第二套关系解释 |
| `KnowledgeGraphView.tsx` | knowledge graph 模式 | 当前 Cards 固定 codeset 图谱 | 未完成 | 可作为后续 view mode，但数据 contract 需先定 |
| `MobileLayout.tsx` / `MobileDrawer.tsx` / `MobileBottomNav.tsx` | 移动端专用布局和底部导航 | 当前响应式不足 | 未完成 | 在画布抽出后接移动壳，必须用真实 viewport 验证 |

## 7. 本切片已完成的架构变化

| 新模块 | Interface | 说明 |
| --- | --- | --- |
| `lib/cardsViewTypes.ts` | UI 共享类型和常量 | Search/filter/path/code viewer 类型从主文件移出 |
| `lib/cardsViewUtils.ts` | `fallbackLanguage`、`normalizeSourcePath`、`formatBytes` | 纯工具函数从主文件移出 |
| `lib/cardsVisibleGraph.ts` | 可见节点/边、过滤、搜索、路径、边装饰 | 关系可见性与 UI 状态派生集中到一个模块 |
| `lib/cardsNodeLocalization.ts` | `localizedNodeData` | 节点展示文案转换集中，后续节点和搜索共用 |
| `components/CardsInfoPanels.tsx` | `ProjectOverviewPanel`、`InfoPanel`、`FilesPanel` | 对齐 UA 的 `ProjectOverview` / `NodeInfo` / `FileExplorer` 三个方向 |

## 8. 后续推荐顺序

1. **S-2 状态真源与 shell 后续**: `CardsDashboardShell` 与 `useCardsDashboardChrome` 已落地；后续继续抽 command actions / shortcut registry，并在出现 mobile shell adapter 时升级状态真源。
2. **S-3 Search/Filter/Path/Code 四个 feature 模块**: 先移动现有实现，再补 UA parity 能力。
3. **S-4 Relationship Info Panel**: 把侧栏从“节点属性列表”升级成“节点 + 一跳关系路径 + 内聚性/耦合性 + 解释”的正式信息框。
4. **S-5 Theme/Keyboard/Export/Diff**: 接 UA 外围工具能力。
5. **S-6 Mobile 和性能**: 单独用 Playwright 截图、DOM 几何、console error 做症状级验收。
