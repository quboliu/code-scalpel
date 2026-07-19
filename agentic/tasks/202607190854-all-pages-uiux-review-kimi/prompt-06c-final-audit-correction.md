# 批次四最终定点门禁：清除残留矛盾与错误落点

继续同一 Kimi K3 session，只编辑：

`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`

不得改其他文件，不调用子 agent，不启动服务/测试、不碰 `:3000`。这是 P31—P41 的最终定点门禁；不要重写已正确章节，只修下列残留。必须同步正文、实施表、验收、风险和顺序，不能只在摘要解释。

## 1. P31/P32 共享 Pill 与确定方案

- P31 的桌面蓝图仍写“超过 300/仅显示前 300”，与正文“等于 300 只表示命中上限”矛盾。统一为“返回达到 300 时显示已达读取上限、可能仍有更多”，不得写超过/最近/确定截断。
- `Pill` 实际同时用于 **P31 memory、P32 models、P33 skills、P34 tools**。P31 a11y、实施 #8、P32 回归、测试措辞都改为四页，不可漏 P32。
- P31 验收 #6 改为“非空 `project_id` 才有链接；空值无链接”。
- P32 删除 local 条目的方案仍写“行内两段确认或 undo toast”，未定案。定为 **8 秒 undo toast**：删除时快照 entry 及受影响的 defaults/bindings，原子清理三处引用；undo 原子恢复全部快照。实施表、验收、测试都只保留这一方案，不再出现“或”。
- P32 验收新增/改写一条，明确 config loading 显示 backend 骨架、error 显示“后端配置暂不可用”且 local 蓝图继续显示；P32 的 Pill facet 也要验收 `aria-pressed`。

## 2. P33 URL 单一真源

- 当前建议仍是 `useSearchParams` + local state + effect 同步，形成双真源并有循环风险。定案为：外层 `<Suspense>` 保留；内层直接从 `useSearchParams` 白名单**派生** `mode`，不再保留独立 mode state，也不需要同步 effect；Pill 点击只 `router.replace` 写 query，back/forward 自然重渲染。
- 风险段“`parseList` 容错语义不动”与 `{items,error}` 改造矛盾。改为“合法数组兼容保持；损坏 JSON 从静默空数组升级为可见错误”。

## 3. P34 响应式定案

- 实施/验收不能再写“横向滚动或卡片化”。定案：`<md` 使用两列信息卡（统计 2×2）；`md+` 保留高密表格，并在中等宽度用 `overflow-x-auto + min-w-[720px]`。验收写两档确定行为。

## 4. P36 hook 契约与刷新闭环

- 当前 `useUnifiedTasks.refetch` 返回 `void`（内部 `forEach(r.refetch())`），所以直接写 `Promise.all([unified.refetch(), timeseriesQuery.refetch()])` 并不会等待五源刷新。实施必须先把 `UnifiedTasksResult.refetch` 改成 `() => Promise<void>`，实现为 `await Promise.all(results.map(r => r.refetch()))`；页面再 `await Promise.all([unified.refetch(), timeseriesQuery.refetch()])`。
- `errorsBySource` 类型定为 `Partial<Record<SourceKey, unknown>>`，不是要求每个 key 都存在的完整 `Record`；区分 `unavailableSources`（error 且从无 data）与 `staleSources`（error 且有旧 data），界面文案分别是“不可用/显示旧数据”。
- P36 验收补“点击刷新会等待五源 + timeseries 全部 settle；任一失败按钮结束 pending 并显示对应来源错误”，自动轮询频率仍不改。

## 5. P37 清除旧句并单选时间源

- 删除 UX 残留“正常态页头无手动刷新按钮”和 a11y 残留“页头补手动刷新按钮”；正文只保留“按钮已存在，缺时间戳”。
- 实施 #1 不得写 `dataUpdatedAt 或 data.generated_at`。本页 `AgentObservabilityResponse.generated_at` 已确认存在，定为显示后端 `data.generated_at`；背景失败陈旧条也引用该次成功快照时间。
- 测试仍验证页面只有一个刷新按钮，不重复新增。

## 6. P38 删除伪问题并单选虚拟化

- UX 仍写“长耗时 `formatDurationMs` 需逐档验收”，但 `TaskRow.formatElapsed` 已确认支持 s/m/h。移到“值得保留”或删除，不得继续列为问题/待验收。
- 实施 #2 不得再写“react-virtuoso 或 content-visibility”。定为已有依赖 `react-virtuoso`，>100 行启用；≤100 保持普通 map，测试两档 DOM 数量/顺序。
- URL 全周期方案写明 guarded equality（只有 URL 与目标 filters 不同时才写回），避免 effect/router 循环；验收 #5 加 back/forward 与 in-place query 同步。

## 7. P39 修正真实文件与调用链

- `StatusStrip` 的真实文件是 `src/components/viz/StatusStrip.tsx`，不是 `routine-row.tsx`。实施 #5 和组件测试依赖改到真实共享文件，写明其他消费者回归。
- mutation pending/反馈会穿过 `use-routines.tsx → page.tsx → routine-row.tsx`；实施 #2 必须列齐三文件。trigger 同时补 **onSuccess 与 onError**；setState/remove 补 onError；fork 既有 toast 加 action。page 按实际 variables 形状计算行级 pending：fork `variables?.id`、trigger/remove 字符串 id、setState `variables?.id`。
- `recentRunsQuery` 错误提示/重试是页面级细条，实施 #4 必须包含 `page.tsx`；`routine-row.tsx` 只消费分组后的 cells，不负责全局 query error。

## 8. P40 移动/键盘可达与错误验收

- `title` 属性已存在只是事实，但不等于键盘/触屏可读。当前 a11y 仍把 title 当解决方案。定案：`InfoCard` 不再硬套 `AssetCard`，在本页改为同视觉语言的语义 `<dl><dt><dd>` 紧凑卡，value `break-words`/最多两行后可展开，触屏和键盘都能看到全文；同时自然消除重复“详情”typeLabel/description/tag。实施 #3、UI/a11y/验收同步改。
- 验收 #3 明确两个错误区各有 retry；有旧 data 的 background error 保留分区并标陈旧，无 data 才显示该分区错误块。
- 50 条命中上限的验收写“恰 50 才显示可能更多；少于 50 不显示”。

## 9. P41 不安全 canonical URL

- canonical `url` 字段存在但 scheme 非 `http/https` 时，必须拒绝并显示“链接配置无效”，**不能**当成缺字段回退到推导 URL；只有字段完全缺失才走现有 HTTP fallback。实施、验收和 `services-states.test.tsx` 加这一例。

## 10. 完成前强制扫描

在 P31—P41 范围内搜索并清零以下残留（正确源码事实引用除外，但正文最好零命中）：

`正常态页头无手动刷新|页头补手动刷新|dataUpdatedAt 或|或 undo|确认或|滚动或|react-virtuoso.*或|需逐档验收|P31/P33/P34 三页|routine-row.tsx.*StatusStrip|keepPreviousData|仅显示前 300|超过 300`

完成后输出：

1. 上述 9 组修正逐项结果；
2. P31—P41 最终实施+验收计数；
3. 扫描命中数；
4. `git status --porcelain` 写入边界。

不要开始 D1—D5。
