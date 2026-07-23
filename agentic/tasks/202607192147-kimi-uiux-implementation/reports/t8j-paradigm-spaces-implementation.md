# T8-J / P21—P23 三类 Paradigm space 页面实施报告（桌面端）

- 分支：`feat/202607192147-kimi-uiux-lane-a-t8j-paradigm-spaces`（基线 `6d1390f`）
- 范围：仅桌面；不进入 T8-K（卡件/linked-assets 一律未动）
- 状态：实现完成，测试已编写；**未运行任何命令**（见 §8 声明）

---

## 1. 源码事实（实施前核对）

- 三个路由 `(dashboard)/paradigms/{codeset,diagram,document}/page.tsx` 各 5 行，均为 `ParadigmSpacePage({kind})` 实例，本批只改共享页面与 hook，路由文件未动。
- 原 `space-page.tsx` 顶部行为手写 `<input type="search">`（`focus:shadow-xl`）+ `.cs-select` 裸排序 + 无 `aria-pressed` 的融合开关 + 内联的「融合 N 个」按钮；无 SelectionActionBar、无选择剪枝、无提取入口。
- `FilterRailItem.icon?: ReactNode` 扩展点已存在（`FilterRail.tsx:15`），FilterRail 未改。
- `ENGINE_META` 在 `@/components/graph-renderer`（`:243`），mermaid 本体为动态 `import('mermaid')`（`lib/mermaid/render.ts:43`），静态引入 `ENGINE_META` 只带入轻量模块（sanitizeSvg/dompurify、ErrorBoundary），无重依赖回退。
- `--topbar-h: 4rem` 已在 `globals.css:39` 定义（T8-A），本批只消费不定义；消费形态对齐既有 `codesets/page.tsx:177`、`diagram-sets/list-page.tsx:220`。
- `buildFusionHref`（`fusion-navigation.ts`）双通道契约：短选择 `?ids=`，超预算 `?selection_key=`，storage 失败 fail-closed；本批原样保持，`from` 仍为 `/paradigms/{kind}`。
- `ParadigmAssetKind` = `codeset | document | diagram`（openapi.yaml:9384），按 kind 的 `Record` 注册表是穷尽的。
- zh-TW/ja/ko/ru 的 `paradigms` 段原本就只有 `moduleLabel/canvas/fusion/部分 shelf`（无回退机制，缺 key 显示原始 key）——既有缺口本批不修；新增 key 已在六语补齐。

## 2. P21 — /paradigms/codeset

- **#1 顶部行收编**：手写搜索框删除，改 canonical `SearchInput`（`aria-label` 与独立 `clearLabel`，复用六语已有的 `paradigms.shelf.searchLabel/clearSearch`）；排序裸 `.cs-select` 换 token 化 `ui/Select`（`aria-label=paradigms.shelf.sortLabel`，选项仍用 `paradigms.filters.sortRecent/sortLinks/sortTitle`）；融合模式开关补 `aria-pressed` 并固定在 `ml-auto` 右端。
- **#2 SelectionActionBar**：正常文档流挂点（工具行之下，非 fixed/sticky），`count` 真实、`onClear` 清空、主操作 `selectedIds.size < 2` 时 disabled；融合点击走原 `buildFusionHref` 语义：成功 `router.push`，`storage-unavailable` 只 `toast.error` 不导航不清空。空选择时操作条不出现。
- **#4 提取入口**：非空态（`items.length > 0`）页头右端出现「提取范式」ghost 次级按钮 → `instanceListHref(kind)`（codeset=`/codesets`），真实链接、次级视觉（ghost 弱于 outline 的融合开关）。
- **#5 facet 声明式**：hook 新增 `FACET_SECTIONS_BY_KIND` 穷举注册表；codeset/document 固定五段（origin/visibility/binding/curation/version），engine 段不注册不出现；替代原隐式 `sections.push`。
- **#6 `--topbar-h`**：桌面 FilterRail sticky 由 `lg:top-0 lg:max-h-[calc(100vh-7rem)]` 改为 `lg:top-[var(--topbar-h)] lg:max-h-[calc(100vh_-_var(--topbar-h))]`，不新定义任何 CSS 变量。

## 3. P22 — /paradigms/diagram

- **#1 engine facet 图标**：hook 经 `FilterRailItem.icon` 提供稳定、非纯文字图标——`ENGINE_META` 同源的引擎色点（mermaid=purple/graphviz=emerald/d2=sky/plantuml=amber，小写归一查找），未知引擎落中性 `bg-gray-300` 灰点；带 `aria-hidden` 与 `data-engine-icon`（测试锚点）。FilterRail 未改。
- **#2 engine 段提首**：diagram 的声明式清单把 `engine` 列为首段。
- **#3 共享体验**：随 P21 #1/#2 一并落地。
- **显示条件**：维持「`kind==='diagram' && engineValues.length >= 2`」——单引擎数据态不空挂段标题（有测试）。
- **#5 提取入口**：语义与 codeset 一致，指向 `/diagram-sets`。
- **#6 空态文案**：新增按 kind 的 `paradigms.space.emptyGuidance.diagram`，CTA 仍是真实 `instanceListHref('diagram')` → `/diagram-sets`。

