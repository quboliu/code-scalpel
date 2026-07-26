# T9-C / P36、P37、P40#6 — Tasks 总览与 Agent 会话页实施报告（仅桌面）

分支：`feat/202607192147-kimi-uiux-lane-c-t9c-tasks-agent-r2`（开工前已核对，非此分支不写的护栏满足）。
范围：P36 #2—#6、P37 #1—#3/#5—#8、P40 #6 v1（依据 `06-kimi-implementation-plan.md` §2.9 T9-C 与评审 §P36/P37/P40 文件级实施表；P40 #6 文件落点在 P37 页，§4.3-D4 归本批）。
基线：T1-A（Donut 汇总 aria-label）、T1-E（`errorsBySource`/`unavailableSources`/`staleSources` + `refetch: () => Promise<void>`）、T1-F（agent 页 `error && data` 陈旧条）已在分支上就位，本批只消费、不重做。

## 0. 审计返修（撤回新增移动端断点）

**事实更正**：本报告首版标题称「仅桌面」，但 Codex 审计确认 T9-C 实际新增了移动端/响应式断点，违反用户「不做移动端专项」约束——「未新增移动端」的说法不成立，特此更正。已证实的本批新增断点：`tasks/agent/page.tsx` 三处汇总卡网格的 `sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5`，以及 `tasks/page.tsx` 的 `sm:inline`、`md:grid-cols-3`、`2xl:grid-cols-6`（审计 prompt 中两文件的归属写反，按类名实际落点执行）。

**返修内容**（仅写两页面、直接测试与本报告）：

- `tasks/agent/page.tsx`：三处（Suspense fallback、加载骨架、成品网格）`AssetGrid className="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"` → 普通 `<div className="grid grid-cols-5 gap-4">`，5 张汇总卡桌面一行排布的既有设计不变，无任何断点变体。
- `tasks/page.tsx`：KPI 网格 `grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6` → `grid grid-cols-6 gap-3`（6 张 KPI 桌面一行）；「更新于」时间戳去掉 `hidden sm:inline`，直接常显（桌面设计本就显示）。
- `src/__tests__/tasks/overview-page.test.tsx`：原断言 `2xl:grid-cols-6` 的用例改为断言固定 `grid-cols-6` 且网格 class 不携带任何 `sm:/md:/lg:/xl:/2xl:/max-*:` 变体。
- 保留项（均为 T9-C 之前既有的桌面布局断点，非本批新增，`git diff HEAD` 可证，不在审计清单内）：`tasks/page.tsx` 趋势/分布区 `xl:grid-cols-3`、`xl:col-span-2`、`xl:grid-cols-2`；`tasks/agent/page.tsx` 双 Panel 区 `xl:grid-cols-2` 与 Token 卡 `sm:grid-cols-2 lg:grid-cols-2`。删除它们会破坏既有桌面设计，超出本次返修范围。

**返修后实跑结果**：定向 `overview-page / agent-page` 2 files / **15 tests 通过**；`src/__tests__/tasks` 全目录 9 files / **42 tests 通过**；`npm run typecheck` 零错误；定向 ESLint（2 页面 + 1 测试）0 errors / 0 warnings；`git diff --check` 通过。

§1 中 P36 #6、P37 #6 两行与 §3 测试条目已按返修后实况改写，其余条目不受影响。

## 1. 逐条映射

### P36 `/tasks`（`src/app/(dashboard)/tasks/page.tsx`）

