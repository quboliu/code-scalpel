# 06 Kimi 实施计划：全页面 UI/UX 升级（共识门交付，未实施）

- **task-id**：202607192147-kimi-uiux-implementation
- **作者**：Kimi Code K3（共识门第一轮，仅写本计划，未改任何产品代码/测试/配置）
- **专用分支**：`feat/202607192147-kimi-uiux-implementation`
- **冻结 main 基线**：`1e61a82a0959e99349fcc75ad23395fdf8ce41a6`
- **权威规格**：`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`（下称「评审」）
- **状态**：等待 Codex 审计与逐批授权；本文件不含工期承诺，仅为批次/文件/依赖/风险的对账基线

---

## 1. 范围确认与算术

### 1.1 集合计数（与评审 §3 覆盖矩阵逐行核对一致）

| 集合 | 数量 | 构成 | 证据 |
|---|---|---|---|
| P（route template） | **41** | 38 完整 UI + 3 redirect-only（P06 服务端 307、P26 服务端 307、P35 当前客户端 redirect） | `src/app/**/page.tsx` 实数 41 个，与评审 §3 表 41 行一一对应 |
| D（特殊 UX 表面） | **5** | D1 全局 404、D2 global-error、D3 dashboard error、D4 codeset 详情 loading、D5 graph loading | 评审 §5；`src/app/not-found.tsx`、`global-error.tsx`、`(dashboard)/error.tsx`、`(dashboard)/codesets/[id]/loading.tsx`、`(dashboard)/codesets/[id]/graph/loading.tsx` 均存在 |
| E（兼容导航/重写规则） | **11** | E1 trailing-slash、E2—E8 config redirects、E9/E10 drawio rewrites、E11 middleware 模块门 | 评审 §5.5；`next.config.js:26,64—110`、`src/middleware.ts:55—72` |
| **合计** | **57** | 41 + 5 + 11 | 每项 ≥1 个实施批次（§1.3 映射总表） |

实施条目粒度：41 个 P 章节共 291 个编号行（其中测试落点行 13：P26 #2、P27 #12、P31 #9、P32 #9、P33 #7、P34 #7、P35 #2、P36 #8、P37 #7、P38 #7、P39 #7、P40 #7、P41 #7；纯后端登记不实施行 3：P04 #8、P20 #7、P32 #7），D 系 25 行，E 系 11 行。T1—T9 切片定义以评审 §6.5 为准，优先级 T1/T2=P0、T3—T7=P1、T8/T9=P2。

### 1.2 T1—T9 范围确认

| 切片 | 评审 §6.5 原文范围 | 本计划批次 | 批次号 |
|---|---|---|---|
| T1（P0）状态诚实与危险操作根修 | 共享根修 5 件 + P04/P08/P11/P13/P20/P29/P31/P33/P34/P36/P37/P38/P39/P40/P41 指定条目 | 7 | T1-A…T1-G |
| T2（P0）安全与兼容导航 | P30 #8、P18 全项、D1—D3 全项、P26/P35 契约测试、E1—E11 验收 | 6 | T2-A…T2-F |
| T3（P1）加载壳同构 | D4、D5、P07 #2、P09 #1、P10 #7 | 3 | T3-A…T3-C |
| T4（P1）深链与选择交接 | selection-handoff/map-with-concurrency/{signal} + P24、P25、P33 #2、P38 #1/#4、P15 #3 | 5 | T4-A…T4-E |
| T5（P1）Studio 与 Space（ST 门禁） | PaneRailChrome/CodeBlock 根修 + P27 全部 13 项、P12 指定项、P07 #5 | 6 | T5-A…T5-F |
| T6（P1）Tack 台账完成面 | P28、P29 #3—#6、P30 #1—#7/#9—#11、P31 #2—#7、P32、P33 #3—#6、P34 #2—#6、P35 #1 | 8 | T6-A…T6-H |
| T7（P1）图谱与代码工作区 | CodeBlock/PaneRailChrome + P10、P07、P09、P08、P11、P14 指定条目 | 10 | T7-A…T7-J |
| T8（P2）门面与列表体验 | AuthCard/SearchInput/SelectionActionBar/homeTokens + P01—P06、P13、P15、P17、P19、P21—P23 | 11 | T8-A…T8-K |
| T9（P2）阅读与监控打磨 | P16、P20、P36、P37、P38、P39、P40、P41 指定条目 | 7 | T9-A…T9-G |
| **合计** | | **63** | |

### 1.3 P/D/E → 批次映射总表（57 项，无遗漏；条目级归属）

> 记号：`全` = 该页实施表全部编号行；`#n` = 实施表行号；`测` = 该页测试落点行；`登记` = 后端请求登记行（不实施，见 §6）。

| 项 | 批次（条目） | 项 | 批次（条目） |
|---|---|---|---|
| P01 `/` | T8-B（全 #1—#8） | P22 `/paradigms/diagram` | T8-J（#1/#2/#3/#5/#6）、T8-K（#4） |
| P02 `/login` | T8-C（全 #1—#7）；B11 登记不实施 | P23 `/paradigms/document` | T8-J（#3/#4/#5/#6）、T8-K（#1/#2） |
| P03 `/register` | T8-C（全 #1—#7） | P24 `/paradigms/draft` | T4-B（全 #1—#6）；B6 v2 登记 |
| P04 `/account` | T1-B（#1/#2）、T8-D（#3—#7）；#8=B10 登记不实施 | P25 `/paradigms/fuse` | T4-C（全 #1—#6）；B6 v2 登记 |
| P05 `/codesets` | T8-E（全 #1—#10）；page.tsx 另被 T4-B 触及（P24 #2/#5 发送端 `from`/`selection_key`） | P26 `/skills` | T2-A（#1 注释 + #2 e2e 断言） |
| P06 `/codesets/new` | T8-E（#1 注释 + #2 联动验收） | P27 `/studio` | T5-B（#1/#2/#5/#9/#10/#11）、T5-C（#3/#4/#6/#7/#8/#13）、#12 测试/ST 纪律随 T5-B/C/D |
| P07 `/codesets/[id]` | T3-A（#2）、T5-E（#5）、T7-G（#1/#3/#4/#6/#7/#8） | P28 `/tack` | T6-A（全 #1—#6） |
| P08 `/codesets/[id]/artifacts/[artifactId]` | T1-C（#2）、T7-B（#1/#3—#8） | P29 `/tack/hooks` | T1-D（#1/#2）、T6-B（#3—#7，**#7 补登**，见 §4.3-G1） |
| P09 `/codesets/[id]/files` | T3-C（#1）、T7-H（#2/#3/#4/#7/#8）、T7-I（#5/#6） | P30 `/tack/llm` | T2-F（#8 阶段 1）、T6-C（#1—#7/#9—#11）；#8 阶段 3 = B1 阻塞单列（§6） |
| P10 `/codesets/[id]/graph` | T3-B（#7 canonical）、T7-D（#1/#2/#8/#9-Explorer）、T7-E（#3/#5/#9-map）、T7-F（#4/#6/#9-cards + **#10 补登**，见 §4.3-G2） | P31 `/tack/memory` | T1-A（#8=Pill 共享修复）、T1-D（#1）、T6-D（#2—#7 + #9 测） |
| P11 `/codesets/[id]/runs/[runId]` | T1-C（#2）、T7-C（#1/#3—#7）；B3 v2 登记 | P32 `/tack/models` | T6-E（全 #1—#9）；#7=B12 登记 |
| P12 `/codesets/[id]/space` | T5-D（#1/#2/#3/#5/#6）、T5-F（**#4 补登**，见 §4.3-G3） | P33 `/tack/skills` | T1-D（#1）、T4-D（#2）、T6-F（#3—#6 + #7 测） |
| P13 `/diagram-sets` | T1-C（#2，**§6.6 漏标 T1**，见 §4.3-D1）、T8-F（#1/#3—#7） | P34 `/tack/tools` | T1-D（#1）、T6-G（#2—#6 + #7 测） |
| P14 `/diagram-sets/[id]` | T7-J（#1—#7，**#6 补登**，见 §4.3-G4） | P35 `/tack/workflows` | T6-H（#1 服务端 redirect 化）、T2-A（#2 e2e 断言） |
| P15 `/doc-collections` | T4-E（#3）、T8-G（#1/#2/#4/#5/#6/#7）；page.tsx 另被 T4-B 触及（发送端） | P36 `/tasks` | T1-E（#1/#7 + #8 测建立）、T9-C（#2—#6） |
| P16 `/doc-collections/[documentId]` | T9-A（全 #1—#7） | P37 `/tasks/agent` | T1-F（#4）、T9-C（#1—#3/#5—#8）；P40 #6 v1 落点在本页 → T9-C |
| P17 `/market` | T8-H（全 #1—#7） | P38 `/tasks/all` | T1-F（#6）、T4-E（#1/#4）、T9-D（#2/#3/#5） |
| P18 `/module-disabled` | T2-B（全 #1—#7） | P39 `/tasks/routines` | T1-G（#1/#2）、T9-E（#3—#7）；B9 登记 |
| P19 `/paradigms` | T8-I（全 #1—#6）；B4 v2 登记；list-page.tsx 另被 T4-C 触及（发送端） | P40 `/tasks/routines/[id]` | T1-G（#2）、T9-F（#1/#3/#4/#5/#7）、T9-C（#6 v1，文件在 P37 页）；B7 v2 登记 |
| P20 `/paradigms/[id]` | T1-C（#3，**§6.6 漏标 T1**，见 §4.3-D1）、T9-B（#1/#2/#4/#5/#6）；#7=B13 登记不实施 | P41 `/tasks/services` | T1-F（#1）、T9-G（#2—#7）；B2 登记 |
| P21 `/paradigms/codeset` | T8-J（#1/#2/#4/#5/#6）、T8-K（#3）；space-page.tsx 另被 T4-C 触及（发送端） | D1—D3 | T2-C / T2-D / T2-E（各全项） |
| D4 / D5 | T3-A / T3-B（各全项） | E1—E8 | T2-A（自动断言）+ 预部署真实栈执行（§7） |
| E9 / E10 | 无代码改动（评审定案保持）→ 预部署验收执行（§7） | E11 | T2-B（双态 spec）+ 预部署执行 |

无归属检查：57/57 全部落批；4 个规格漏编条目（P10 #10、P12 #4、P14 #6、P29 #7）已按 §4.3 补登到 T7-F、T5-F、T7-J、T6-B；1 个规格孤立行（§6.3 ErrorBoundary 推广 P27）按 §4.3-G5 挂 T5-C 待 Codex 裁决。

---

## 2. 批次计划（63 批）

### 2.0 全局约定（每批默认继承，仅在有差异时另行列出）

