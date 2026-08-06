# UA Cards 全量对标并行推进清单（不含移动端）

## 范围

本清单服务于 `202606192243-ua-cards-full-parity-no-mobile`。用户已明确：移动端暂时不做；其余 Understand Anything Dashboard 能力尽量以最大并发度，用 `subagent + worktree` 分片实现、合并、验证、部署，并循环推进到桌面端全量对标。

## 当前对标基线

- UA 原生桌面布局：graph-first，右侧 sidebar，Header 汇总 persona、搜索、过滤、导出、路径、主题、帮助。
- UA 原生状态：Zustand 中央 store，`GraphView` / `DomainGraphView` / `KnowledgeGraphView` 按 view mode 分支，选中节点、搜索、tour、path、filter 都从同一状态读取。
- 本项目当前 Cards：React hooks 编排，结构视图、Domain 视图、Knowledge 视图已接入；Header、Search、Filter、Export、Path Finder、Tour、Info/Files/Trail、Code Viewer、Theme、Command Palette 均已存在。
- 当前主要差距不是“壳子缺失”，而是跨 source 的一致语义：选择、返回、搜索、导出、详情、路径、命令需要在 `structural | domain | knowledge` 三类图之间保持同一套用户心理模型。

## 不做项

- 移动端 drawer、移动端控件、移动端布局 parity 暂停。
- 不为了完全复刻 UA 而移除本项目已有且用户接受的增强能力，如 Command Palette、Reading Trail、真实 Neo4j-backed native graph source。

## 第一轮并发切片

| 切片 | Worktree / 分支 | 责任边界 | 合并检查点 |
| --- | --- | --- | --- |
| A Drill / Back Stack | `feat/ua-cards-drill-back-stack` | `useCardsNavigation`、导航历史 helper、导航测试 | 同一套历史栈覆盖 layer/package/file/symbol/search/path/domain/knowledge；返回不清掉有效 source selection |
| B 详情 Panel | `feat/ua-cards-detail-panels` | `CardsSidebar`、`panels/*Info*`、locale、panel 测试 | InfoPanel 要能表达节点基本信息、上下游关系、路径说明、package/file/symbol/context 入口 |
| C Current View Export | `feat/ua-cards-current-view-export` | `CardsExportMenu`、`cardsExportPayloads`、导出测试 | JSON/SVG/PNG/Markdown 的语义必须来自当前 active source，而不是误读外层 ReactFlow |
| D Search / Command Source-aware | `feat/ua-cards-search-command-sources` | `CardsSearchBar`、search helpers、command registry、测试 | 搜索结果必须带 source 与 reveal 语义；命令面板能按当前 source 执行 open/search/filter/path/export |
| E UA 源码对照审计 | read-only explorer | UA 源码比对，输出剩余差距和风险 | 作为第二轮并发拆分依据 |
| F Onboarding Force | `feat/ua-cards-onboarding-force-desktop` | `useCardsOnboarding`、onboarding focused tests | 桌面支持 `?onboard=force`；兼容 UA key `ua-onboarding-dismissed-v1`；不碰移动端 |

## Explorer 审计结论

首轮只读 explorer 已完成 UA 源码对照，结论如下：

- P0 最大缺口是 `active view` 语义泄漏：当前 `graphViewMode` 只是本地 state，`selectedNodeId/focus/codeViewer/pathFinder/tour/history` 没有统一合同；切到 `domain/knowledge` 后可能继续显示 structural selection。
- P0 Domain 详情缺口：当前 sidebar 只有 structural `selection` 和 `knowledgeSelection`，缺 `domainSelection` 与 `CardsDomainInfoPanel`，而 UA `NodeInfo` 有 Domain detail。
- P0 Domain reveal 风险：native domain adapter 的 `sourceNodeId` 可能不是 `model.nodeToSelection` 可识别的 `pkg:*` / `file:*` node id，需要显式映射。
- P0 History/back 缺 source：当前 history entry 不足以表达 `structural/domain/knowledge` 的当前 source。
- P1 Export / Search / Command / Tour 都要围绕同一个 source-aware 合同收敛，不能各自局部处理。

## 第一轮合并策略

