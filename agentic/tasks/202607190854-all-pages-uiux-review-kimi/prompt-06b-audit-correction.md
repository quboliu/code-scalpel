# Codex 审计退回：修正 P31—P41 的事实、实施闭环与测试落点

你刚完成 P31—P41，但 Codex 已对读页面、直接依赖、共享组件、API 类型与后端 DTO。本批**暂不放行**。继续同一 Kimi K3 session，只编辑：

`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`

不得改其他文件，不调用子 agent，不启动服务、不碰 `:3000`，不实际执行测试。保留 P01—P30 和 D1 之后的占位。本轮把以下问题逐项改成确定、可直接实施的结论；不要只在末尾加勘误，必须改正文、实施表、验收、风险与顺序中的旧句。

## 全批共同门禁

1. `src/components/tack/Pill.tsx` 已复核：当前只有 `<button>` + active class，**没有 `aria-pressed`**。删除 P31/P33/P34 的“需验收”表达，明确把语义修复落在共享 `Pill.tsx`，并写清 P31—P34 的回归面。
2. P31—P41 每页必须给出确定的 Vitest/e2e 文件落点；可在实施表新增“测试”一行。建议命名必须符合现有 `src/__tests__/tack/`、`src/__tests__/tasks/` 结构；P35 沿用已存在的 `e2e/nav-alignment.spec.ts`。不得只写“补测试”。
3. 清除本批所有“需验收/未确认/如 N/或 A 或 B/视情况”等悬空方案；需要二选一时由你根据源码定案。
4. 修订后完整 UI 页仍须 ≥6 项实施 + ≥6 项独立验收，P35 ≥2+4；测试行可以新增但不能拿测试行掩盖正文改动不足。

## P31 `/tack/memory`

1. `line-clamp-2` 只做视觉截断，完整文本仍在 DOM，不能写“截断部分对读屏不可达”。保留“视觉用户缺全文入口”的真实问题与展开方案。
2. 返回长度等于 300 只证明**命中单次读取上限**，不能证明后端还有更多，也没有证据保证是“最近 300”。提示定为“本次已达到 300 条读取上限，可能仍有更多”，直到后端返回 `total/next_cursor` 才能说截断。验收同步改。
3. `AgentMemoryEntry.project_id?: string` 是可选字段；链接只在非空 project id 时渲染，不能为 user memory 造空链接。
4. `Pill` 的 `aria-pressed` 缺口按共享事实改实，并给测试 `src/__tests__/tack/pill.test.tsx` 或页面测试中的确定断言。
5. 新增确定页面测试落点，例如 `src/__tests__/tack/memory-page.test.tsx`，覆盖错误≠空态、300 上限措辞、可选项目链接、展开与焦点恢复。

## P32 `/tack/models`

1. `configQuery` 当前只取 `data`，没有 loading/error UI：初始只显示 local 条目，后端 generation/embedding 后到；查询失败也静默只剩 local，用户可能误以为“后端没有配置”。补分区 loading/error，保持 local 蓝图仍可看/可备份，但明确“后端配置暂不可用”。
2. 顶部现有“云端同步上线后自动迁移”是尚无实现契约的承诺。改建议为：现阶段文案不承诺自动迁移；显示“云端同步尚未上线，上线前将提供迁移工具”，直到后端批量迁移 API 与幂等策略落地。
3. 导入/导出定为**版本化 schema**，例如 `{version:1,pool,defaults,bindings}`；导入先校验 id/capability/function-point/param shape，预览差异并确认后原子覆盖，拒绝未知版本/畸形字段，不能笼统写“JSON 校验后写三个 key”。
4. 全局 React Query `staleTime: 60s` 已由 `CLAUDE.md/providers` 基线确认，可保留缓存复用结论，但不要说查询失败时 local 与 backend 可自然区分——现状没有错误提示。
5. 新增 `src/__tests__/tack/models-page.test.tsx`，覆盖后端 loading/error 与 local 独立展示、版本化导入拒绝/成功、backend 条目不可删、暂存语义。

