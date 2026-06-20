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

## 风险点

- `CardsGraphView.tsx` 是状态编排中枢，多个 worker 若同时改会产生冲突。优先让 worker 修改 helper / panel / menu，再由主线做少量接线。
- 当前 Knowledge 点击用 `focusProjectNode(nodeId)`，对 native Knowledge 节点是否等价于“选择该 source 节点”需要合并时重点确认。
- 当前导出 SVG/PNG 依赖外层 `useReactFlow()`，Knowledge canvas 内层 provider 时容易导出错误 source。C 切片必须修成显式 current source payload。
- 搜索和命令的结果必须可 reveal 到正确图源；不能只返回 node id，否则 domain/knowledge/structural 的导航语义会混淆。