1. 等任一 worker 完成后先审 `git diff main...HEAD --stat` 与测试结果。
2. 每个分支只接收其责任边界内改动；若改到高冲突中枢文件，合并前先人工审语义。
3. 合并顺序优先：F（低耦合 onboarding）→ A（active view 合同 / history）→ B（domain detail）→ D（search/command）→ C（export）。如实际完成顺序不同，按冲突风险动态调整。
4. 每合并一个分支至少跑对应 focused test；首轮批量合并后跑 Cards 相关 focused suite 与 `npm run build`。
5. 部署到 3000 后做桌面真实浏览器冒烟，验证三类 source、搜索、点击、返回、导出、path、sidebar。

## 第一轮实际结果

已合入 `main` 并完成自动化验证：

- F Onboarding Force：`5303cf96`，合并提交 `a64ccd23`。
- A Active View 合同：`2baf94b5`，合并提交 `d584a75c`。
- B Native Domain 详情：`6001f1b2`，合并提交 `ffe8d84c`。
- C Current View Export：`abfee77a`，合并提交 `00a8895a`。
- D Search / Command Source-aware：`758f05bb`，合并提交 `e3f2ffa2`。

第一轮合并后验证：

- `npm test -- ua-cards-navigation-history.test.ts ua-cards-domain-info-panel.test.tsx ua-cards-export-menu.test.ts ua-cards-onboarding-dismiss-parity.test.tsx ua-cards-parity-smoke.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-domain-native-adapter.test.ts`：通过，47 个用例。
- D 合并后扩展 suite：`npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx ua-cards-navigation-history.test.ts ua-cards-domain-info-panel.test.tsx ua-cards-export-menu.test.ts ua-cards-onboarding-dismiss-parity.test.tsx ua-cards-parity-smoke.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-domain-native-adapter.test.ts`：通过，60 个用例。
- `npm run build`：通过，仅既有 lint warning。

## 第二轮候选切片

以下切片等第一轮合并与 UA explorer 审计后继续并发：

| 切片 | 并发策略 | 依赖 | 验收重点 |
| --- | --- | --- | --- |
| G Tour / Learn 桌面对标 | 新 worktree | active view 合同 | tour step 能聚焦当前 source；不做移动端 |
| H Path / Focus source-aware | 新 worktree | active view 合同与 search 语义 | PathFinder 能尊重当前 source；focus 不污染其他 source selection |
| I Desktop layout polish | 新 worktree | detail panel 合并后 | Header、sidebar、warning、loading、空状态继续贴近 UA 桌面 |
| J Performance budget | 新 worktree | search/export/path 初步稳定 | 索引缓存、derived graph memo、导出保护、路径候选截断 |
| K Live E2E smoke | 主线或独立验证 worktree | 至少 D/G/H 合并后 | 3000 live 桌面症状级验证 source switch、search、export、path、history、panel |

## 第二轮实际启动

已启动 1 个只读 explorer 与 4 个实现 worker，均排除移动端：

| 切片 | Agent | Worktree / 分支 | Task ID | 边界 |
| --- | --- | --- | --- | --- |
| UA 剩余差距审计 | `Sagan` / `019ee30f-8060-7ed1-b08e-8620c5376c55` | 只读 | 无代码任务 | 对照 UA 源码，给剩余非移动端差距排序 |
| G Tour / Learn source-aware | `James` / `019ee310-2841-7752-b003-20d21ff39df6` | `../code-scalpel-feat-ua-cards-tour-source-aware-desktop` / `feat/ua-cards-tour-source-aware-desktop` | `202606192324-ua-cards-tour-source-aware-desktop` | Tour/Learn 当前 source、highlight、reference reveal |
| H Path / Focus source-aware | `Hilbert` / `019ee310-28c5-7ee2-9390-19d1929827a9` | `../code-scalpel-feat-ua-cards-path-focus-source-aware` / `feat/ua-cards-path-focus-source-aware` | `202606192324-ua-cards-path-focus-source-aware` | PathFinder source/mode、selected start、path highlight/reveal |
| I Desktop layout parity | `Gauss` / `019ee310-291e-7312-8e86-a418079a4c24` | `../code-scalpel-feat-ua-cards-desktop-layout-parity` / `feat/ua-cards-desktop-layout-parity` | `202606192324-ua-cards-desktop-layout-parity` | 桌面 shell/header/sidebar/warning/loading/empty，不改移动端 |
| J Performance budget | `Mendel` / `019ee310-2962-7173-baa5-eb0204f6590f` | `../code-scalpel-feat-ua-cards-performance-budget` / `feat/ua-cards-performance-budget` | `202606192324-ua-cards-performance-budget` | 大图预算、cache、导出/路径/搜索保护，尽量纯 helper |