## 4. P23 — /paradigms/document

- **#3/#4**：顶部行/圈选条共享修复随 P21 落地；「提取范式」入口指向真实 `/doc-collections`（`instanceListHref('document')`），不虚构详情/API。
- **无 engine 段**：声明式清单保证 document 永不出现 engine facet，即便数据带 engine 值（有测试）。
- **#5**：卡内实例深链属 `ParadigmSpaceCard`/`linked-assets.ts` 职责（T8-K），本批未触碰。
- **#6 空态文案**：`paradigms.space.emptyGuidance.document` 精准指向文档库。

## 5. 状态完整性与移动行为

- loading（CardSkeleton 骨架）/error（真实错误消息 + Retry refetch）/empty（按 kind 引导）/filter-empty（一键 clearAll+清搜索）全部保留或补齐，无伪 0 值。
- OR（同段）/AND（跨段）、三种排序、facet 全量口径计数均保持 hook 既有语义。
- **选择剪枝补齐**：新增 `visibleIdSet` + effect——搜索/筛选/排序导致选项不可见时，`selectedIds` 只保留可见 id，不留隐藏融合选择（与 P19 货架同款语义）。
- 选中态 aria 标签区分 `selectForFusion`/`deselectForFusion`（复用六语已有 key）。
- 移动行为未扩大：`lg:hidden` 的筛选开关按钮与折叠 FilterRail 面板原样保留；未新增任何断点、抽屉、触摸处理或移动 load-more。

## 6. i18n key 清单（六语同构新增，均挂在 `paradigms.space`）

| key | 用途 |
|---|---|
| `paradigms.space.extractAction` | 非空态页头「提取范式」次级入口 |
| `paradigms.space.emptyGuidance.codeset` | codeset 空态引导 |
| `paradigms.space.emptyGuidance.diagram` | diagram 空态引导 |
| `paradigms.space.emptyGuidance.document` | document 空态引导 |

复用的既有六语 key：`paradigms.shelf.{searchLabel,clearSearch,sortLabel,selectionBarLabel,selectedCount,clearSelection,fuseSelected,selectForFusion,deselectForFusion}`、`paradigms.filters.*`、`workbench.picker.*`。既有 `paradigms.space.emptyDescription` 保留未删（仅本页曾用，现由 emptyGuidance 接替）。无硬编码文本、无 locale 三元。

## 7. 文件级变更与测试点

| 文件 | 变更 |
|---|---|
| `src/modules/paradigms/pages/space-page.tsx` | 重写：SearchInput/ui Select/SelectionActionBar/提取入口/aria-pressed/选择剪枝/--topbar-h/按 kind 空态 |
| `src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts` | `FACET_SECTIONS_BY_KIND` 声明式注册；engine 段提首（仅 diagram）；`engineFacetIcon` 色点图标 |
| `messages/{en,zh,zh-TW,ja,ko,ru}.json` | 仅 `paradigms.space` 新增上表 key |
| `src/__tests__/paradigms/paradigm-space-uiux.test.tsx` | 新建：真实 ParadigmSpacePage/SearchInput/SelectionActionBar/FilterRail/真实 Card/真实 ViewTitle；仅 mock navigation/api/peek/sonner/selection-handoff 边界开关 |
| `src/__tests__/paradigms/paradigm-space-filters.test.ts` | 追加：按 kind 段序声明、engine 图标与未知引擎回退 |

页面测试覆盖：三 kind 顶行/提取入口/空态 CTA；搜索清除；facet OR/AND 与全量计数；操作条计数/aria/disabled/clear/融合 href；storage-error 不导航不清空；筛选后选择剪枝；engine 图标+段首+单引擎隐藏；document 无 engine；loading 骨架/error retry/filter-empty。

## 8. 风险 / 回滚 / 自检 / 声明

- **风险**：① hook 静态引入 `ENGINE_META` 会带入 graph-renderer 的轻量静态链（已核 mermaid 为动态导入，无重依赖）；② `ParadigmSpacePage` 三 kind 共用，回归面=三个空间页；③ 选择剪枝是新行为，与 P19 语义一致。
- **回滚**：`git checkout 6d1390f -- <上表文件>` 即可整批还原，无跨批耦合。
- **白名单自检**：改动仅限 prompt 白名单 9 个文件；FilterRail/ParadigmSpaceCard/linked-assets/路由/API/model/全局 CSS/配置/Docker/T8-K/T9 文件零触碰；无 Git、无子 agent。
- **未运行命令声明**：按 prompt 纪律，未运行 shell/Vitest/lint/typecheck/build，测试与类型正确性为静态自查结果，实际红绿以 Codex 审计为准。
- **越界**：无。

完成后停止，未进入 T8-K。
