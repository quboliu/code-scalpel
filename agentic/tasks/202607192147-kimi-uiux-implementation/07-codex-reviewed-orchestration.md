# 07 Codex 审计裁决与并行实施编排

- **task-id**：202607192147-kimi-uiux-implementation
- **集成分支**：`feat/202607192147-kimi-uiux-implementation`
- **冻结 main**：`1e61a82a0959e99349fcc75ad23395fdf8ce41a6`
- **输入**：Kimi `06-kimi-implementation-plan.md`、权威评审主文档与当前源码
- **结论**：Kimi 共识计划经修正后通过；实施不沿用该长 session，也不按单 worktree 串行执行。

## 1. 独立审计结果

- 源码 `src/app/**/page.tsx`：41。
- Kimi 映射中的 P：41，`missing=[]`、`extra=[]`。
- D：5；E：11；总表语义覆盖 57/57。
- 批次行：63，唯一 ID：63，无重复。
- T1—T9 批次数：7/6/3/5/6/8/10/11/7，算术闭合。
- placeholder 扫描通过；当前工作树仍只有任务目录，产品代码零改动。

Kimi 共识 session `session_e6be361a-d143-4d43-82d6-01e680c7b208` 已 exit 0 并永久封存。该 session 读取了本任务 `commands.md`/prompt，并列出旧任务目录文件名，超出 prompt 的最窄读取意图；未读父目录/其他仓库，未写越界文件。后续 prompt 不再给整份旧任务目录，只给必要摘录和直接源码。

## 2. Codex 最终裁决

| 项 | 裁决 |
|---|---|
| G1 P29 #7 | 接受补登，归 Ops lane 的 hooks 批次。 |
| G2 P10 #10 | 接受补登，归 Workspaces lane 的 cards 图谱批次。 |
| G3 P12 #4 | 接受补登，但删除延后至 Workspaces lane 最后；删除前重新取得 import/reference 证据，不能按目录猜测。 |
| G4 P14 #6 | 接受补登，归 Content lane 的 diagram detail 批次。 |
| G5 ErrorBoundary→P27 | **实施**，归 Workspaces/Studio 批次；复用既有 `src/components/common/ErrorBoundary.tsx`，增加视图级恢复测试，不引入新 SDK。 |
| ResponsivePaneDrawer | 前移到共享底座 Chrome 批次，后续 lane 只消费。 |
| PaneRailChrome | 前移到共享底座 Chrome 批次，P07/P16/P27 只迁移消费。 |
| SearchInput | 前移到共享底座 Chrome 批次，Tack 与 Content lane 只消费。 |
| CodeBlock/`--code-bg` | 前移到共享底座 Chrome 批次，避免 Workspaces 与全局 CSS 分属不同 owner。 |
| `--topbar-h` | 由共享底座 Chrome 批次定义，Content lane 只迁移消费者。 |
| P10 #7 双重归属 | 只由 Workspaces 的 loading 批次实现；cards/explorer/map 批次不得重做。 |
| P40 #6 | 按真实文件落点归 Ops 的 agent page 批次。 |

测试补强裁决：T1-B 必须新增 account 危险操作测试；T1-C 的 revision/cancel 确认必须有定向测试；T3-C 的 loading/error/retry 必须有组件测试。不能以“规格未定名测试”作为免测理由。

## 3. Session 与资源纪律

1. 同时活跃 Kimi session **硬上限 3**，默认 1—2；只有文件完全互斥且主机有余量时开第 3 个。
2. 一个实施 session 只接一个 packet；packet 原则上等于一个原子批次，最多合并两个同目录、同 owner、总生产文件不超过 12 个的相邻批次。
3. 新 packet 使用新 session；只有同一 packet 的纠偏才续接其 exact `-S session_id`。packet 通过后立即封存。
4. prompt 只嵌入对应评审条目、当前源码白名单、已有共享契约和测试落点；禁止重新读取完整 403 KB 评审文档或其他 lane 历史。
5. Kimi 不运行 Git、lint、typecheck、Vitest、Playwright、ST、build、Docker 或服务。Codex 串行执行 CPU 重任务并把失败证据退回对应 session。
6. 任一 Kimi 写入前，worktree 必须同时通过：路径、active branch、integration base、main/origin-main sentinel、clean/scope guard。

## 4. 第一阶段：共享底座 worktrees

基线任务文档先在集成分支 commit/push。随后从该 commit 建立以下 worktree；同时运行数量由主机负载决定，最多 3。

| Worktree | 子分支 | 独占写入范围 | 实施 packet |
|---|---|---|---|
| `code-scalpel-wt-uiux-foundation-state` | `feat/202607192147-kimi-uiux-foundation-state` | `hf/ErrorState.tsx`、`hf/ConfirmDialog.tsx`、`lib/use-reduced-motion.ts`、`tack/Pill.tsx`、`viz/Donut.tsx`及定向测试 | F-STATE：T1-A + 补强共享契约测试 |
| `code-scalpel-wt-uiux-foundation-chrome` | `feat/202607192147-kimi-uiux-foundation-chrome` | `hf/{ResponsivePaneDrawer,PaneRailChrome,SearchInput,SelectionActionBar,CodeBlock}.tsx`、`globals.css` 的 `--code-*`/`--topbar-h` 与全局兼容 token、定向测试 | F-CHROME：全部跨 lane canonical owner；不得迁移页面消费者 |
| `code-scalpel-wt-uiux-foundation-global` | `feat/202607192147-kimi-uiux-foundation-global` | `next.config.js`、P18、D1—D3、相关 e2e/unit、当批 message keys | F-GLOBAL-1：T2-A/T2-B；F-GLOBAL-2：T2-C/T2-D/T2-E（两个新 session，顺序执行） |