## P33 `/tack/skills`

1. 修正 `?mode=` 缺陷描述：全页 reload 或从 P35 落地重新 mount 时当前 initializer 能正确读取；真实缺口是 UI 切 mode 不写 URL，以及组件保持挂载时的 in-place query/back-forward 变化不会同步。删除“手改 URL/再进一次 redirect 也不更新”的错误例子。
2. 若采用 `useSearchParams`，必须保留/新增明确 `Suspense` 边界，避免 Next production build 的 CSR bailout 门禁。定案到具体结构（例如同一 `page.tsx` 的 outer `<Suspense>` + inner client component，或拆确定文件），不可只写“useSearchParams + router.replace”。
3. `parseList` 当前把合法空数组和 JSON 损坏都变成 `[]`。若要显示“步骤数据异常”，实施必须把 parser 改成可区分 `{items,error}` 的返回，不可只改展示。
4. 将共享 `Pill aria-pressed` 修复纳入本页回归。
5. 新增 `src/__tests__/tack/skills-page.test.tsx`，覆盖 P35 初始落地、切换写 URL、back/forward 同步、非法 mode、query error、损坏 steps、disclosure aria。

## P34 `/tack/tools`

1. `title` 属性不是可靠的键盘 tooltip，当前 RO/∥ `<span>` 也不可聚焦。定案为可见图例 + 徽章内 `sr-only` 全称/确定 `aria-label`，不要再验收“聚焦 title 显示”。
2. `Pill` 共享语义修复纳入回归；保留 `toolI18n` 已有 fallback，不重复造本地化。
3. 新增 `src/__tests__/tack/tools-page.test.tsx`，覆盖错误≠空态、移动结构/横滚、disclosure、徽章全称、无统计与零调用。

## P35 `/tack/workflows`

1. 注释里的“301 语义”不是当前真实 HTTP 状态；客户端 `router.replace` 没有 HTTP 301/307。正文明确这个区别。改为服务端 `redirect()` 后才是 Next 的 307 语义。
2. P33 当前 initializer 已足以让首次 P35 落地进入 strategy；P33 双向 URL 修复是增强与回归面，不是 P35 服务端 redirect 的功能前置。依赖/风险措辞同步改。
3. 保持现有 `e2e/nav-alignment.spec.ts` 精确测试落点与 2+4。

## P36 `/tasks`

1. `useUnifiedTasks` 的真实 fail-soft：只要五个 query 任一有 data，返回的 `error` 就是 `null`；因此部分来源失败会静默。P36 另有同 queryKey 的 `overviewQuery/agentQuery`（共享缓存、不额外请求）与 `timeseriesQuery`，可以看到三者状态，但 active-sessions/profile/routine 等部分失败仍需 hook 暴露。把实施 #1 扩到 `src/lib/tasks/useUnifiedTasks.ts`，返回确定的 `errorsBySource`/`staleSources`，页首与分区显示部分失败而保留已有数据。
2. 当前刷新按钮只调用 `unified.refetch()`，会刷新五个合流 query，**不会刷新独立的 timeseriesQuery**。定案：按钮改为并行 `Promise.all([unified.refetch(), timeseriesQuery.refetch()])`，或若因成本不刷趋势则按钮必须明确叫“刷新实时数据”并显示趋势 5 分钟口径。优先采用前者（用户主动刷新应覆盖全页），保持自动轮询预算不变。
3. 新增 `src/__tests__/tasks/overview-page.test.tsx` 与 `src/__tests__/lib/use-unified-tasks.test.ts`，覆盖部分来源失败、手动刷新含 timeseries、15s/3s 自动频率未改、status 深链出口。

## P37 `/tasks/agent`