| # | 条目 | 实施 | 源码证据 |
|---|---|---|---|
| 2 | 「更新于」时间语义 | `toLocaleTimeString()` 直出 → `formatDate(unified.generatedAt, locale)`（跨天带日期，既有共享工具）+ 相对后缀「N 秒前/N 分钟前/刚刚」。页内新增纯函数 `relativeUpdateLabel`（Invalid Date 防护返回空串，>1h 只留绝对时间）+ 5s `setInterval` 重算节拍（仅驱动文案，不触碰任何轮询预算） | `tasks/page.tsx:26—37`（helper）、`:55—60`（ticker + updatedRelative `:183`）、`:194—198`（渲染，`data-testid="monitor-updated-at"`） |
| 3 | 停滞出口 | `stalledTasks.length > 8` 时列表底部渲染「查看全部 N 条停滞 →」链接至 `/tasks/all?status=stalled`（与 KPI 卡同落点），`data-testid="monitor-stalled-view-all"`；≤8 条不渲染 | `tasks/page.tsx:316—327` |
| 4 | 运行列表约束 | `unified.running.length > 8` 时容器加 `max-h-[480px] overflow-y-auto pr-1`，并补 `tabIndex={0}` + `aria-label`（键盘可滚）；≤8 条保持原样无内滚、无多余 tab 停点 | `tasks/page.tsx:291—304`（`data-testid="monitor-running-list"`） |
| 5 | Donut aria-label | 共享件 `src/components/viz/Donut.tsx` 已在 T1-A 落地汇总描述（total + 各项 label/value/百分比），本页继续传 `centerLabel`，零改动；由既有 viz 测试与页面回归钉住 | `src/components/viz/Donut.tsx:16—26` |
| 6 | KPI 网格 | 固定 `grid grid-cols-6 gap-3`，6 张 KPI 桌面一行；**返修后无任何响应式断点**（首版误加 `md:grid-cols-3 2xl:grid-cols-6`，已撤回，见 §0） | `tasks/page.tsx:213` |

### P37 `/tasks/agent`（`src/app/(dashboard)/tasks/agent/page.tsx`）

| # | 条目 | 实施 | 源码证据 |
|---|---|---|---|
| 1 | 单一 `generated_at` 时间源 | 页头既有刷新按钮旁加「更新于」时间戳，复用既有六语 key `observability.lastUpdated` + `formatDate(data.generated_at, locale)`；T1-F 陈旧条引用同一 `data.generated_at`，全页唯一时间源；未新增按钮 | `agent/page.tsx:84—88`（`data-testid="agent-updated-at"`）；陈旧条 `:150—154` |
| 2 | 成功率 tone 阈值 | `≥0.9 good`、`<0.6 warning`、其余 default，与 P36 KPI 同规则；`sessions_total === 0` 时强制 default（沿用 P36 反误导注释语义，0 会话不渲染 0% 橙色警示）。`MetricCard` 透传 `tone`/`testId` 到 `StatTile` | `agent/page.tsx:134—137`、`:139—147`、`:343—362` |
| 3 | 表格语义 + 阈值说明 | 工具统计表与最近会话表全部 `<th>` 补 `scope="col"`；工具统计表非空时表下加脚注 `agent.obs.errorRateThresholdNote`（六语：「错误率超过 5% 的工具以红色标出。」等），与 `error_rate > 0.05` 代码阈值逐字对应 | `agent/page.tsx:172—176`、`:203—205`、`:291—298` |
| 4 | 陈旧保留 | T1-F 已落地（仅 `!data` 整页错误；`error && data` 保留 + amber 条），本批零改动，既有测试回归通过 | `agent/page.tsx:112—129`、`:150—154` |
| 5 | Donut aria-label | 同 P36 #5，T1-A 共享件已落地，本页 `centerLabel="tokens"` 进入汇总 label，零改动 | `src/components/viz/Donut.tsx:16—26` |
| 6 | 汇总卡网格 | 固定 `<div className="grid grid-cols-5 gap-4">`，5 卡桌面一行，加载骨架、成品网格、Suspense fallback 三处同构；**返修后无任何响应式断点**（首版误加 `sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5`，已撤回，见 §0） | `agent/page.tsx:41`、`:102`、`:157` |
| 7 | 测试 | 见 §3 | `src/__tests__/tasks/agent-page.test.tsx` |
| 8 | 工作流链不拆分组 | 相邻工具名+箭头单元加 `whitespace-nowrap`（长链整体 wrap，箭头不再与工具名拆行）；箭头装饰性 `aria-hidden`（序列语义由 DOM 顺序承担）；`key={j}` 按评审定案保留 | `agent/page.tsx:238—247` |