第二轮合并顺序暂定：J（低 UI 冲突）→ I（CSS/布局）→ G/H（都可能接线 `CardsGraphView.tsx`，按完成质量决定先后）。每个 worker 完成后先审 diff 与 focused tests；批量合并后跑 Cards focused suite、`npm run build`，再部署和症状级验证。

## 第二轮合并进展

已合入 `main`：

- H Path / Focus source-aware：worker 提交 `4839cd1d`，合并提交 `af8f42a9`。
- J Performance budget：worker 提交 `6095bb66`，合并提交 `9db8432d`。

H 切片合并后验证：

- `npm test -- ua-cards-pathfinder-feature.test.ts ua-cards-pathfinder-source-aware.test.tsx`：通过，2 个测试文件、13 个用例。
- `npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx ua-cards-navigation-history.test.ts`：通过，5 个测试文件、23 个用例。
- `npm run build`：通过，仅既有 ESLint warning。

J 切片合并前在 performance worktree 验证：

- `npm test -- ua-cards-performance-budget.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-knowledge-search.test.ts ua-cards-domain-search.test.ts ua-cards-export-menu.test.ts ua-cards-knowledge-graph-prototype.test.tsx`：通过，6 个测试文件、37 个用例。
- `npm test -- ua-cards-pathfinder-source-aware.test.tsx`：通过，1 个测试文件、3 个用例。
- `npm run build`：通过，仅既有 ESLint warning。

J 切片合并后在 main 验证：

- `npm test -- ua-cards-performance-budget.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-pathfinder-source-aware.test.tsx ua-cards-knowledge-search.test.ts ua-cards-domain-search.test.ts ua-cards-export-menu.test.ts ua-cards-knowledge-graph-prototype.test.tsx`：通过，7 个测试文件、40 个用例。
- `npm test -- ua-cards-command-registry.test.tsx ua-cards-navigation-history.test.ts ua-cards-domain-info-panel.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx`：通过，5 个测试文件、25 个用例。
- `npm run build`：通过，仅既有 ESLint warning。

待接管/待合并：

- G Tour / Learn source-aware：✅ 已合并（见下「第二轮收口」）。
- I Desktop layout parity：✅ 已合并（见下「第二轮收口」）。
- Native CodeGraph source：P0 后续切片，worktree `feat/ua-cards-native-codegraph-source` 已建（task `202606200026`，5 文档齐套），代码待实装。

## 第二轮收口（G + I 落地）

第二轮剩余两切片由人工接管原中断 worker（usage limit）的 worktree 改动，核验完整性后落地：

- G Tour / Learn source-aware：worker 提交 `2acd4f34`，合并提交 `26af1d2c`。Tour/Learn step 聚焦当前 active source，highlight 与 reference reveal 按 source 走（`revealFromTour` 优先 `onTourReveal`，无则降级 `onReveal(nodeId)`）。
- I Desktop layout parity：worker 提交 `ec9b056e`，合并提交 `b49f4b9e`。桌面 shell/header toolbar/sidebar 两层 wrapper（`ua-cards-sidebar-header` + `ua-cards-sidebar-body`）/warning/loading/empty 状态对齐 UA 桌面。

合并冲突处理：G 与 I 唯一重叠文件 `CardsSidebar.tsx`。G 是 5 处局部接线（import `CardsTourReference`、`onTourReveal` prop、`revealFromTour` callback、4 个 CardsLearnPanel 的 `onReveal` 改 `revealFromTour`），I 是加两层 wrapper + 整体重缩进。以 I 干净版为基底精确施加 G 的 8 处编辑求并集，diff 核验「解法 vs I 版」恰等于 G 的改动集，不多不少。