1. 当前 `PageHeader` **正常态已经有刷新按钮**（`page.tsx:45—55`）。删除“正常态无按钮/新增按钮”的错误结论；实施 #1 只补 `dataUpdatedAt/generated_at` 时间戳并保留已有刷新。
2. 当前 `if (error || !data)` 会在 background refetch 失败且缓存 data 仍在时用整页错误替换可用旧数据。改为：无 data 才整页错误；有 data + refetch error 时保留页面并显示 amber 陈旧条，使用 `dataUpdatedAt`。
3. 限流算术改准：单 query 每 5s = 0.2 req/s，是“打满、零余量”，不是数学上的“超支”；焦点 refetch、多 tab 或同用户其他观测页才会造成超额。15s 结论仍保持不动。
4. 删除把 `key={i}` 改成 `wf.sequence.join('→')` 的方案：两个相同序列会产生重复 key，反而更坏；当前静态无局部状态的索引 key 没有用户可见缺陷。#4 只处理长链换行（相邻 token+箭头不可拆）与 list 语义，或换成另一个真实独立问题。
5. 新增 `src/__tests__/tasks/agent-page.test.tsx`，覆盖已有刷新不重复、时间戳/陈旧条、长链、重复序列零 key warning、错误恢复、成功率 tone。

## P38 `/tasks/all`

1. `useUnifiedTasks` 不是“任一失败整页错误”：有任一 data 时会把 error 归 null，真实缺口是**部分来源失败静默**。接 P36 的 `errorsBySource/staleSources` 在列表页显示“部分来源不可用”，全部无 data 才用整页错误。
2. `stopTask` 当前在 hook 内返回同步 boolean，`api.agent.cancel(...).catch(() => {})` **吞掉错误**并立即 invalidate；原表只改 page/TaskRow 无法实现 pending/失败。定案为在 `src/lib/tasks/useUnifiedTasks.ts` 用可观测 async mutation（按 `${kind}:${id}` 识别 pending），成功后 invalidate，失败向页面返回；再由 `all/page.tsx` + `task-row.tsx` 做行内确认/pending/error。不得吞错。
3. 删除实施 #6：“长耗时分档”当前 `TaskRow.formatElapsed` 已真实支持 s/m/h，不是待改项。用上述 partial-source 或 stopTask 根修占据独立实施项；保持 ≥6+6。
4. URL 状态实施要利用本页已有 `<Suspense>`，同时处理初始化、UI 写回与 back/forward/in-place query 同步，不能只有 initializer。
5. 新增 `src/__tests__/tasks/all-page.test.tsx`、`src/__tests__/components/task-row-stop.test.tsx`、共享 hook 测试，覆盖 status 深链、URL 同步、部分失败、取消失败不吞错、行级 pending、虚拟化阈值。

## P39 `/tasks/routines`

1. 删除“N 条例程并行/线性请求”的错误结论。真实实现是**一次** `api.routines.recentRuns(50)`，再按 `routine_id` 在前端分组，零 N+1。真实局限是这 50 条是全局近期运行，不保证每条例程都有自己的最近 N 条。
2. `recentRunsQuery` 的失败没有暴露到页面，会静默变成所有 StatusStrip 消失；实施 #4 改为暴露并显示“运行格暂不可用”，并把“全局最近 50 条”口径写清。需要每例程完整摘要时列后端 batch summary 请求，不设虚构阈值 N。
3. `StatusStrip` 已有 `role="img"`、每格 `title`，不是待核实；真实 a11y 缺口是总 `aria-label` 只有“近 N 次”，没有成功/失败/运行中汇总。共享组件改为含分布摘要。
4. fork 当前**已有成功 toast**；升级项应写“在既有 toast 增加查看副本 action”。trigger 目前没有 onSuccess/onError/invalidate；setState/remove 也没有 onError toast，不能写“失败 toast 已有”。
5. 全局 `mutation.isPending` 会锁所有行；用 `mutation.variables` 的 id/`routine.id` 精确到行，触发成功后 invalidate `routine-recent-runs`。
6. 新增 `src/__tests__/tasks/routines-page.test.tsx` 与 `src/__tests__/components/status-strip.test.tsx`，覆盖全局 50 口径、partial error、行级 pending、trigger/fork feedback、ConfirmDialog、CreateForm alert。