### P40 #6 v1 会话深链（落点 `src/app/(dashboard)/tasks/agent/page.tsx`）

- `useSearchParams()` 读 `?session=<id>`，页面默认导出改为 `Suspense` 包裹（Next 15 必需，fallback 与加载骨架同构）——`agent/page.tsx:35—53`。
- 命中：`data.recent` 内存在该 id → 行 `bg-sky-50` 高亮 + `aria-current="true"` + `data-testid="agent-session-highlight"`，表上渲染 `role="status"` 定位提示 `agent.obs.sessionLocated`（含 id）；`useEffect` 对该行 `scrollIntoView({ block: 'center' })`（auto 瞬时滚动，无动画，reduced-motion 无特判需要；`?.` 调用兼容 jsdom）——`agent/page.tsx:70—75`、`:274—281`、`:303—313`。
- 未命中：`TaskDataHealthNotice variant="stale"`（`role="status"` amber 条）提示 `agent.obs.sessionNotInRecent`（含 id，「不在最近会话列表中，可能已超出最近窗口」），不伪造空行、不静默——`agent/page.tsx:278—281`。
- 无参数：零深链 UI。
- **未虚构后端**：仅在已加载的 recent 列表内定位，不引入任何按 id 查询会话的 API 调用。

## 2. 状态诚实与无障碍矩阵

| 场景 | 行为 |
|---|---|
| 加载 | agent 页 5 卡 + 大 Panel 骨架（与成品网格同构）；overview 趋势区 160px 骨架（既有） |
| 无缓存错误 | agent 页整页 EmptyState + error.message + retry（既有，回归测试钉住） |
| 背景刷新失败（有旧 data） | agent 页保留内容 + amber 陈旧条（T1-F），时间戳与陈旧条同引 `generated_at`；overview 页来源健康双细条（T1-E） |
| 空 | 工具统计/工作流/会话 EmptyInline、趋势「暂无趋势数据」、运行中 EmptyState（均既有，未回退） |
| 陈旧/截断诚实 | 停滞 >8 才出现「查看全部 N 条」；会话深链未命中明确提示而非冒充 |
| 键盘/ARIA | 运行列表内滚时 `tabIndex=0`+`aria-label`；全部 `<th scope="col">`；高亮行 `aria-current`；定位/未命中均 `role="status"`；Donut 汇总 aria-label（T1-A） |
| 对比度 | 仅复用既有色板（amber 条、sky-50/700、TONE_TEXT 既有 good/warning 色），无新增低对比组合 |
| reduced-motion | 未新增任何动画；滚动为瞬时 auto；既有 `animate-spin`/`animate-pulse` 未动 |
| 轮询预算 | observability 15s ×3 + active-sessions 3s + timeseries 一次性（staleTime 5min）全部未动；测试断言 `refetchInterval: 15000` 与 `useUnifiedTasks({ liveInterval: 3000 })` |

## 3. 测试