共享底座每个 packet 由 Codex 独立 review、定向测试、lint/typecheck 后 commit。合入方式：子分支 rebase 到最新集成分支，再在集成 worktree `git merge --ff-only <lane>`；每次合入后 push 集成分支。三条底座全部合入并通过 `npm run check` 后，才创建领域 lane。

## 5. 第二阶段：A/B/C 领域 lanes

### Lane A — Content

- worktree：`code-scalpel-wt-uiux-a-content`
- branch：`feat/202607192147-kimi-uiux-lane-a-content`
- 负责：P01—P06、P13—P25 中的门面/认证/account/codeset 列表/diagram sets/doc collections/market/paradigms，以及 P16/P20 阅读体验。
- 主要批次：T1-B；T1-C 中 P13/P20；T4-A/B/C；T7-J；T8-B—K；T9-A/B。
- 独占目录/文件族：`components/home/**`、`components/auth/**`、`components/paradigms/**`、`components/market/**`、`modules/{diagram-sets,doc-collections,paradigms}/**`、公开认证页、account、codesets 列表及其 `_components`、doc/market/paradigm route 页面。

### Lane B — Workspaces

- worktree：`code-scalpel-wt-uiux-b-workspaces`
- branch：`feat/202607192147-kimi-uiux-lane-b-workspaces`
- 负责：P07—P12、P27、D4/D5，以及 Codeset 详情、artifact/run/files/graph/Space/Studio。
- 主要批次：T1-C 中 P08/P11；T3-A/B/C；T5-B—F；T7-B—I；G5。
- 独占目录/文件族：`app/(dashboard)/codesets/[id]/**`、`components/{codeset-workspace,file-browser,studio}/**`、`lib/studio/**`、图谱视图及 Studio 相关测试/ST。
- 特例 owner：`src/components/doc-collection/markdown-scroll-sync.ts` 归 B；A 不得写该文件。

### Lane C — Ops

- worktree：`code-scalpel-wt-uiux-c-ops`
- branch：`feat/202607192147-kimi-uiux-lane-c-ops`
- 负责：P26、P28—P41，Tack、Tasks、监控、P30 403 阶段 1、skills/workflows redirect。
- 主要批次：T1-D—G；T2-F；T4-D/E；T6-A—H；T9-C—G。
- 独占目录/文件族：`app/(dashboard)/tack/**`、`app/(dashboard)/tasks/**`、`components/{tack,tasks}/**`、`lib/tasks/**`、`api/types/observability.ts`、`viz/{StatTile,StatusStrip}.tsx`、skills/workflows redirect 与 Ops 测试。
- 共享底座已经拥有 `tack/Pill.tsx` 与 `viz/Donut.tsx`；C 只能消费，不能另改。

## 6. 全局文件 owner 与冲突规避

以下文件/目录只允许在集成 owner 中修改，A/B/C lane 均只读：

- `messages/{en,zh,ja,ko,ru,zh-TW}.json`
- `src/app/globals.css`
- `src/components/hf/**`
- `next.config.js`
- `src/app/not-found.tsx`、`src/app/global-error.tsx`、`src/app/(dashboard)/error.tsx`
- `src/platform/modules/disabled-module-notice.tsx` 与 `/module-disabled` 页面
- `package*.json`、Docker/Compose、Git hooks、部署文件

领域 lane 如需新增文案 key，只能追加自己的唯一请求清单：

- `requests/lane-a-i18n.md`
- `requests/lane-b-i18n.md`
- `requests/lane-c-i18n.md`

三 lane 合入后，用一个新的短 session 在独立 i18n worktree 中读取三份清单和实际调用点，只编辑六个 message 文件；Codex 验证 key 集合、六语言完整性和无死 key 后合入。CSS/全局类如需删除兼容别名，同样由集成 cleanup packet 在全部消费者迁移后统一处理。

## 7. Git 合入协议

1. Kimi 永不执行 Git。
2. Codex 在 lane worktree 审计 scope、运行定向门禁、确认症状后才 commit/push 子分支。
3. commit footer 必须包含：
   - `Task-Id: 202607192147-kimi-uiux-implementation`
   - `Co-Authored-By: Kimi K3 <noreply@moonshot.cn>`
4. 合入前在子 worktree：`git rebase feat/202607192147-kimi-uiux-implementation`。
5. 集成 worktree：`git merge --ff-only <子分支>`；若不能 fast-forward，停止并取得冲突证据，不改用随意 merge 或 force push。
6. 每次合入后确认 `main`/`origin/main` 仍为冻结 hash，再 push 集成分支。
7. worktree 和子分支保留至最终部署验收完成，不提前删除，便于追溯与回滚。

## 8. 验收与 cutover

各 lane 合入后先完成全局 i18n/CSS cleanup，再跑完整 gate、Studio smoke/full、41 route + D/E 真实浏览器矩阵。所有门禁通过后才构建 task-tag 候选镜像，在 `3108` 预部署验证；随后给旧 image ID 创建固定 rollback tag，只替换 Compose `frontend` service，并验证 `:3000`、`:8000`、容器 restart/log 与关键用户路径。