第二轮收口验证（合并后 main）：

- `npm test -- ua-cards`：54 个测试文件、222 个用例全部通过。
- `npm run build`：通过，仅既有 ESLint warning。
- 部署 :3000 后真实 Chromium 症状级冒烟（dogfood 项目 `971fb8c1`，19MB 真实 map 布局）：完整 Cards dashboard 渲染，`ua-cards-sidebar-header`(h48,y146) 与 `ua-cards-sidebar-body`(h726,y194) 垂直堆叠不重叠，header toolbar / persona / 三类 source 模式 / detail-level / command·filter·export·path·theme / search 全在，graph 画布出 layer cards，onboarding tour 弹窗正常，console error 0。
- 数据依赖发现：Cards structural 视图依赖预生成 map 布局；无布局的样例（zod/fastapi/redis-empty）渲染 slice I 的「Cards Graph 尚未准备好」empty 态（含一次缺失资源 404，属数据缺布局而非代码回归）。此依赖正是第三轮 Native CodeGraph source 的根因动因。

## Explorer 第二轮结论

第二轮只读 explorer 已完成 UA 源码对照，核心结论：

- 当前最大的桌面 parity 缺口是结构图仍未使用 UA 原生 `CodeGraph`；当前 Cards 结构视图主要来自 Map GeoJSON 派生模型。
- 在 native CodeGraph 未成为结构图 source 之前，继续补 structural tour、path、search、source viewer、performance cache 都只能停在适配层，容易形成第二套行为。
- 知识图和领域图已经有 optional native source；结构图也应补齐同等级 native source，Map GeoJSON 只作为布局/兼容 fallback。
- 移动端继续排除，不计入本轮 parity 缺口。

因此第三轮 P0 候选应调整为：`CodeGraph source endpoint + frontend fetch/adapter + structural graph source switch`。当前第二轮已启动的 G/H/I/J 继续推进，但合并时要避免把 structural 合成逻辑做成长期根基。

## 第二轮异常与处理

第二轮启动后发现 worker 误把部分 patch 写入主 worktree：

- Tour worker：误写 task 文档目录 `agentic/tasks/202606192324-ua-cards-tour-source-aware-desktop/`。
- Performance worker：误写 task 文档目录、`cardsPerformanceBudget.ts` 以及若干 performance helper 接线文件。
- Layout worker 曾误写 task 文档目录，但已自行复制到正确 worktree 并删除主 worktree 残留。
- Path worker确认没有写入主 worktree。

处理结果：

- 已将 Tour task 文档复制到 `../code-scalpel-feat-ua-cards-tour-source-aware-desktop`。
- 已将 Performance patch 与 task 文档复制到 `../code-scalpel-feat-ua-cards-performance-budget`。
- 已从主 worktree 清理上述误写内容；主 worktree 只保留总控文档更新和 4 个既有无关脏文件。

## 风险点

- `CardsGraphView.tsx` 是状态编排中枢，多个 worker 若同时改会产生冲突。优先让 worker 修改 helper / panel / menu，再由主线做少量接线。
- 当前 Knowledge 点击用 `focusProjectNode(nodeId)`，对 native Knowledge 节点是否等价于“选择该 source 节点”需要合并时重点确认。
- 当前导出 SVG/PNG 依赖外层 `useReactFlow()`，Knowledge canvas 内层 provider 时容易导出错误 source。C 切片必须修成显式 current source payload。
- 搜索和命令的结果必须可 reveal 到正确图源；不能只返回 node id，否则 domain/knowledge/structural 的导航语义会混淆。

## 第三轮收口（Native CodeGraph source）