- 新建 `src/__tests__/tasks/overview-page.test.tsx`（6 例）：formatDate 时间戳 + 相对后缀；`liveInterval: 3000` 契约；停滞 >8 出口链接（href + 计数文案）；≤8 无出口；运行列表 >8 内滚（class/tabIndex/aria-label）与 ≤8 还原；KPI 网格固定 `grid-cols-6` 且无 `sm:/md:/lg:/xl:/2xl:/max-*:` 断点变体（返修后口径，见 §0）。
- 扩展 `src/__tests__/tasks/agent-page.test.tsx`（新增 7 例，保留 T1-F 2 例）：`generated_at` 时间戳；成功率四档 tone（0.95/0.5/0.75/0 会话）；`th scope="col"` + 5% 阈值脚注；长链 `whitespace-nowrap` 单元 ×6 且重复序列无 React key 告警；深链命中（located status + 高亮行 aria-current + scrollIntoView `{block:'center'}`）；深链未命中提示；无参数零深链 UI。
- 结果（返修后实跑，全部串行执行）：
  - 定向：`overview-page / agent-page` 2 files / **15 tests 通过**；
  - 回归：`src/__tests__/tasks` 全目录 9 files / **42 tests 通过**；
  - `npm run typecheck`（`tsc --noEmit`）：零错误；
  - 定向 ESLint（2 页面 + 1 测试文件）：0 errors / 0 warnings；
  - `git diff --check`：通过；
  - 六语同构/占位扫描（JSON 深比较 vs HEAD）：每种语言精确只新增 `agent.obs.errorRateThresholdNote / sessionLocated / sessionNotInRecent` 三个非空 key，`{id}` 占位六语一致，无删除、无其他变更——PASS（返修未触碰 messages/）。

## 4. i18n 决策

- Agent 页（`t()` 驱动）：新增 3 个 key × 6 语言（zh/zh-TW/en/ja/ko/ru），`observability.lastUpdated` 为既有 key 复用零新增。
- Overview 页：整页既有文案均为页内 `zh ? :` 双语硬编码（无 `t()` 消费），新增文案（相对时间、查看全部、滚动 aria-label）遵循同文件惯例内联 zh/en；整页迁移六语不在本批范围。

## 5. 风险与发现（移交 Codex）

1. **P36 #7 页面侧未闭环（T1-E 残留，非本批条目）**：hook 侧 `refetch: () => Promise<void>` 已由 T1-E 落地，但页面刷新按钮仍为 `onClick={() => unified.refetch()}`，未 `await Promise.all([unified.refetch(), timeseriesQuery.refetch()])`。本批范围为 P36 #2—#6，未代改，请 Codex 裁决归属。
2. **B7 v2 后端登记缺失**：评审 P40 #6 v2 要求向 `docs/backend-requests.md` 登记「按 id 查询会话」端点；经核该文件当前无 B7 条目。本批白名单不含该文件，未写入；v1（页内定位）已完整交付，登记请由编排方补。
3. `node_modules` 为本批为执行测试按既有车道惯例软链主仓 `code-scalpel/node_modules`（git status 中 `?? node_modules`），非内容改动。
4. 工作流链箭头新增 `aria-hidden`：序列语义由 DOM 顺序承担，读屏不再逐个播报「箭头」；如评审希望保留播报可回退此行。
5. 成功率 0 会话中性化（`sessions_total === 0` → default tone）是对评审「与 P36 KPI 同规则」的完整对齐（P36 注释明示 0 会话不渲染警示色），值显示保持后端原值 `0.0%`，未改为 `—`。

## 6. 写入清单（与白名单逐项核对）

```
 M messages/en.json                              （+3 行，agent.obs 三 key）
 M messages/ja.json                              （+3 行）
 M messages/ko.json                              （+3 行）
 M messages/ru.json                              （+3 行）
 M messages/zh-TW.json                           （+3 行）
 M messages/zh.json                              （+3 行）
 M src/__tests__/tasks/agent-page.test.tsx       （扩展，白名单「其直接测试」）
 M src/app/(dashboard)/tasks/agent/page.tsx      （白名单）
 M src/app/(dashboard)/tasks/page.tsx            （白名单）
?? src/__tests__/tasks/overview-page.test.tsx    （新建，白名单「其直接测试」）
?? agentic/.../reports/t9c-tasks-agent-implementation.md （本报告）
?? node_modules                                 （测试用 symlink，见 §5.3）
?? agentic/.../prompts/prompt-111-t9c-tasks-agent-desktop.md （Codex 预置本 prompt）
```

禁止项核对：共享 Donut/API/hook/路由/全局 CSS/配置/Docker 零改动；未触碰 T9-D—G 文件与 main；无 commit/push/merge/deploy/端口/外网/子 agent。T9-C 到此完成，不开始 T9-D。
