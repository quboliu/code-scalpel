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