- 实施：opus subagent 在 `feat/ua-cards-native-codegraph-source` worktree 纵切 S1-S4。worker 提交 `d7296af9`(S1 后端 endpoint)/`7710f6bf`(S2+S3 前端)/`3b0cfbd6`(S4 文档)，合并提交 `5fdc6759`。
- 核心架构决策（主持已 review 认可）：**synthetic-GeoJSON 桥接**。adapter 不另写结构 builder，而是把校验后的 CodeGraph 投射成 properties-only 的 MapGeoJSON，喂给唯一 canonical `buildUaCardsModel`。亲验 `cardsModel.ts` 零 `geometry`/`coordinates` 引用、kind 分支（district/building/symbol/relEdge）与 adapter 投射精确对齐 → native 与 GeoJSON 两路产出同型 `CardsGraphModel`，对等 by construction，**非兼容垫片**。
- 后端 `GET /graph/code` 与 domain/knowledge 同级、复用 auth/cache/`GetProjectKnowledgeFacts`、零新表零 migration、producer 不可用返 204。
- 验证（合并后 main）：`go test ./pkg/api/graph -run CardsUaCode` ok；前端 `npm test -- ua-cards` 57 文件 236 用例全绿；`npm run build` 通过。
- **live payoff 验收（部署 server+frontend 到 :3000 真实 Chromium）**：新 `/graph/code` 对全部样例返数据（dogfood 2000 节点/1416 边、zod 2000 节点/1365 边、fastapi 2000 节点、redis 2000 节点）。**zod（此前因无 map 布局显示"尚未准备好"）现 `SIDEBAR_READY=true`，经 native CodeGraph 渲染完整结构图 dashboard，`statusPanelText=null`，console error 0**；dogfood 走 native-first 无回归（SIDEBAR_READY=true、console 0）。结构图不再依赖预生成 map 布局——R3 根因目标达成。节点上限 2000（perf budget），超限经 WarningBanner 暴露 diagnostics。
- follow-up（cosmetic、不阻塞）：把 builder 输入类型从 `MapGeoJSON` 改名为中性的结构输入类型，消除"构造假 GeoJSON"的阅读困惑。

## 剩余 UA parity backlog（基于 UA 源码 delta，按重量级+优先级）

只读 Explore 把 UA 桌面 24 功能域对照本项目实现，结论：规划内 parity 主体已走完，无大件结构缺口；剩余为细粒度尾巴。多个域我们更深（3 级导航/source-aware/Command Palette/Reading Trail/native sources）。

- **P1 小件·数据就绪·即可做**：
  - M2 知识节点 `content` 原始预览块（截断 1500 字 + Show More）—— `cardsKnowledgeGraph.ts:24` 已有 `content` 字段未渲染，~20 行，无依赖。
  - X2 LayerLegend 全部层可滚动 —— 去掉 `CardsLayerLegend.tsx` 的 `slice(0,3)` 改滚动容器，~5-10 行。
  - G2 `showFunctionsInClassView` Fn 子开关（symbol 视图隐藏 function 节点中间态）—— 小 UI + 1 state，filter 已有 symbol 路径。
- **P2 中件·真实 UX 价值**：
  - N2 领域节点 entities/businessRules/crossDomainInteractions 拆独立列表 + flow steps 可点击卡片 —— `cardsDomainInfo.ts:127-131` 已取数组但 `join` 成单行丢分项，需保留结构 + 面板按 UA `DomainNodeDetails` 渲染 + flow step onReveal 联动。
- **P3 小件 UI·原卡数据管道·R3 顺带解锁**：
  - L2 结构节点 `languageNotes` 可折叠块（UI ~30 行）/ L3 结构节点 `tags` chips（UI ~15 行）。原卡在 map GeoJSON 不输出这两字段；**R3 的 native CodeGraph node 合同已带 `tags`+`languageNotes`**，扩展 `cardsUaCodeAdapter` 透传进 properties 即可在 native 路径解锁。
- **P4 大件但纯翻译·低风险·可延后**：
  - W2 i18n 补 `ja/ko/ru/zh-TW` 四 locale —— `locales.ts` 基础设施就绪，4 locale × 150+ key，纯翻译工时；zh+en 已覆盖主受众，优先级最低。

## 第四轮收口（P1+P3 细粒度尾巴，3 切片并行）

3 个 sonnet subagent 在独立 worktree 并行实施，文件不重叠切分，**合并零冲突**：