## P40 `/tasks/routines/[id]`

1. 删除 `placeholderData: keepPreviousData`：同 queryKey 返回页面时 React Query 全局 60s cache 已可直接显示；dynamic id 改变时 keepPreviousData 还可能把上一条例程短暂显示在新 id 下，违反数据诚实。
2. 两个错误块目前没有 retry action。用“各分区 retry + background refetch 失败保留旧数据并标陈旧”替代 #2，保持两查询互不拖垮。
3. `AssetCard.titleText` 已确认渲染到 `<h3 title={titleText}>`，删除“未确认/验收其是否”的表达；可保留移除重复“详情”角标。
4. RunRow 耗时当前固定 `(duration_ms/1000).toFixed(1)s`，长运行会显示数千秒。新增复用 `formatDurationMs` 的实施项与验收（这是 P40 的真实时间单位缺口）。
5. 50 条只证明命中上限，提示用“本次显示上限 50 条，可能仍有更多”，不能断言存在更多。
6. session 深链分两级写清：v1 `/tasks/agent?session=<id>` 在 P37 已加载的 recent session 中定位/高亮；若要保证任意历史 session 可达，再登记后端按 id 查询端点。后端请求落在 `docs/backend-requests*.md`，不是写成“`api.routines`”。
7. 新增 `src/__tests__/tasks/routine-detail-page.test.tsx`，覆盖 trigger/state mutation、双分区 retry/stale、dynamic id 不串旧数据、长时长、50 上限、trace link。

## P41 `/tasks/services`

1. 当前 `if (error || !data)` 在 background refetch 失败且有缓存 data 时会**整页切成错误态**，不是“继续显示陈旧健康而无提示”。根修仍是无 data 才整页错误；有 data + error 时保留卡片并显示陈旧 amber 条，正文按真实现状改。
2. 删除“沿用 `window.location.protocol`”方案。页面是 https 不代表 Prometheus/Grafana/Neo4j/MinIO 各端口提供 TLS；盲改会把可用 HTTP 端点变成坏 HTTPS 链接。根本方案：后端 `code-scalpel/pkg/api/observability/dto.go` 的 `ServiceStatus/QuickLink` 增加配置来源的 canonical `url`（前端类型 `src/lib/api/types/observability.ts` 同步），前端仅接受 `http/https` 安全 scheme 并优先使用；字段缺失时 v1 保留当前 `http://hostname:port` fallback 并明确显示 HTTP，不静默猜协议。
3. “mixed content”措辞改为“协议/TLS 暴露不一定与页面一致、可能产生不可达或降级警示”；顶层新窗口导航不能笼统写成浏览器 active mixed-content block。
4. 限流同样写准：单 query 5s 是打满 0.2/s、零余量，15s 保留余量。
5. 扩展既有 `src/__tests__/tasks/services-i18n.test.tsx`，新增 `src/__tests__/tasks/services-states.test.tsx`，覆盖初始错误、background stale、canonical https/canonical http/无 url fallback、排序与外链 aria。

## 完成前自检与回报

1. 逐项报告上述修正是否完成，不能只说“已处理”。
2. 输出 P31—P41 最终实施项+验收项计数。
3. 搜索 P31—P41 的 `需验收|未确认|按例程.*请求|keepPreviousData|window.location.protocol|sequence.join|正常态无手动刷新|5s.*超支`，除明确解释“为何删除旧方案”的正文外应零命中；最好直接改正文到零命中。
4. `git status --porcelain` 确认只在任务目录；只输出修订摘要，不开始 D1—D5。