- **护栏**：每批开工前验证 `git branch --show-current` == 专用分支、`main`/`origin/main` == 冻结基线；Kimi 不执行任何 Git/Docker/服务/端口/部署操作。
- **默认停止边界**：白名单外零改动；发现规格与源码冲突、共享件已存在近似实现、或需越出白名单才能修正确时**立即停止并上报**，不做顺手的调用点 workaround。
- **默认完成定义（DoD）**：白名单内改动逐项可指认到评审条目号；新建/修改测试绿；`npm run lint` 与 `npm run typecheck` 通过（由 Codex 执行）；diff scope guard 通过；i18n 纪律（无新增硬编码、无新增内联 `zh ? … : …` 三元）；console 门禁断言（无 hydration/key warning）按批适用。
- **测试体系**：Vitest（`src/__tests__/`，jsdom，`@`→`src` 别名，已核 `vitest.config.ts`）；Playwright e2e 一律 `E2E_BASE_URL` 指向隔离端口，**严禁触碰 `:3000`**（`playwright.config.ts` 无 webServer 块，已核）。
- **波次门禁**（Codex 执行）：每 T 收尾 `npm run check`；P0 波次（T1+T2）收尾、T5 收尾、T7 收尾、P2 波次（T8+T9）收尾跑完整 `npm run gate`；T5 及交付前另加 ST（§5）。

### 2.1 P0 波次 · T1 状态诚实与危险操作（7 批）