- 切片 β（task `202606200414-ua-cards-knowledge-content-legend`）：M2 知识节点 content 原始预览（截断 1500 + Show More）+ X2 LayerLegend 全层滚动（去 `slice(0,3)`）。worker `97fff66e` → 合并 `138a4335`。
- 切片 α（task `202606200414-ua-cards-structural-node-meta`）：L2 结构节点 languageNotes 可折叠 + L3 tags chips，借 R3 native CodeGraph node 合同字段透传（adapter→`CardsSymbol`→`CardsSelectionInfoPanel`）。worker `8fc54201` → 合并 `2f7d07ef`。
- 切片 γ（task `202606200414-ua-cards-fn-subtoggle`）：G2 Fn 子开关（symbol 视图隐藏 function 节点，过滤放 `CardsGraphView` baseNodes useMemo，不碰 `buildUaCardsModel`）。worker `1ddbcac9` → 合并 `f77ec664`。

并行无冲突的关键：file ownership 切分（α 独占 cardsModel.ts/adapter/SelectionInfoPanel；β 独占 KnowledgeInfoPanel/LayerLegend；γ 独占 cardsDetailLevel/DetailLevelToggle/CardsHeader/CardsGraphView），共享文件 `locales.ts`（α=panel/β=knowledgePanel/γ=detailLevel 三不同段）与 `cards.module.css`（不同区段）git 全自动合并。

验证（合并后 main）：`npm test -- ua-cards` 58 文件 259 用例全绿；`npm run build` 通过。
live 验收（部署 frontend 到 :3000 真实 Chromium）：G2 Fn 子开关切到 symbol 级正确出现（text="Fn"，title="已显示 Function / Method 符号节点，点击隐藏"）；X2 legend 如实渲染全部层（dogfood/zod 当前 native 模型只有 1 层，legend 头部即 "1 层"，渲染正确）；console error 全程 0，无回归。

**本轮后剩余 backlog**：仅 N2（领域节点分项列表 + flow 可点击，中件）+ W2（i18n 四 locale，纯翻译，最低优）。规划内桌面功能对标已基本完成。

## R3 native 结构图新发现（高优 follow-up，本轮 live 验收照出）

native `/graph/code` 后端**已返回 193 个 per-package 层 + 节点 `codeMeta.communityId`（224 社区）+ 全部节点带 tags/languageNotes**，数据完整。但前端 `cardsUaCodeAdapter.projectCodeGraphToGeoJSON` 投射 synthetic GeoJSON 时**丢掉了 layer/community 信息**（districtFeature 只带 packageId/name/fileCount，无 communityId），导致 `buildUaCardsModel` 无社区分组、结构图**塌成 1 个 "Project Support" 单层**（dogfood/zod 实测）。

影响：对有 map 布局的项目（如 dogfood，原 GeoJSON 多层），native-first 后层级导航**变扁平 = 功能退化**，踩"对等才 cutover/不丢功能"铁律。修复方向（focused，数据已具备）：adapter 把 `codeMeta.communityId`（或后端 `layers[]`）透传进 synthetic feature properties，让 `buildUaCardsModel` 形成 per-package/per-community 层。**优先级高于 N2/W2**。

附：α 的 L2/L3（languageNotes/tags）数据已确认在 native 全部节点上存在，plumbing 活跃可见（非休眠）。

## native 层级塌平：根因修复（修正了上面的初判）

上面的初判（"adapter 丢 communityId"）**经深挖被证伪**。真根因有两层，靠 live 真数据逐层钉死：

1. 前端 `cardsModel.ts` 的 `layerIdForPackage` **硬编码 code-scalpel 自己的目录名**（`pkg`/`web`/`internal`/`cmd`…），别的项目一律 fallback `'Project Support'` → 任意项目塌 1 层。改为**通用 `parts[0]` 顶层段分组**，连根删硬编码（task `202606200414-cards-native-layer-grouping`，commit `d8366277`/`f1481e9c`）。
2. 但通用化后 live 暴露第二层：**native `/graph/code` 吐的 packageId 是生 import id**（`pkg:github.com/org/repo/pkg/agent`、stdlib `pkg:go/ast`），`parts[0]` 得垃圾（dogfood 39 层、zod 136 层）；而 GeoJSON 路是干净相对路径（`cmd/cli`）。修：后端 `code_graph_builder.go` 把 packageId **规范化为相对路径**（取成员文件 `path.Dir(normalizeSemanticPath(filePath))`，与 GeoJSON 同套 `/source/` 约定；无文件的包归一个 **"External"** 层）；前端 adapter `districtFeature` 改用规范化 `meta.packageId` 分组。**不动 node.ID**（边靠它）。task `202606200414-code-graph-package-path`，commit `69c90eae`/`fb849b52`/`bfc5d168`。

live 验收（部署 server+frontend 到 :3000）：
- **dogfood（Go）完美**：10 个干净真实层 `Pkg(371)/Internal(86)/Cmd(12)/Tests(8)/Agentic/Deployments/Docs/Proto/Scripts/External`，console 0，通用算法零硬编码精准还原结构。
- **zod（TS）136→2**：主层名 ".."（345 文件）+ External。已是坏输入下的最优。

验证：`go test ./pkg/api/graph -run CardsUaCode` ok（含新 normalize 单测）；`npm test -- ua-cards` 261/58 全绿；`npm run build` 通过。

### 新 follow-up（独立上游任务）：zod/TS 包归属错乱

zod 的 ".." 层根因在**上游 TS worker**：345 个文件**全被分到同一个 package**，且该 package 指向 `../../../opt/worker-ts/node_modules/typescript/lib`（连 TS 编译器自身 lib 文件都混进了 zod 文件集）。包归属在进 CodeGraph builder 前就坏了，**层级 fix 无法修**。属 TS 分析子系统的数据质量问题，需单独立项（与本 parity 任务解耦）。

## native 质量打磨进度小结（"对等才 cutover" 维度）

native-first 的功能 cutover 已完成，质量对账逐层进行中：① 前端 layer 硬编码 ✅修 ② 后端 packageId 生格式 ✅修（Go 完美）③ TS 包归属错乱 ⏳上游 follow-up。

## 第五轮（功能 backlog 收尾）

- **N2 领域节点详情分项列表 + flow 可点击**（task `202606201057-ua-cards-domain-node-detail-lists`，worker `2466e320` → 合并 `011e63e1`）：`cardsDomainInfo.ts` 保留 entities/businessRules/crossDomainInteractions 数组结构（不再 join 单串）+ 结构化 flow steps；`CardsDomainInfoPanel` 渲染独立列表 + 有序可点击 step 卡片（onReveal 到实现节点）。单测 11/11 + 全量 426/426。
- **改名：结构 builder 输入扶正为中性 IR**（task `202606201057-ua-cards-structural-input-rename`，worker `ee5df110`，refactor）：`buildUaCardsModel` 输入 `MapGeoJSON` → 中性 `CardsStructuralInput`（geometry 可选、properties 可空以兼容地图路赋值）；native adapter 去掉伪造的 dummy `geometry:[0,0]` 与 `type:'Feature'`/`'FeatureCollection'`；**cards→map 类型依赖彻底解除**。保形硬证据：**261 既有用例零测试改动全绿 + tsc 0 新错**（行为未变）。把"妥协"扶正成"好设计"，cosmetic 债已还。

合并后验证：`npm test -- ua-cards` 58 文件 268 用例全绿；`npm run build` 通过。
live 验收（部署 frontend）：dogfood structural 仍 10 干净层、sidebar 渲染、console 0 —— **改名零回归（中性 IR 保形成立）**；domain 视图渲染正常（107 节点 + cross-domain 边、console 0、无回归），N2 详情面板逻辑由单测覆盖（深层导航未用 harness 点到，非缺陷）。

**进行中**：W2 i18n 补 ja/ko/ru/zh-TW 四 locale（sonnet 翻译中，TS build 兜底完整性）。

## 功能对标收口状态

规划内 UA 桌面**功能面对标实质收口**：R1-R5 + native 层级根因修复全部 land。剩余仅：① W2 i18n（进行中，翻译）② zod/TS 包归属（上游、主动延后）③ native 质量持续对账（目前无新已知缺口）。功能层面"还差哪些功能"已基本清零。