| 批次 | 文件白名单 | 行为变化（评审条目） | 测试 | 依赖/风险 |
|---|---|---|---|---|
| **T1-A** 共享根修 | 新建 `src/components/hf/ErrorState.tsx`、`src/components/hf/ConfirmDialog.tsx`、`src/lib/use-reduced-motion.ts`；改 `src/components/tack/Pill.tsx`（aria-pressed）、`src/components/viz/Donut.tsx`（aria-label 汇总化，P28 #6/P31 #8 条目） | 建立 canonical：ErrorState（`title/description/error/onRetry/variant`）、ConfirmDialog（基于既有 `src/components/ui/dialog.tsx` radix，已核存在）、useReducedMotion；Pill 选中态可播报；Donut svg 可访问名含分布 | 新建 `src/__tests__/hf/error-state.test.tsx`、`hf/confirm-dialog.test.tsx`、`tack/pill.test.tsx` | 仅前端；`ui/dialog.tsx` 已核存在。风险：Donut 多消费者（P28/P36/P37/P39/P41）文案回归→用测试钉住 |
| **T1-B** P04 危险操作首用 | `src/app/(dashboard)/account/page.tsx` | #1 手写按钮→`ui/Button`；#2 `logoutAll` 加 ConfirmDialog（当前无确认直接调用，已核 `account/page.tsx:14,55`） | 规格未定名页面测试；以 diff 审查 + typecheck 验收（Codex 裁决是否补 account 页测试） | 依赖 T1-A ConfirmDialog |
| **T1-C** 四页确认/错误迁移 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`（P08 #2）、`.../runs/[runId]/page.tsx`（P11 #2）、`src/modules/diagram-sets/pages/list-page.tsx`（P13 #2）、`src/modules/paradigms/pages/detail-page.tsx`（P20 #3） | P08 createRevision 确认；P11 cancel 确认（retry 免确认）；P13 错误块结构化 + `ui/Button`；P20 Backlinks 错误块带重试 | 随各页既有/后续测试；本批无新建测试文件（条目均为共享件消费） | 依赖 T1-A；注意 P13/P20 在 §6.6 未标 T1（§4.3-D1） |
| **T1-D** Tack 四页错误假象根治 | `src/app/(dashboard)/tack/hooks/page.tsx`（P29 #1/#2）、`.../tack/memory/page.tsx`（P31 #1）、`.../tack/skills/page.tsx`（P33 #1）、`.../tack/tools/page.tsx`（P34 #1） | isError → ErrorState 带重试（不再是假象空态）；P29 #2 行级 pending（`mutation.variables?.id`）+ `ui/Button` | 新建 `src/__tests__/tack/memory-page.test.tsx`、`tack/skills-page.test.tsx`、`tack/tools-page.test.tsx`（本批先落错误≠空态断言，T6 扩展全量） | 依赖 T1-A；行级 pending 模式是 P30 #10/P39 #2 的样板 |
| **T1-E** P36 errorsBySource 根修（高风险单批） | `src/lib/tasks/useUnifiedTasks.ts`、`src/app/(dashboard)/tasks/page.tsx` | #1 hook 增 `errorsBySource`/`unavailableSources`/`staleSources`（现 fail-soft 已核 `useUnifiedTasks.ts:289` `error: hasAnyData ? null : …`）；页首两类细条 + 旧数据保留；#7 `refetch` 改 `() => Promise<void>`（现 `:257—258` forEach 不等待，已核） | 新建 `src/__tests__/lib/use-unified-tasks.test.ts`、`src/__tests__/tasks/overview-page.test.tsx`（T9-C 扩展） | hook 契约变化影响 P38（T1-F/T9-D）；轮询预算（15s/3s）**不得改动** |
| **T1-F** 监控三页陈旧/部分失败 | `src/app/(dashboard)/tasks/agent/page.tsx`（P37 #4）、`.../tasks/all/page.tsx`（P38 #6）、`.../tasks/services/page.tsx`（P41 #1） | P37 `error && data` 陈旧保留 + amber 条；P38 接 errorsBySource 显示部分来源细条；P41 `dataUpdatedAt` 陈旧条 | 新建 `src/__tests__/tasks/agent-page.test.tsx`、`tasks/all-page.test.tsx`（T4-E 扩展）、`tasks/services-states.test.tsx`（T9-G 扩展） | 依赖 T1-E；`status-strip` 等 viz 不动 |
| **T1-G** P39/P40 确认与重试 | `src/app/(dashboard)/tasks/routines/page.tsx`、`.../routines/_components/routine-row.tsx`、`.../routines/_components/use-routines.tsx`（P39 #1/#2）、`src/app/(dashboard)/tasks/routines/[id]/page.tsx`（P40 #2） | P39 #1 删除改 ConfirmDialog（替 `window.confirm`，已核 `routines/page.tsx:230`）；#2 四 mutation 反馈闭环 + 行级 pending；P40 #2 双分区 retry + 陈旧标记（不引入 placeholderData） | 新建 `src/__tests__/tasks/routines-page.test.tsx`、`tasks/routine-detail-page.test.tsx`（T9-E/F 扩展） | 依赖 T1-A；`use-routines.tsx` 同时是 T9-E 白名单（不同条目，顺序执行） |

### 2.2 P0 波次 · T2 安全与兼容导航（6 批）

| 批次 | 文件白名单 | 行为变化（评审条目） | 测试 | 依赖/风险/停止边界 |
|---|---|---|---|---|
| **T2-A** E6/E7 根治 + 导航契约 | `next.config.js`、`e2e/nav-alignment.spec.ts`、`src/app/(dashboard)/skills/page.tsx`（P26 #1 注释） | E6/E7 目标 `/doc-templates*`（死目标，已核全仓 `doc-templates` 零命中）→ `/diagram-sets`（308 带通配）；P26 #1 注释固化 307 语义；P26 #2/P35 #2 e2e 断言；E1—E8 可自动化断言 | `e2e/nav-alignment.spec.ts` 增补（隔离端口执行） | 风险：旧 `/templates` 书签落点变更（评审已定案）；E7 深链用例需真实存在图集 id——**停止边界：测试种子中无可用图集 id 时停止上报，不用任意 id + EmptyState 冒充** |
| **T2-B** P18 全项 + E11 联动 | `src/platform/modules/disabled-module-notice.tsx`、`src/app/(dashboard)/module-disabled/page.tsx`、`messages/{en,zh,ja,ko,ru,zh-TW}.json`、新建 `e2e/module-disabled.spec.ts` | #1 CTA→`/codesets`；#2 `?from=` 经 `safeRedirect`（已核 `src/lib/safeRedirect.ts` 存在）归一化；#3 管理员文案；#4 i18n 收编 `moduleDisabled.*`；#5 非法 module `console.warn` + `bg-background`；#6 双态 e2e（3108/3109，按持有 PID 清理，禁 pkill）；#7 `paradigms.moduleLabel` 补 4 语言（已核仅 en/zh 存在，其余 4 语言缺失） | `e2e/module-disabled.spec.ts`（`@module-disabled`/`@module-enabled` 双态） | E11 语义：rewrite 地址栏不变；隔离端口纪律（不碰 `:3000`/`3108` 以外端口占用） |
| **T2-C** D1 全项 | `src/app/not-found.tsx`、新建 `src/app/_components/not-found-recovery.tsx`、`messages/{en,zh,ja,ko,ru,zh-TW}.json`、新建 `e2e/not-found.spec.ts` | 主 CTA→`/codesets`、次链接 `/`；客户端子组件显示路径 + 条件「返回上一页」；命中 `/templates*`/`/doc-templates*` 显示搬迁语境（E6/E7 联动） | 新建 `src/__tests__/not-found-recovery.test.tsx` + e2e 契约 | 服务端组件边界：not-found.tsx 保持服务端直出，交互全部落客户端子组件 |
| **T2-D** D2 全项 | `src/app/global-error.tsx` | #1 接 `reset` prop（重试主/重新加载次）；#2 `role="alert"` + autoFocus；#3 digest 说明 + 复制；#4 自包含约束（禁止新增 react/next 以外 import，写文件头注释）；数据红线：不清 localStorage | 新建 `src/__tests__/app-global-error.test.tsx`（含 localStorage 零读写 spy） | 停止边界：任何想引入共享组件/Provider/Tailwind 类的冲动即停 |
| **T2-E** D3 全项 | `src/app/(dashboard)/error.tsx`、`messages/{en,zh,ja,ko,ru,zh-TW}.json` | #1 `role="alert"` + 一次性 focus；#2 逃生链接 `/codesets`；#3 digestHint 文案；#4 约束项（v1 不引入上报 SDK，不实施） | 新建 `src/__tests__/dashboard-error-boundary.test.tsx` | 无 |
| **T2-F** P30 #8 阶段 1（403 诚实化） | `src/app/(dashboard)/tack/llm/page.tsx` | 六类写 mutation 统一 403 处理：锁定对应区 + 「仅平台管理员可修改运行时配置」；其余控件保持可用，不做预先只读；不从 user 对象猜角色 | 定向断言入 T6-C 测试 | **硬边界：阶段 3（capability 预只读）由 B1 后端字段阻塞，本批及 T6-C 均不得实施**（§6） |

### 2.3 P1 波次 · T3 加载壳同构（3 批）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险 |
|---|---|---|---|---|
| **T3-A** D4 + P07 #2 | 新建 `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx`；改 `.../codesets/[id]/loading.tsx`、`.../codesets/[id]/page.tsx`；`messages/*.json`（aria-label key） | 骨架三栏同构（lg `260px/弹性/320px`，<lg 单列）；route loading 与客户端 `projectLoading` 分支共用同一组件（消灭双层异形）；`role="status" aria-busy` + `motion-safe:animate-pulse`；`data-testid="codeset-detail-loading"` 保持 | 新建 `src/__tests__/codeset-detail-loading.test.tsx` | 已核两个 loading.tsx 存在；page.tsx 的 not-found 错误框分支**不动**（P07 #8 在 T7-G 才改） |
| **T3-B** D5 + P10 #7 | `src/app/(dashboard)/codesets/[id]/graph/loading.tsx`、新建 `.../graph/_components/GraphLoadingShell.tsx`、`.../graph/page.tsx`；`messages/*.json` | route 骨架改壳级（工具条+全宽画布，去 280px 轨假设）；`GraphPageLoading` 与 route loading 同源；视图切换骨架（map 轮廓/cards 亮阵，P10 #7 canonical 归本批，§4.3-D2）；a11y/reduced-motion 同上 | 新建 `src/__tests__/graph-loading.test.tsx`（T7 复用断言） | 注意 `ssr:false` chunk 加载边界；D5 #4 cards 亮色壳不在本批（T7-F） |
| **T3-C** P09 #1 | `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx` | 内容/树加载改同构骨架；错误态改 ErrorState 带重试 | 无新建（视觉/diff 验收） | 依赖 T1-A ErrorState |

### 2.4 P1 波次 · T4 深链与选择交接（5 批）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险/停止边界 |
|---|---|---|---|---|
| **T4-A** 交接 helpers | 新建 `src/modules/paradigms/selection-handoff.ts`、`src/modules/paradigms/map-with-concurrency.ts`；改 `src/lib/api/domains/paradigms.ts`（`createDraft`/`createFusionDraft` 加可选 `{signal}` 透传，已核 `_client.ts:285` `fetchApi` 接收 `RequestInit`） | selection handoff：`cs-paradigm-selection/v1/<uuid>`、TTL 30min 惰性过期、不读后删、`ENCODED_URL_BUDGET=6000`；map-with-concurrency：worker-pool 并发 4、保序、settled 形状；API signal 参数向后兼容 | 新建 `src/__tests__/paradigms/selection-handoff.test.ts`、`map-with-concurrency.test.ts` | 已核 `paradigms.ts` 当前无 `signal`（零命中）；v1 不依赖后端（B6 登记） |
| **T4-B** P24 全项 | `src/components/paradigms/ParadigmDraftCanvas.tsx`、`src/modules/paradigms/pages/draft-page.tsx`、三发送端 `src/app/(dashboard)/codesets/page.tsx`、`src/modules/diagram-sets/pages/list-page.tsx`、`src/app/(dashboard)/doc-collections/page.tsx` | #1 空 assets 引导态（修 drafting 死锁）；#2 超预算 `?selection_key=` 交接 + 可恢复错误态；#3 起草可取消（AbortController）+ 骨架/计时；#4 控件收编 `ui/Input/Textarea/Button`；#5 `from` 参数 + `safeRedirect` 回落 `/paradigms`；#6 移动 aside disclosure | 新建 `src/__tests__/paradigms/draft-canvas-cancel.test.tsx` | 依赖 T4-A；旧 `?assets=` 保持可读（URL 向后兼容） |
| **T4-C** P25 全项 | `src/modules/paradigms/pages/fusion-page.tsx`、`src/components/paradigms/FusionParadigmCanvas.tsx`、两发送端 `src/modules/paradigms/pages/list-page.tsx`、`src/modules/paradigms/pages/space-page.tsx`、`src/components/paradigms/canvas-model.ts`（仅测试需要时放宽） | #1 加载骨架门；#2 map-with-concurrency 拉取 + rejected 项 `role="alert"` 列出；#3 `?ids=` 超预算交接（复用 handoff，`fusion-ids` kind）；#4 融合起草可取消 + `from` 回落；#5 源范式卡 meta + 冲突注释 `role="note"`；#6 `isConflictLine` 回归测试 | 新建 `src/__tests__/paradigms/fusion-canvas-cancel.test.tsx` + `canvas-model` 冲突行测试 | 依赖 T4-A/T4-B 模式；<2 有效 id 直接引导态 |
| **T4-D** P33 #2 mode 单一真源 | `src/app/(dashboard)/tack/skills/page.tsx` | page 拆 `<Suspense>` 壳 + 内层 `TackSkillsContent`；mode 仅从 `useSearchParams` 白名单派生（`strategy`/`freeform`，余落 `all`）；Pill 点击只 `router.replace`；无同步 effect | `src/__tests__/tack/skills-page.test.tsx` 扩展（T1-D 建） | P35 落地语义不变；构建门禁（Suspense 边界）不破 |
| **T4-E** P38 #1/#4 + P15 #3 | `src/app/(dashboard)/tasks/all/page.tsx`、`src/app/(dashboard)/doc-collections/page.tsx` | P38 #1 `?status=` 白名单深链（`STATUS_OPTIONS` 已核 `:23`）；#4 过滤条件全周期入 URL（guarded equality 防循环）；P15 #3 预览选中 `?doc=` 入 URL | `src/__tests__/tasks/all-page.test.tsx` 扩展（T1-F 建） | 已核该页 `<Suspense>` 边界存在（`:337`） |

### 2.5 P1 波次 · T5 Studio 与 Space（6 批，ST 门禁，纪律见 §5）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险/停止边界 |
|---|---|---|---|---|
| **T5-A** Studio 波共享件 | 新建 `src/components/hf/ResponsivePaneDrawer.tsx`（基于既有 `ui/dialog`）、`src/components/hf/PaneRailChrome.tsx` | 建立 canonical 抽屉原语（遮罩/ESC/焦点圈定由 radix 提供，不手写 overlay）与折叠轨 chrome（`side/title/expanded/onToggle/aria-controls`） | 新建 `src/__tests__/hf/pane-rail-chrome.test.tsx` | **owner 偏离已裁决申请**：§6.3 标 T7、P09 #3/P16 #3 标「新建」，但 T5 先于 T7/T9 且是首批消费者——本批建立，P09 #3（T7-H）与 P16 #3（T9-A）转为迁移消费（§4.3-C1/C2） |
| **T5-B** P27 壳结构 | `src/components/studio/StudioShell.tsx`、`src/app/(dashboard)/studio/page.tsx`、`src/components/studio/FileTree.tsx`、`src/components/studio/SpaceSwitcher.tsx`、`messages/*.json` | #1 <lg 单栏 + 底部 tab + 树/AI 抽屉化（用 T5-A）；#2 栏宽 `react-resizable-panels` + localStorage；#5 深链失效 toast；#9 `hideAi` 跳过 `fetchStudioVisionCapability`（已核 `StudioShell.tsx:13,164`）；#10 SpaceSwitcher `ui/Tooltip` + scope 持续显示；#11 上传门控 `canUpload` 推导（codeset scope 开放、personal disabled 诚实说明；`SpaceStudioStore.uploadFile` 已核 `spaceStore.ts:160`） | 新建 `src/__tests__/studio/studio-shell-responsive.test.tsx`、`shell-upload-gating.test.tsx`；COVERAGE 登记 + ST smoke（§5） | **写路径禁改区**：`loadFailedRef` 闸门（`StudioShell.tsx:102—332`）、D-1/D-3/D-7 不变量一律禁改（§5.3）；已核 `studio/page.tsx` 无需改 props（门控壳内推导） |
| **T5-C** P27 内容件 | `src/components/studio/FileTree.tsx`、`src/components/studio/CanvasPane.tsx`、`src/components/studio/AiPanel.tsx`、`src/components/studio/CommandPalette.tsx`、`messages/*.json` | #3 折叠轨迁 PaneRailChrome + i18n；#4 CanvasPane 空态入口；#6 FileTree 树语义/键盘（role=tree/treeitem、roving tabindex）；#7 `?` 帮助浮层；#8 aiBusy 状态明示（不重做 D-1 既有 abort）；#13 模式 tab 完整 tab 语义（tablist/tab/tabpanel、方向键）；**G5 待裁决**：§6.3 ErrorBoundary 推广 P27 视图级 | 新建 `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`；COVERAGE + ST smoke | 树 a11y 与 P09 #5（T7-I）同方案、各自实现（studio 树独立）；不新增 open-file tabs |
| **T5-D** P12 Space | `src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx`、`src/components/studio/StudioShell.tsx`（`toolbarActions?` 槽）、`.../space/_components/lexicon/SpaceLexiconPanel.tsx`、`src/components/studio/FileTree.tsx`、`messages/*.json` | #1 只读横幅升级（info bar + i18n）；#2 StudioShell 加 `toolbarActions` 扩展槽（已核当前无此 prop），Lexicon 触发器入工具行 + `aria-pressed/controls`；#3 Lexicon 面板容器化；#5 FileTree 删除确认改 ConfirmDialog（`confirmDeleteId` 已核 `FileTree.tsx:93`）+ hideAi 跳 vision；#6 树/Lexicon 移动抽屉（T5-A 件） | ST smoke；P12 行为回归（只读+可上传/删除语义不变） | 依赖 T1-A ConfirmDialog、T5-A；P12（readOnly+allowUpload）原行为必须回归绿 |
| **T5-E** P07 #5 折叠轨迁移 | `src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx`、`.../_components/ProfilePaneChrome.tsx`、`messages/*.json` | 移动态大纲/源文件内联 disclosure（<lg 两颗按钮当前无效，修复）；桌面折叠/展开 `aria-expanded/controls` + label i18n；ProfilePaneChrome 迁 PaneRailChrome | 随 `pane-rail-chrome.test.tsx` 扩展 | 依赖 T5-A；定案内联 disclosure 不用抽屉 |
| **T5-F** P12 #4 死代码（单独小批，补登） | 删除 `.../space/_components/SpaceShell.tsx`（575 行）；核实后删除其私有依赖 `.../space/_components/editors/`、`.../space/_components/workspace/`、`.../space/_hooks/use-stored-padding.ts`；注释更新 `src/app/(dashboard)/codesets/[id]/layout.tsx:66`、`.../space/page.tsx:7` | 零引用旧壳清理（已核 `import.*SpaceShell` 全仓零命中，仅两处注释提及；`SpaceStudioView`/`space/page.tsx` 均不引用 editors/workspace/use-stored-padding） | 无（`npm run check` + build 通过即证） | **停止边界：删除前重新跑 import 图 grep，若 editors/workspace/outline/sidebar/states 任一仍被 SpaceStudioView 引用，只删 SpaceShell.tsx 本体并上报**；注意 `src/components/studio/editors/` 是另一目录，**严禁误删** |

### 2.6 P1 波次 · T6 Tack 台账（8 批）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险 |
|---|---|---|---|---|
| **T6-A** P28 全项 | `src/app/(dashboard)/tack/page.tsx`、`src/components/viz/StatTile.tsx`（加 `loading` prop） | #1 KPI/变更流 strategy 条目直链 `/tack/skills?mode=strategy`；#2 StatTile 骨架 loading；#3 查询失败页首信息条 + 重试；#4 `formatDate`（已核 `src/lib/utils.ts:9`）；#5 KPI 网格 + `#flags` 锚（T6-C 配合）；#6 Donut 已 T1-A（本页受益） | 定向 vitest | **SearchInput 前置说明**：T6-B/D/F/G 的「搜索框换共享 SearchInput（P05 #1）」依赖 T8 共享件，但 T6 先于 T8——SearchInput 建立批次前移至 T6-B（§4.3-C3），T6-A 不涉及 |
| **T6-B** P29 #3—#7 | `src/app/(dashboard)/tack/hooks/page.tsx`、新建 `src/components/hf/SearchInput.tsx`（owner 前移，首个消费者 #5） | #3 状态文字化 + `aria-pressed`；#4 `formatDate`；#5 换 SearchInput；#6 启停失败行内错误条 + 重试；#7 ≤100 map / >100 `react-virtuoso`（依赖已核 `package.json:109`） | `skills/tools/memory` 测试联动；SearchInput 随批断言 | virtuoso 阈值与 P38 #2（T9-D）一致 |
| **T6-C** P30 #1—#7/#9—#11 | `src/app/(dashboard)/tack/llm/page.tsx`、`messages/*.json` | #1 isError 整页错误块不渲染表单；#2 draft 重置 dirty 保护；#3 提交按钮 dirty 激活；#4 字段分组；#5 命名消歧 + `#flags` 锚；#6 flags 现状固化 + 数值范围校验；#7 ToggleField `role=switch`、select/flags 可访问名；#9 双查询分区错误；#10 行级 pending + 生效范围提示；#11 内联英文收编（已核 `SecretField` 占位符在 `:400`、`humanizeGoDuration :378`） | 定向 vitest（含 T2-F 403 断言） | **阶段 3 仍 B1 阻塞不得实施**；与 T2-F 同文件顺序执行 |
| **T6-D** P31 #2—#7 + #9 | `src/app/(dashboard)/tack/memory/page.tsx` | #2 300 条上限提示（B5 登记）；#3 `formatDate`；#4 长内容展开 disclosure；#5 `project_id` 条件链接（`AgentMemoryEntry` 已核 `api/types/agent.ts:13`）；#6 删除确认焦点管理；#7 SearchInput + facet 移动横滚 | `tack/memory-page.test.tsx` 扩展（T1-D 建） | 依赖 T6-B SearchInput |
| **T6-E** P32 全项 | `src/app/(dashboard)/tack/models/page.tsx`、`src/app/(dashboard)/tack/models/lib/registry.ts`（已核路径）、`messages/*.json`、`docs/backend-requests.md`（B12 登记更新） | #1 蓝图文案诚实化 + 暂存计数；#2 版本化导出/导入（v1 schema 校验、差异预览、原子覆盖、畸形拒绝）；#3 隐式默认显式化；#4 删除 8 秒 undo toast（sonner action，三处引用原子快照）；#5 绑定卡响应式 + 默认态文本；#6 i18n；#7 B12 登记；#8 tack-config 分区 loading/error | 新建 `src/__tests__/tack/models-page.test.tsx`（P32 #9 定名） | localStorage 三 key（pool/defaults/bindings）一致性是红线 |
| **T6-F** P33 #3—#6 + #7 | `src/app/(dashboard)/tack/skills/page.tsx` | #3 详情 `aria-expanded/controls` + region + pre 键盘可读；#4 详情并入 AssetCard + `parseList` 返回 `{items,error}`；#5 SearchInput；#6 内置/用户 facet（按 `owner_id` 空值派生） | `tack/skills-page.test.tsx` 扩展 | 依赖 T6-B；与 T4-D 同文件顺序执行 |
| **T6-G** P34 #2—#6 + #7 | `src/app/(dashboard)/tack/tools/page.tsx`、`messages/*.json` | #2 响应式两档（<md 信息卡 / md+ 表格横滚 `min-w-[720px]`）；#3 行 disclosure 语义 + 选中视觉；#4 徽章 sr-only 全称 + 图例行；#5 无数据 vs 零调用区分；#6 `th scope` + SearchInput | `tack/tools-page.test.tsx` 扩展（T1-D 建） | 依赖 T6-B |
| **T6-H** P35 #1 | `src/app/(dashboard)/tack/workflows/page.tsx` | 客户端 redirect 改服务端 `redirect('/tack/skills?mode=strategy')`（去 `'use client'`/useEffect/useRouter，与 P26 同构） | T2-A 已建 e2e 断言，本批复跑 | 307 语义与 mode 深链不变 |

### 2.7 P1 波次 · T7 图谱与代码工作区（10 批）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险/停止边界 |
|---|---|---|---|---|
| **T7-A** CodeBlock + `--code-bg` | 新建 `src/components/hf/CodeBlock.tsx`；改 `src/app/globals.css`（`--code-bg/--code-fg` 变量层） | 建立 canonical 暗面 token 与组件（`content/language/maxHeight/ariaLabel`，`tabIndex=0 role=region`） | 随 T7-B/C 断言 | **owner 裁决申请**：§6.5 T5 称 CodeBlock T5 建、§6.3 标 T7——T5 无消费条目，首个消费者是 P08 #4（T7-B），故定 T7-A 建立（§4.3-C2） |
| **T7-B** P08 #1/#3—#8 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`、`src/app/(dashboard)/codesets/[id]/_components.tsx`（FeedbackList/StudioTopNav 部分） | #1 五查询拆分区骨架/错误；#3 下载按钮 pending；#4 pre→CodeBlock；#5 血缘列选中语言/`aria-current`/移动版本选择器；#6 uuid 截断+展开；#7 FeedbackList `highlightId`；#8 StudioTopNav badges <sm 换行 | 页面测试 | 依赖 T1-A、T7-A；`_components.tsx` 与 T7-C 共享（不同组件段，顺序执行） |
| **T7-C** P11 #1/#3—#7 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`、`src/app/(dashboard)/codesets/[id]/_components.tsx`（RunSummaryBanner 部分） | #1 关联产物翻页拉全 + `generation_run_id` 客户端过滤（B3 登记；`artifacts.ts` 签名仅 page/page_size 已核）+ 完整性口径；#3 产物卡上移 + meta 定义列表 + fingerprint 复制；#4 request_config 走 CodeBlock + prism（`prism-react-renderer` 已核 `package.json:104`）；#5 轮询微指示入 RunSummaryBanner + `aria-live`；#6 终态下一步区；#7 disabled 原因可见 + `aria-describedby` | 页面测试 | 依赖 T1-A、T7-A |
| **T7-D** P10 Explorer | `src/app/(dashboard)/codesets/[id]/graph/explorer/ExplorerView.tsx` 及 `explorer/components/**`、`messages/*.json`（`graph.*` 命名空间） | #1 工具条重组 `role=toolbar` + 溢出菜单（`ui/dropdown-menu.tsx` 已核存在；`ui/` 下无 popover 已核）；#2 hardcoded 中文全量 i18n；#8 冷启动引导卡 + notice 成功反馈；#9 Explorer reduced-motion + canvas 键盘等价声明 | vitest + map i18n grep 断言 | `writeExplorerURL`（已核 `explorer/lib/urlState.ts:25`）行为不动 |
| **T7-E** P10 map | `src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx` 及 `_map/**`、`messages/*.json`（`map.*` 命名空间） | #3 全文件 i18n（本批最大单笔债务）+ empty 态「重建布局」按钮（`api.graph.rebuildLayout` 已核 `graph.ts:10`，既有 API 零后端新增）+ error 重试；#5 浮层 z token 化 + `slate-*`→`gray` + 寻路工具栏入口；#9 `easeTo duration:0` reduced-motion | vitest + grep 无 hardcoded 中文残留 | `fetchMapGeoJSON` 包装不改数据契约 |
| **T7-F** P10 cards | `src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`、`.../cards/components/CardsGraphView.tsx`、`.../cards/components/hooks/useCardsNavigation.ts`、`.../cards/lib/cardsThemeEngine.ts`（preset 选择）、`.../cards/lib/locales.ts` | #4 状态壳亮化（`buildCardsThemeVariables` 按 `cs_theme` 选 preset，已核 `cardsThemeEngine.ts:62`；护栏级 `dark-gold` 违规定案修复）；#6 `useMemo` 依赖收窄到 `messages.cards`（`buildCardsLocale` 已核 `locales.ts:72`）；#9 cards reduced-motion；**#10 补登**：URL 深链 v1（`?view=cards&node=<id>`，`router.replace scroll:false`，经 `model.nodeToSelection` 校验恢复） | vitest（深链同步/恢复、壳 preset） | cards 全局 locale 桥不动；`focusedNodeId`/面板开合不入 v1 |
| **T7-G** P07 #1/#3/#4/#6/#7/#8 | `src/app/(dashboard)/codesets/[id]/layout.tsx`、`src/components/codeset-workspace/AnimatedSegmentedSwitch.tsx`、`.../codesets/[id]/_components/ProfileEmptyState.tsx`、`.../_components/SourceUploadCard.tsx`、`src/components/doc-collection/markdown-scroll-sync.ts`、`src/app/(dashboard)/codesets/[id]/page.tsx`、`messages/*.json` | #1 主切换 ≥lg 文字标签 + 方向键 roving tabindex（组件 prop 已支持，纯增量）；#3 EmptyState 容器语言 + Space 按钮说明；#4 上传拖拽 accent 化 + 两阶段错误文案；#6 平滑滚动前查 reduced-motion；#7 壳顶栏全局进度徽章（复用现有 queryKey 缓存）；#8 not-found 区分 404/网络错误（`ApiError.status`） | 页面测试 | 与 T3-A 同 page.tsx 不同分支（骨架归 T3-A，not-found 归本批） |
| **T7-H** P09 #2/#3/#4/#7/#8 | `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx`、`.../codesets/[id]/files/page.tsx`、`src/components/codeset-workspace/FilesTopbarControls.tsx`、`.../files/_components/FileBrowserViewport.tsx` | #2 侧栏 `react-resizable-panels` 可调 + 持久化；#3 移动侧栏抽屉化（消费 T5-A ResponsivePaneDrawer）+ 触发按钮入 topbar；#4 沉浸模式 ESC + `aria-pressed` 固定位；#7 `--fb-*` 与 shadcn token 映射；#8 空态发现性（aria-hidden 图标 + 命令面板入口） | 页面测试 | 依赖 T5-A（consumer 身份，§4.3-C1） |
| **T7-I** P09 #5/#6 | `src/components/file-browser/file-tree.tsx`、`src/components/file-browser/file-tree-item.tsx`、`src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`、`src/components/file-browser/codemirror-viewer.tsx` | #5 树语义 + 键盘（role=tree/treeitem、roving tabindex、虚拟化 `aria-setsize/posinset`、状态栏 `role=status`）；#6 标签现场保持（`Map<tabId,{scrollTop,anchor}>`，EditorView 单例恢复）+ 移除 readOnly 查看器 `history()` 扩展 + `?` 快捷键帮助 | 页面测试 | 虚拟化焦点行防卸载（`increaseViewportBy/rangeChanged`） |
| **T7-J** P14 全项（含 #6 补登） | `src/modules/diagram-sets/pages/detail-page.tsx`、`messages/*.json` | #1 预览防抖 350ms；#2 添加到 Codeset 两段式确认；#3 dirty 保护（ConfirmDialog + beforeunload）；#4 恢复存档含参数 + toast；#5 保存存档改 `ui/dialog`；#6 textarea `aria-label` + `#1e1e2e` 纳入 `--code-bg`；#7 移动 Source/Preview tab + 去内联魔数 | 页面测试 | 依赖 T1-A ConfirmDialog、T7-A CodeBlock/token |

### 2.8 P2 波次 · T8 门面与列表（11 批）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险/停止边界 |
|---|---|---|---|---|
| **T8-A** 列表/认证共享件 + `--topbar-h` | 新建 `src/components/hf/SelectionActionBar.tsx`、`src/components/auth/AuthCard.tsx`；改 `src/app/globals.css`（`--topbar-h` 变量） | SelectionActionBar（`count/primaryAction/onClear`、`role=region`）；AuthCard（`title/subtitle/error/footer/children`）；`--topbar-h` 定义（消费 P05 #6/P13 #7/P21 #6 均在本波次） | 随消费批断言 | SearchInput 已在 T6-B 建立（§4.3-C3）；`--topbar-h` §6.2 标「随 T3」与实际消费者不符，前移到本批（§4.3-D3） |
| **T8-B** P01 全项 | `src/components/home/shared.tsx`（homeTokens + HOME_GLOBAL_CSS + ScreenshotFrame）、`src/components/home/HeroSection.tsx`、`src/components/home/FooterSection.tsx`、`src/app/page.tsx`、`src/app/layout.tsx`（next/font）、`messages/*.json` | #1 homeTokens 魔法像素收敛；#2 reduced-motion 停 `csFloat*`；#3 字体 `@import`（已核 `shared.tsx:30`）迁 `next/font/google`（CSP `font-src` 已核 middleware 放行同源自托管）；#4 nav 锚点收敛 4 个真实锚点；#5 次 CTA `#capabilities` + 移除 navDocs 假链接；#6 `next/image` 真实宽高（1440×1000 / 2934×1708 / 2934×1726 三档资产）；#7 对比度/断点；#8 section `id`+`tabIndex=-1` | nav-alignment 复跑；截图视觉回归 | **风险：像素级回归**——门禁截图对比；首页明暗交替节奏与近黑横幅必须保留（§2 护栏） |
| **T8-C** P02+P03 全项 | `src/app/login/page.tsx`、`src/app/register/page.tsx`、`src/app/globals.css`（`.form-input/.btn-primary/.cs-select` token 化，已核 `:490/:522/:526`）、`messages/{en,zh,ja,ko,ru,zh-TW}.json` | P02：AuthCard 接入、`role=alert`、autoFocus、Suspense 骨架、全局类双轨并一轨、`next/image`、Cody 保留回归、key 收编；P03：字段级校验 + `aria-invalid/describedby`、规则常驻说明、匹配状态双编码 + `aria-live`、≥sm 双列分区、dark 变体打磨、六语言 `register.error.*` | 新建 `src/__tests__/auth-pages.test.tsx`（含 Cody 存在性） | B11（忘记密码）登记不放假链接 |
| **T8-D** P04 #3—#7 | `src/app/(dashboard)/account/page.tsx` | #3 三段 section 卡统一；#4 头像 accent token + `lg:grid-cols-7`；#5 头像选择 toast 反馈；#6 对比度 + 骨架圆角；#7 用户未就绪骨架 | 随 T1-B 验收口径 | 与 T1-B 同文件顺序执行 |
| **T8-E** P05 全项 + P06 | `src/app/(dashboard)/codesets/page.tsx`、`.../codesets/_components/codeset-toolbar.tsx`、`.../_components/codeset-card.tsx`、`.../_components/new-codeset-dialog.tsx`、`src/app/(dashboard)/codesets/new/page.tsx`（P06 #1 注释）、`src/app/globals.css`（`.cs-select/.btn` 别名收编）、`messages/*.json` | #1 toolbar 三控件收编（SearchInput 消费）；#2 ErrorState；#3 卡片对比度/min-h；#4 圈选横幅 + SelectionActionBar；#5 >60 分批渲染「显示更多」（`listAll` 自动翻页已核 `projects.ts:18—43`，不加分页 UI）；#6 `--topbar-h`；#7 hover/focus prefetch；#8 dialog `role=alert` + autoFocus + git URL label；#9 name 客户端校验 + 协议提示；#10 创建成功 toast 衔接 | P05 错误块/圈选断言 | 与 T4-B 同文件（codesets/page.tsx）顺序执行；`?new=1` 焦点闭环（P06 #2） |
| **T8-F** P13 #1/#3—#7 | `src/modules/diagram-sets/pages/list-page.tsx`、`.../pages/_components/DiagramMasonryGrid.tsx`、`.../pages/_components/SpaceDiagramSection.tsx`、`.../pages/_components/use-diagram-sets-query.ts` | #1 SelectionActionBar + 横幅；#3 瀑布流/列表视图切换（DOM 序=视觉序、role=list）；#4 分页「加载更多」累积（API 已支持 page/total）；#5 reindex 改 `refetchInterval` 状态驱动；#6 SpaceDiagramSection +N 跳转；#7 `--topbar-h` | 页面测试 | 与 T1-C（#2）、T4-B（发送端）同 list-page 顺序执行 |
| **T8-G** P15 #1/#2/#4—#7 | `src/app/(dashboard)/doc-collections/page.tsx`、`.../doc-collections/_components/doc-preview-rail.tsx`、`.../_components/doc-library-row.tsx`、`.../_components/doc-filter-chips.tsx`、`src/app/globals.css`（`paper-list/pwc-empty/chip-clear/load-more` 迁移后删别名） | #1 SelectionActionBar；#2 自定义类迁 utilities；#4 预览轨移动底部抽屉/桌面可调宽；#5 预览主动触发 + 标题键盘可达 + chip `aria-pressed`；#6 chip 移除语义 `aria-label`；#7 默认 collection `staleTime:10min` | 页面测试 | `use-doc-library.tsx` 的 `visible` 重置已确认存在，不动 |
| **T8-H** P17 全项 | `src/app/(dashboard)/market/page.tsx`、`.../market/_components/use-market-assets.ts`、`.../_components/market-pagination.tsx`、`src/components/market/MarketQuickLook.tsx`、`src/platform/modules/runtime-types.ts`、`src/modules/diagram-sets/runtime.ts`、`src/modules/doc-collections/runtime.ts` | #1 页头工具带化 + SearchInput；#2 `?q/page/sort` 深链；#3 部分失败胶囊独立行 + 重试；#4 移动加载更多 + `aria-live`；#5 fork 闭环（契约 `Promise<{id}\|void>` 放宽，已核 `runtime-types.ts:52` 现 `Promise<void>`；wrapper 返回真实 id + toast「查看」）；#6 QuickLook 主按钮；#7 筛选模式提示 | 页面测试 | **跨模块契约放宽**（runtime-types）是本批最大风险：三处 wrapper + handleFork 一并改，向后兼容 |
| **T8-I** P19 全项 | `src/modules/paradigms/pages/list-page.tsx`、`src/modules/paradigms/model.ts` | #1 消除 N+1（就地水合渐进渲染；B4 登记）；#2 页头压缩；#3 SelectionActionBar；#4 客户端搜索 300ms 防抖；#5 排序 Select + URL；#6 统计行恒定高度 | 页面测试 | 与 T4-C（发送端）同文件顺序执行 |
| **T8-J** P21—P23 space 页 | `src/modules/paradigms/pages/space-page.tsx`、`src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts`、`messages/*.json` | P21 #1 顶部行收编（SearchInput）/#2 SelectionActionBar/#4 提取范式次按钮/#5 facet 按 kind 声明化/#6 `--topbar-h`；P22 #1 engine facet 图标（`FilterRailItem.icon` 已核 `FilterRail.tsx:15`，不改 FilterRail）/#2 engine 段提首/#3 随 P21/#5 提取按钮/#6 空态文案；P23 #3/#4/#5 document 实例深链 P16/#6 空态文案 | 页面测试 | 与 T4-C 同 space-page 顺序执行 |
| **T8-K** P21—P23 卡件 | `src/components/paradigms/ParadigmSpaceCard.tsx`、`src/components/paradigms/linked-assets.ts`、`src/components/paradigms/ParadigmShelfCard.tsx` | P21 #3 `aria-controls` 补全 + 链接失败重试块；P22 #4 徽章体系统一 + 实例深链；P23 #1 摘要 markdown 符号剥离 + 行数校准、#2 截断摘要 disclosure（aria-expanded/controls，全文进 DOM） | 页面测试 | `linked-assets.ts` 懒加载契约不变 |

### 2.9 P2 波次 · T9 阅读与监控（7 批）

| 批次 | 文件白名单 | 行为变化 | 测试 | 依赖/风险 |
|---|---|---|---|---|
| **T9-A** P16 全项 | `src/app/(dashboard)/doc-collections/[documentId]/page.tsx`、`.../[documentId]/_components/document-reader-panes.tsx`、`.../_components/document-reader-workspace.tsx`、`.../_components/document-header-controls.tsx` | #1 标题输入可发现 + `aria-label`；#2 Enter/Esc 显式提交；#3 document-reader-panes 迁 PaneRailChrome（consumer）；#4 正文 `max-w-[820px]` + 响应式骨架；#5 Monaco dirty 保护 ConfirmDialog；#6 SaveStatusPill 绝对时间 + error 可点；#7 runExtraction 长任务反馈 + 失败重试 | `pane-rail-chrome.test.tsx` 扩展 + 页面测试 | 依赖 T1-A、T5-A |
| **T9-B** P20 #1/#2/#4/#5/#6 | `src/modules/paradigms/pages/detail-page.tsx`、`src/modules/paradigms/components/ParadigmEditForm.tsx`（加 `onDirtyChange?` prop） | #1 冻结 ConfirmDialog + owner 区上移；#2 旧版显性提示条；#4 正文 `max-w-[820px]`（`ParadigmMarkdown` className 已核支持 `:17`）+ 焦点管理；#5 编辑 dirty 保护（dirty 计算落表单内）；#6 移动操作区前移 | 页面测试 | 依赖 T1-A；与 T1-C 同 detail-page 顺序执行 |
| **T9-C** P36 #2—#6 + P37 #1—#3/#5—#8 + P40 #6 v1 | `src/app/(dashboard)/tasks/page.tsx`、`src/app/(dashboard)/tasks/agent/page.tsx` | P36：#2 时间戳 `formatDate`+相对、#3 停滞「查看全部」出口、#4 运行中列表内滚、#5 Donut 已 T1-A、#6 KPI 网格；P37：#1 `generated_at` 单一时间源、#2 成功率 tone 阈值、#3 `th scope` + 阈值说明、#5 Donut、#6 网格过渡、#7 测试、#8 工作流链不拆分组；P40 #6 v1：`/tasks/agent?session=<id>` 列表内定位/高亮（未命中提示） | `overview-page.test.tsx`/`agent-page.test.tsx` 扩展（T1-E/F 建） | **P40 #6 文件在 P37 页，故归本批**（评审条目归属页与文件落点跨页，§4.3-D4） |
| **T9-D** P38 #2/#3/#5 | `src/lib/tasks/useUnifiedTasks.ts`（stopTask 根修）、`src/app/(dashboard)/tasks/all/page.tsx`、`src/components/tasks/task-row.tsx`（已核存在） | #2 >100 行 `react-virtuoso`；#3 stopTask 改可观测 async mutation（按 `${kind}:${id}` pending 集合，失败不吞错；现 `.catch(() => {})` 吞错 + 同步 boolean 已核 `:32,:261`）+ 行内两段确认 + 失败重试；#5 合流来源口径说明 | 新建 `src/__tests__/components/task-row-stop.test.tsx`；`all-page.test.tsx` 扩展 | 依赖 T1-E hook 契约；虚拟化阈值与 T6-B 一致 |
| **T9-E** P39 #3—#7 | `src/app/(dashboard)/tasks/routines/page.tsx`、`.../routines/_components/routine-row.tsx`、`.../routines/_components/use-routines.tsx`、`.../routines/_components/create-routine-form.tsx`、`src/components/viz/StatusStrip.tsx` | #3 移动操作组收 dropdown + `aria-label` 带例程名；#4 运行格错误页面级细条 + 口径 title（B9 登记）；#5 StatusStrip `aria-label` 含分布（共享件，其他消费者回归）；#6 CreateForm `role="alert"`；#7 测试 | 新建 `src/__tests__/components/status-strip.test.tsx`；`routines-page.test.tsx` 扩展（T1-G 建） | StatusStrip 多消费者（P36—P41 族）需全量回归 |
| **T9-F** P40 #1/#3/#4/#5/#7 | `src/app/(dashboard)/tasks/routines/[id]/page.tsx` | #1 页头操作组（trigger/setState 复用 P39 mutation + 返回链接）；#3 InfoCard 改语义 `<dl>` + 超长展开；#4 prompt 卡内滚 + `tabIndex=0`；#5 `formatDurationMs`（已核在 `src/components/viz/theme.ts:33`）+ 50 条口径 + trace `aria-label`；#7 测试 | `routine-detail-page.test.tsx` 扩展（T1-G 建） | 与 T1-G 同文件顺序执行 |
| **T9-G** P41 #2—#7 | `src/app/(dashboard)/tasks/services/page.tsx`、`src/lib/api/types/observability.ts`（`url?` 可选字段） | #2 down/degraded 稳定排序在前；#3 canonical url 优先 + **scheme 白名单（http/https），非法拒绝渲染链接且不回退**，缺失才 http fallback 标注（B2 登记；实际类型名 `ObservabilityServiceStatus`/`ObservabilityLink`，见 §4.3-D5）；#4 PromQL `<details>` 折叠；#5 状态点色拉开 + 内部服务说明；#6 网格 + 外链 `aria-label`；#7 测试 | `services-states.test.tsx` 扩展（T1-F 建）+ `services-i18n.test.tsx`（既有，已核存在） | 类型文件为手写（非 OpenAPI 生成），加可选字段无 drift 门禁风险 |

---

## 3. 共享组件 canonical owner 总表

> 原则：同一共享件只在「建立批次」创建一次，后续批次**只复用/迁移消费**，禁止近似件。建立批次即该件的 canonical owner，后续缺陷在 owner 文件根修。

| 共享件 | canonical 文件 | 建立批次 | 规格出处 | 消费批次（迁移/复用） |
|---|---|---|---|---|
| ErrorState | `src/components/hf/ErrorState.tsx`（新建） | **T1-A** | §6.3 | T1-C、T1-D、T3-C、T7-B、T7-C、T8-E |
| ConfirmDialog | `src/components/hf/ConfirmDialog.tsx`（新建，基于既有 `ui/dialog.tsx`） | **T1-A** | §6.3 | T1-B（首用）、T1-C、T1-G、T5-D（FileTree）、T7-J、T9-A、T9-B |
| useReducedMotion | `src/lib/use-reduced-motion.ts`（新建） | **T1-A** | §6.2/T1 | T3-A/B（motion-safe 策略）、T7-D/E/F、T7-G |
| Pill aria-pressed | `src/components/tack/Pill.tsx`（同文件修复，不新建） | **T1-A** | §6.3/P31 #8 | T6-B/D/E/F 四页 facet 回归 |
| Donut aria-label | `src/components/viz/Donut.tsx`（同文件修复） | **T1-A** | §6.3/P28 #6 | T6-A、T9-C、T9-E 消费页回归 |
| ResponsivePaneDrawer | `src/components/hf/ResponsivePaneDrawer.tsx`（新建，基于 `ui/dialog`） | **T5-A** ⚠owner 前移（§4.3-C1） | P09 #3 | T5-B（P27 #1）、T5-D（P12 #6）、T7-H（P09 #3 转为消费） |
| PaneRailChrome | `src/components/hf/PaneRailChrome.tsx`（新建） | **T5-A** ⚠owner 前移（§4.3-C2） | §6.3/P16 #3 | T5-C（P27 #3）、T5-E（P07 #5）、T9-A（P16 #3 转为消费） |
| CodeBlock + `--code-bg` | `src/components/hf/CodeBlock.tsx` + `globals.css` 变量 | **T7-A** ⚠（§4.3-C2） | §6.3/P08 #4 | T7-B、T7-C、T7-J |
| SearchInput | `src/components/hf/SearchInput.tsx`（新建） | **T6-B** ⚠owner 前移（§4.3-C3） | §6.3/P05 #1 | T6-D/F/G、T8-E/H/I/J |
| SelectionActionBar | `src/components/hf/SelectionActionBar.tsx`（新建） | **T8-A** | §6.3/P05 #4 | T8-E/F/G/I/J |
| AuthCard | `src/components/auth/AuthCard.tsx`（新建） | **T8-A** | §6.3/P02 #1 | T8-C（P02/P03） |
| homeTokens | `src/components/home/shared.tsx`（同文件新增常量） | **T8-B** | §6.2/P01 #1 | 仅 P01 族 |
| `--topbar-h` 变量 | `src/app/globals.css` | **T8-A** ⚠（§4.3-D3） | §6.2/P05 #6 | T8-E/F/J |
| CodesetDetailLoadingShell | `codesets/[id]/_components/CodesetDetailLoadingShell.tsx`（新建） | **T3-A** | D4 #1 | T3-A 内部两处渲染（route + client） |
| GraphLoadingShell | `codesets/[id]/graph/_components/GraphLoadingShell.tsx`（新建） | **T3-B** | D5 #2 | T3-B 内部（route + GraphPageLoading） |
| selection-handoff | `src/modules/paradigms/selection-handoff.ts`（新建） | **T4-A** | P24 #2 | T4-B、T4-C |
| map-with-concurrency | `src/modules/paradigms/map-with-concurrency.ts`（新建） | **T4-A** | P25 #2 | T4-C |
| safeRedirect | `src/lib/safeRedirect.ts`（**既有**，已核存在） | 不新建 | P18 #2 | T2-B、T4-B、T4-C |
| ErrorBoundary | `src/components/common/ErrorBoundary.tsx`（**既有**，已核存在） | 不新建 | §6.3 | P10 现状保持；推广 P27 视图级=G5 待裁决（T5-C） |
| FilterRail | `src/components/hf/FilterRail.tsx`（**既有**，`FilterRailItem.icon` 已支持） | 不新建 | §6.4 | T8-J（P22 #1 仅传 icon，不改 FilterRail） |
| ui/Button、ui/dialog、ui/dropdown-menu、ui/tooltip、ui/tabs、ui/Input/Textarea、ui/card | `src/components/ui/*`（**既有**，全部核实存在） | 不新建 | §6.2/6.3 | 全波次 |

重复 owner 检查：全部新建件唯一建立批次；无任何共享件被两个批次同时「新建」。前移的 4 件（ResponsivePaneDrawer、PaneRailChrome、SearchInput、CodeBlock）均在 §4.3 登记裁决项。

---

## 4. 规格与当前源码对读（验证证据 + 漂移/冲突清单）

### 4.1 已核实为真的规格关键断言（抽样即全量路径核对）

**路由与文件（41/41 + D5 件）**
- 41 个 `page.tsx` 全部存在且与评审 §3 表逐行对应；redirect 三页形态属实（P06 服务端、P26 服务端、P35 客户端）。
- D4/D5 两个 `loading.tsx` 均存在；`not-found.tsx`、`global-error.tsx`、`(dashboard)/error.tsx` 存在。
- `next.config.js`：E1 `skipTrailingSlashRedirect`（`:26`）、E2—E8 redirects（`:64—102`，E6/E7 当前目标 `/doc-templates*`）、E9/E10 rewrites 数组（`:104—110`，afterFiles 语义成立）；CSP 已迁 middleware（文件头注释 + `middleware.ts:25 buildCSP` 均核实）。
- **E6/E7 死目标属实**：`doc-templates` 在 `src/`、`openapi/` 全仓零命中。
- `middleware.ts:2,55,65` `getModuleForPath/isModulePathEnabled` 模块门存在。

**共享件/原语**
- 既有可复用：`ui/dialog.tsx`、`ui/dropdown-menu.tsx`、`ui/tooltip.tsx`、`ui/tabs.tsx`、`ui/button.tsx`、`ui/input.tsx`、`ui/textarea.tsx`、`ui/card.tsx`、`hf/FilterRail.tsx`（`FilterRailItem.icon` 已支持）、`hf/EmptyState.tsx`、`common/ErrorBoundary.tsx`、`viz/{Donut,StatusStrip,StatTile}.tsx`、`tack/Pill.tsx`、`lib/safeRedirect.ts`。
- 待新建件当前均不存在（无近似件抢跑）：`hf/{ErrorState,ConfirmDialog,SearchInput,SelectionActionBar,CodeBlock,PaneRailChrome,ResponsivePaneDrawer}.tsx`、`auth/AuthCard.tsx`、两个 LoadingShell、`selection-handoff.ts`、`map-with-concurrency.ts`、`use-reduced-motion.ts`。
- `ui/` 下无 `popover.tsx`（评审 P10 #1 断言属实，溢出菜单用 DropdownMenu 即可）。

**API/hook/依赖**
- `api.graph.rebuildLayout` 存在（`src/lib/api/domains/graph.ts:10`）；`projects.ts` `listAllProjectPages` 自动翻页（`:18—43`）；`artifacts.ts` 列表签名仅 page/page_size（B3 v1 翻页拉全成立）；`fetchApi` 接收 `RequestInit`（`_client.ts:285`），`paradigms.ts` 当前无 `signal`（零命中，T4-A 增量成立）。
- `useUnifiedTasks.ts` fail-soft 属实（`:289` `error: hasAnyData ? null : …`）；`refetch` 为 `() => void` forEach 不等待（`:30,:257—258`）；`stopTask` 同步 boolean（`:32,:261`）。
- `formatDate`（`lib/utils.ts:9`）、`formatDurationMs`（`components/viz/theme.ts:33`）、`safeRedirect`、AgentMemoryEntry（`api/types/agent.ts:13`）、`STATUS_OPTIONS`（`tasks/all/page.tsx:23` + `<Suspense>:337`）均存在。
- 依赖版本：`react-virtuoso@^4.18.4`、`react-resizable-panels@^4.11.1`、`prism-react-renderer@^2.4.1`、`sonner@^2.0.7`、`@playwright/test@^1.61.1`、`puppeteer-core@^25.0.3`（devDeps）——全部已在 `package.json`，**本计划零新增依赖**。

**Studio/Space/图谱**
- `StudioShell.tsx`：`enableDeepLink` prop（`:52`）、`fetchStudioVisionCapability`（`:13,164`）、`loadFailedRef` 写闸门（`:102—332`）、`store.uploadFile` 调用（`:479`）；`SpaceStudioStore`（`lib/studio/spaceStore.ts:78,160`）——均核实。`toolbarActions` prop 当前不存在（T5-D 增量）。
- `FileTree.tsx` 行内两段确认 `confirmDeleteId`（`:93,:205`）属实；`CanvasPane.tsx` 模式按钮组存在。
- SpaceShell 零引用属实：`import.*SpaceShell` 全仓零命中，仅 `codesets/[id]/layout.tsx:66` 与 `space/page.tsx:7` 两处注释提及；`SpaceStudioView`/`space/page.tsx` 不引用 `editors/`、`workspace/`、`use-stored-padding`；注意 `src/components/studio/editors/` 是活跃的另一目录（`CanvasPane.tsx:7,22—27` 引用），T5-F 严禁误删。
- 图谱三视图文件均在位：`explorer/ExplorerView.tsx`（`writeExplorerURL` 于 `explorer/lib/urlState.ts:25`）、`map/_map/MapLibreView.tsx`、`cards/CardsGraphPage.tsx`；`buildCardsLocale`（`cards/lib/locales.ts:72`）、`buildCardsThemeVariables`（`cardsThemeEngine.ts:62`）、`useCardsNavigation.ts`、`CardsGraphView.tsx` 均核实；`graph/_components/` 目录尚不存在（T3-B 新建 GraphLoadingShell 落点）。
- `src/__tests__/studio/` 既有 5 件（评审 P27 #12「既有 5 件」属实）；`e2e/studio-st/COVERAGE.md` 登记机制存在（A/B/C/D/R/P/V/N 组编号 + `@smoke` 标记 + `st-` 前缀数据卫生）。

**i18n/messages**
- 6 语言 `messages/*.json` 均含 `cards` 命名空间（各 1 处 `"cards"`）；`paradigms.moduleLabel` 仅 `en.json:215`、`zh.json:215` 存在，ja/ko/ru/zh-TW 缺失（P18 #7 属实）。
- `globals.css` 全局类位置：`.form-input :490`、`.btn :518`、`.btn-primary :522`、`.cs-select :526`（评审称 475—533 区间，属实）。
- P30 内联英文属实：`SecretField` 占位符 `'leave blank to keep'` 在 `tack/llm/page.tsx:400`（评审标 `:398`，**行号微漂 2 行**，内容一致）；`humanizeGoDuration :378`。
- P01 字体 `@import` 属实（`home/shared.tsx:30` HOME_GLOBAL_CSS 内）；`HOME_GLOBAL_CSS` 存在、`homeTokens` 不存在。
- P39 `window.confirm` 属实（`routines/page.tsx:230`）；P04 `logoutAll` 无确认属实（`account/page.tsx:14,55`）。
- `playwright.config.ts` 无 `webServer` 块（P18 #6 断言属实），默认 baseURL `:3000`、`E2E_BASE_URL` 可覆盖；`vitest.config.ts` jsdom + `@` 别名。
- `scripts/gate.sh` = lint + typecheck + OpenAPI drift + vitest + build + 条件 ST smoke（studio_paths 正则 `^(src/components/studio/|src/lib/studio/|src/lib/mermaid/|src/components/composer/|e2e/studio-st/)`，fail-closed，逃生阀 `CS_GATE_SKIP_ST=1`）。
- `docs/backend-requests.md` 存在（P32 #7/P40 #6 登记落点）；`e2e/not-found.spec.ts`、`e2e/module-disabled.spec.ts` 当前不存在（T2 新建落点可用）。

### 4.2 已等价实现/无需重复实施项

- E1—E5、E8—E11 机制健康（评审定案「保持」），只需验收断言，无代码改动。
- cards 全局 locale 桥（`buildCardsLocale(messages.cards)` + cookie）已是全局机制，P10 #6 仅剩 useMemo 收窄优化。
- `FilterRailItem.icon` 已原生支持图标（P22 #1 不改 FilterRail）。
- P15 #6 的 `visible` 重置已存在（`use-doc-library.tsx`），仅需 chip aria-label。
- `AnimatedSegmentedSwitch.showLabels` prop 已存在（P07 #1 纯调用侧增量）。
- P06/P26 服务端 redirect 语义正确，仅需注释固化（P06 #1/P26 #1）。

### 4.3 漂移/冲突/规格漏编清单（须 Codex 裁决或知悉）

**G 类——规格漏编条目（无 T 归属，本计划已补登）**

| # | 条目 | 规格状态 | 本计划补登 | 理由 |
|---|---|---|---|---|
| G1 | P29 #7（>100 行 react-virtuoso 阈值） | §6.5 T1 列 #1/#2、T6 列 #3—#6，#7 无归属 | **T6-B** | 同页同文件，随 #3—#6 批次最自然 |
| G2 | P10 #10（cards URL 深链 `?node=`） | §6.5 T3 列 #7、T7 列 #1—#9，#10 无归属 | **T7-F** | cards 视图批次内，依赖同批文件（CardsGraphView/useCardsNavigation） |
| G3 | P12 #4（SpaceShell 575 行死代码删除） | §6.5 T5 列 #1/#2/#3/#5/#6，明确排除 #4；§6.6 P12→T5 | **T5-F**（单独小批，遵从实施表「单独小 PR」注释） | 零引用已核实；独立批次便于审查删除面 |
| G4 | P14 #6（textarea aria-label + `--code-bg` 纳入） | §6.5 T7 列 #1—#5/#7，#6 无归属 | **T7-J** | 同页同文件，且依赖 T7-A `--code-bg` |
| G5 | §6.3 ErrorBoundary「推广到 P27 视图级」 | §6.3 标 T7，但 T7 页面切片无 P27、P27 的 13 个条目无此项——**孤立规格行** | 暂挂 **T5-C**，待 Codex 裁决实施或降级不实施 | P27 属 T5；若实施需补 vitest/COVERAGE 断言 |

**C 类——共享件 owner 冲突/依赖倒置（本计划裁决申请）**

| # | 共享件 | 规格冲突 | 本计划 owner | 理由 |
|---|---|---|---|---|
| C1 | ResponsivePaneDrawer | P09 #3 定义其「新建」于 T7，但 T5（P27 #1、P12 #6）先于 T7 且已声明「复用 P09 #3」——依赖倒置 | **T5-A 建立**，P09 #3（T7-H）转消费 | T5 在 T7 前执行；抽屉原语是 P27 移动化硬前置 |
| C2 | PaneRailChrome / CodeBlock | PaneRailChrome：§6.3 标 T7、§6.5 T5 称 T5 建、P16 #3（T9）称「新建」——三处矛盾；CodeBlock：§6.3 标 T7、§6.5 T5 称 T5 建——两处矛盾 | PaneRailChrome → **T5-A**（P27 #3/P07 #5 是首批真实消费者，P16 #3 转消费）；CodeBlock → **T7-A**（T5 无消费条目，首个消费者 P08 #4 在 T7-B） | 以「最早真实消费批次」为 owner 原则 |
| C3 | SearchInput | §6.3 标 T8 建立，但 T6（P29 #5、P31 #7、P33 #5、P34 #6）先于 T8 且声明「换共享 SearchInput（P05 #1）」——依赖倒置 | **T6-B 建立**（首个消费者 P29 #5 同批），P05 #1（T8-E）转消费 | T6 在 T8 前执行 |

**D 类——规格内部/与源码轻微漂移（不影响实施，登记知悉）**

| # | 项 | 漂移内容 | 处理 |
|---|---|---|---|
| D1 | §6.6 映射表 | P13 只标 T8（实际 T1 含 P13 #2）；P20 只标 T9（实际 T1 含 P20 #3） | 以 §6.5 条目级为准（本计划 §1.3 已按条目归属）；建议 Codex 回写主文档 §6.6 |
| D2 | P10 #7 双重归属 | T3（视图切换骨架）与 T7（#1—#9 区间）都含 #7 | canonical 归 **T3-B**（骨架批次，与 D5 #2 同改动面）；T7 各批不得重做 |
| D3 | `--topbar-h` 定义点 | §6.2 称「随 T3 壳治理」，但 T3 无消费条目；真实消费者 P05 #6/P13 #7/P21 #6 全在 T8 | 定义点定 **T8-A**（globals.css），与消费者同波次 |
| D4 | P40 #6 文件落点 | 条目挂在 P40 实施表，实际改动文件是 `tasks/agent/page.tsx`（P37 页） | 批次归 **T9-C**（与 P37 条目同批，避免两批改同文件） |
| D5 | P41 #3 类型名 | 评审称 `ServiceStatus`/`QuickLink`，实际为 `ObservabilityServiceStatus`（`observability.ts:27`）/`ObservabilityLink`（`:89`），两者均无 `url` 字段 | 按实际类型名实施，语义不变 |
| D6 | 行号微漂 | P30 SecretField 占位符评审标 `:398` 实际 `:400`；`formatDurationMs` 在 `components/viz/theme.ts` 而非 `lib/utils.ts`（P40 #5 未标路径，无冲突） | 以当前源码为准 |
| D7 | T5 评审工作量标注 | §6.5 T5 称「无后端新增」，属实（`SpaceStudioStore.uploadFile` 既有）——无漂移，确认登记 | — |

**未发现**「已等价实现导致条目可取消」的页面项；未发现需要「先纠正规格才能实施」的硬冲突（C/G 类均为归属/顺序问题，本计划已给出自洽方案）。

---

## 5. Studio 批次纪律（T5 全部 + 任何触及 studio 路径的批次）

### 5.1 ST 触发面（与 `scripts/gate.sh` studio_paths 一致）

`src/components/studio/`、`src/lib/studio/`、`src/lib/mermaid/`、`src/components/composer/`、`e2e/studio-st/` 任一改动即触发。命中批次：**T5-B、T5-C、T5-D**（另 T5-F 删除 space 旧壳不命中 studio_paths，但需 `npm run check`+build 证明）；T5-A/T5-E 不命中（hf/ 与 codeset 组件）。

### 5.2 三档纪律

1. **代码变更前**：在 `e2e/studio-st/COVERAGE.md` 为行为可见变化登记编号用例（沿用现有 A/B/C/D/R/P/V/N 组 + 新子编号），或在该批交付说明中明确「本批不新增 ST 用例」及理由（纯 UI chrome/文案类）；COVERAGE.md 本身即 studio_paths，修改后该批必跑 smoke。
   - 预定登记点：T5-B 上传门控（codeset scope 开放/personal disabled）、T5-C 模式 tab 语义与帮助浮层、T5-D toolbarActions/Lexicon 槽。
2. **实现后**：`npm run test:st:smoke`（`@smoke` 档）**fail-closed**——栈不可达即失败，绝不静默跳过；逃生阀 `CS_GATE_SKIP_ST=1` 与 `--no-verify` 同规格，须说明理由。
3. **交付前**：全量 `npm run test:st`（LLM 驱动，30—60 分钟）通过并报告，属验收硬条件（01-requirements 验收标准第 3 条）。

### 5.3 禁止破坏的写路径（红线区，任何批次不得改动语义）

- `StudioShell.tsx` `loadFailedRef` 写闸门（`:102—332`）：内容未成功加载时一切写入禁止。
- **D-1**：切文件时 in-flight 流 abort + 任务-文件绑定写入守卫（T5-C #8 只补可见性，不得重做机制）。
- **D-3**：dsl 流式半成品不落库（持久化仅在 ai-final）。
- **D-7**：切文件同步清空内容（共享层不变量）+ 空 excalidraw 显式空场景。
- 旁护：D-2（陈旧闭包）、D-4（失败不清标注）、D-5（空 d2 不发渲染）、D-6（断流即解锁）、N-1…N-4（会话持久化/恢复）全部保持绿。
- 数据卫生：ST 用例资产 `st-` 前缀并收尾清理；e2e 一律隔离端口，**严禁触碰 `:3000`**。

---

## 6. 后端缺口 v1 边界与阻塞项（绝不虚构接口）

| # | 缺口 | 前端 v1（本计划落点） | v2（后端排期，不实施） |
|---|---|---|---|
| B1 | `can_manage_runtime_config` 字段 | **阶段 1（T2-F）**：六写 mutation 403 统一锁定 + 提示；控件保持可用 | **阶段 3 阻塞单列**：能力值 true/false/unknown 三态切换须等后端字段；unknown/旧后端保留服务端授权行为，不得默认只读——**任何批次不得提前实施阶段 3** |
| B2 | 服务 canonical `url` | T9-G：scheme 白名单（http/https），非法**拒绝渲染链接且不回退**；字段缺失才 http fallback + 标注 | 后端下发 canonical url |
| B3 | artifacts `generation_run_id` 过滤 | T7-C：翻页拉全（`total` 驱动）+ 客户端过滤 + 口径说明 | query 参数 |
| B4 | paradigms `q`+分页 | T8-I：客户端过滤（300ms 防抖） | 服务端 q/分页 |
| B5 | memories `total`/`next_cursor` | T6-D：「已达 300 条读取上限」口径提示 | 真实截断语义 |
| B6 | selection token | T4-A/B/C：sessionStorage handoff（`cs-paradigm-selection/v1/`，TTL 30min） | `POST /paradigms/selections` |
| B7 | 会话按 id 查询 | T9-C（P40 #6 v1）：P37 页内 recent sessions 定位/高亮，未命中提示 | `GET /agent/sessions/{id}` 深链 v2 |
| B8 | hooks 分页 | T6-B：≤100 map / >100 virtuoso | page/page_size |
| B9 | routines batch summary | T9-E：「全局最近 50 条」口径 title | 例程维度 summary 端点 |
| B10 | 按会话吊销 | **不放假按钮**（P04 #8 登记不实施） | `DELETE /auth/sessions/{id}` |
| B11 | 忘记密码流 | **不放假链接**（T8-C 遵守） | reset 端点 + 邮件 |
| B12 | 模型池云端持久化 | T6-E：蓝图 + 版本化导入导出；`docs/backend-requests.md` 登记更新 | CRUD + 幂等迁移 |
| B13 | 非 owner fork 范式 | **不放假按钮**（P20 #7 登记不实施） | `POST /paradigms/{id}/fork` |

**阻塞项单列**：B1 阶段 3 是全计划唯一硬阻塞（仅影响 P30 #8 阶段 3 子项）；P32 #7（B12 落地）与 P40 #6 v2（B7）为后端独立排期，不阻塞任何前端批次。除上述外，任何批次不得引入虚构后端能力的 UI。

---

## 7. 验证结构与波次门禁（Codex 执行，Kimi 不运行）

| 层 | 内容 | 时机 |
|---|---|---|
| 单批 | 定向 Vitest（§2 各批测试列）、`lint`/`typecheck`、diff scope guard、禁止字符串扫描（无新增 `window.confirm`/内联三元/hardcoded 中文） | 每批 |
| 切片收尾 | `npm run check` | 每 T 完成 |
| 波次收尾 | `npm run gate`（含 OpenAPI drift + build + 条件 ST smoke） | P0（T1+T2）、T5、T7、P2（T8+T9）收尾 |
| Studio | COVERAGE 登记 → smoke（fail-closed）→ 全量 ST | §5.2 |
| e2e | `nav-alignment.spec.ts`、`module-disabled.spec.ts`（3108/3109 双态）、`not-found.spec.ts`；一律 `E2E_BASE_URL` 隔离端口，**不碰 `:3000`** | T2/T4/T8 相关批 |
| 真实端点验收 | 项目既有 `puppeteer-core` 对部署端点：截图/DOM 几何/console error/pageerror 门禁；fixed/悬浮 UI 长滚动验证遮挡 | 每波次收尾与交付前 |
| 预部署 | 隔离端口 `3108` 候选容器走真实后端，逐 route 验证 41 template + D/E 适用态（E 矩阵 11/11 在此完整执行） | 交付前 |
| cutover | 记录旧 image ID/tag → `rollback-202607192147-kimi-uiux-implementation` tag → 只重建 Compose `frontend` service（不碰 drawio/后端）→ 直连 `:3000` 与边缘 `:8000` 双验证 | 最终授权后（非本计划批次） |

---

## 8. 改动量级估算（非工期承诺）

- **批次**：63 个实施批次（T1:7、T2:6、T3:3、T4:5、T5:6、T6:8、T7:10、T8:11、T9:7），外加 Codex 侧的波次门禁与预部署/cutover 阶段（非 Kimi 批次）。
- **文件量级**：去重后约 **125—145 个文件**：
  - 新建约 50：共享组件/hook/helper 12、LoadingShell 2、not-found-recovery 1、测试文件约 30、e2e spec 2、`src/app/_components/` 1、其余 2—4。
  - 修改约 80—95：41 个 page.tsx 中约 30 个、`src/components/**` 约 25、`src/modules/**` 约 12、`src/lib/**` 约 8、`messages/*.json` 6（多批复触）、`globals.css`/`next.config.js`/`docs/backend-requests.md`/`e2e/studio-st/COVERAGE.md` 各 1—多次。
  - 删除 1 批（T5-F）：SpaceShell.tsx + 私有依赖树（≤4 个路径）。
- **零新增 npm 依赖**（全部所需库已在 package.json）；**零 OpenAPI 变更**（`observability.ts` 为手写类型）。

---

## 9. 机械自检

1. **P/D/E 集合计数**：P=41（`src/app/**/page.tsx` 实数 41）、D=5、E=11，合计 57；§1.3 映射表 57/57 有批次归属，无遗漏、无「同类页面同理」省略。
2. **每个 T 有批次**：T1—T9 → 7/6/3/5/6/8/10/11/7 = 63 批，与 §1.2 表算术一致（7+6+3+5+6+8+10+11+7=63 ✓）。
3. **重复 owner 检查**：§3 表 21 行共享件/约定（新建 15、同文件修复 2、既有复用 4），新建件各唯一建立批次（T1-A×3、T3-A、T3-B、T4-A×2、T5-A×2、T6-B、T7-A、T8-A×3、T8-B，合计 15）；4 件 owner 前移（ResponsivePaneDrawer、PaneRailChrome、SearchInput、CodeBlock）均在 §4.3-C 登记；无双重「新建」。
4. **无归属项检查**：发现 5 项规格漏编/孤立（G1—G5）已全部补登或挂起待裁决；另修正 D1—D4 归属漂移；其余 287 个 P 条目行（291 − G1—G4）+ 25 个 D 行 + 11 个 E 行按 §1.3 归属（E3/E4 含于「E1—E8」区间行）。
5. **越权写入检查**：本轮仅写入本文件（`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`）；未改任何产品代码、测试、配置、依赖、其他任务文档或评审主文档；未执行 Git 写操作/测试/build/dev server/Docker/网络请求；未使用 subagent；未触碰 `:3000` 或任何服务。
6. **Git 状态**（只读取证，见下）：active branch = `feat/202607192147-kimi-uiux-implementation`（精确匹配）；`git status --short` 仅 `?? agentic/tasks/202607192147-kimi-uiux-implementation/`（本任务目录，含本计划）；`git diff --stat` 为空（无任何已跟踪文件改动）。

**本轮共识门到此停止。等待 Codex 审计本计划（重点：§4.3 的 G1—G5 补登与 C1—C3 owner 前移裁决）并明确授权后，方可开始 T1-A 批次。**