## W2 i18n 收口（功能 backlog 最后一项）

task `202606201057-ua-cards-i18n-locales`。补 ja/ko/ru/zh-TW 四个完整 locale + 6 路语言下拉。
- 4 个并行 sonnet subagent 各产出 `locales.<code>.ts`（~685 行/全 key），主持拼装：`locales.ts` 接线（CardsLocaleCode 6 路 + getCardsLocale + CARDS_LOCALE_OPTIONS）+ 新 `CardsLanguageMenu` 下拉（复用 themeMenu 模式）+ CardsHeader 接入。
- 异常：首轮单 agent 翻译**卡死在嵌套 spawn**（磁盘采样 + transcript 12 分钟静默确诊后 TaskStop）；改 4 并行解决。期间撞用量上限但文件已写出、限额已解，直接拼装未重译。
- 验证：`tsc --noEmit` 完整性门禁零错误（4 语言 key 全齐）；`npm run build` + `npm test -- ua-cards` 268 全绿；真翻译抽查 4 语言均真译；live 部署 :3000 语言下拉 6 选项、切日語 UI 真变、console 0。

**至此规划内 UA 桌面功能面对标全部清零。** 仅余主动延后项（zod/TS 包归属上游任务）+ native 质量持续对账。

## native 质量对账（第二阶段：函数饿死根因 + TS 包归属）

task `202606201505-native-codegraph-projection` + `202606201505-ts-package-ownership`。只读审计照出 native 结构图**几乎无函数/零方法/零调用**（dogfood 实测 36 函数/0 方法/0 CALLS），是"空心类型骨架"。

**根因（钉死）**：`/graph/code` 复用了 KnowledgeGraph 的取数（type-biased `ORDER BY typeOrder ASC LIMIT 2000`，三视图共用），类型定义在函数前填满 2000 上限。这是 R3 native"靠拼装现成零件"的第三个继承错误假设（前两个：硬编码分层、GeoJSON 形状耦合）。

**方案评审**：先做方案 → 发 Codex 评审 → 两轮 rebuttal 收敛。Codex 戳破"fetch 完整+render budget"是规模炸弹（前端建全量模型）、GeoJSON 是投影非 dump、IMPORTS 不会自然出现、degree 兜底naive；我 push 的"先地基后 lazy-load"被采纳。收敛定案 = **Code Display Projection 读模型**（详见 task 03-design）。

**实施（AFK 7-goal，opus 纵切 + 主持编排验收）**：
- **Track 1 TS 包归属**（`5c23ef30`）：根因在 Node worker `worker-ts/index.ts`（单一扁平 package + 编译器 lib 泄漏），按目录归包 + 排除 node_modules，红绿真 worker 测证明。已合并。
- **G3 后端**（`aaa8b2ed`）：新 `CodeDisplayProjectionReader`（6 并行 Cypher，去 typeOrder 偏置、anchored 平权、bounded 采样 by displayDegree、IMPORTS 聚合 package→package、totals/truncated/selectionReason 诊断）+ builder 增强（pkgColors 色 + 真实耦合度量）+ response cache/singleflight/ETag/gzip + 三视图基建分层（不动 Knowledge/Domain）。
- **G4 前端**（`4523533b`）：中性合同新增 `kind:'dependencyEdge'` + adapter 消费色/度量/依赖/诊断 + buildUaCardsModel 画蓝色虚线依赖箭头 + WarningBanner 呈现采样诊断。

**live 验收（精确对等 ground truth）**：dogfood `/graph/code` Function 36→**1629**、Method 0→**2283**、CALLS 0→**1597**、颜色 1→**93**（全部与 GeoJSON 精确相等）、dependencyEdges **325**、symbol 6284 全返 truncated=false；前端渲染 console 0、多色。**函数饿死根因根本解决，"空心骨架"成完整代码结构图。**

**Track 1 live 限制**：zod 经 seed（固定老 worker facts）、analyze API language enum 不含 typescript，无法 live 重分析 zod 体现 Track1（工具链限制，非缺陷）；fix 由红绿真 worker 测证明。独立 follow-up：analyze API 补 typescript。
