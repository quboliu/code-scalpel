# Lane C · T6-A — P28 `/tack` 总览页精修报告

- 分支：`feat/202607192147-kimi-uiux-lane-c-t6a-tack-overview`
- 范围：仅 T6-A（P28 全 #1—#6）；未触碰 T6-B 及以后批次。

## 变更文件

| 文件 | 变更 | 归属 |
|---|---|---|
| `src/components/viz/StatTile.tsx` | 新增 `loading?: boolean` prop；loading 时渲染等尺寸骨架（`aria-busy="true"`、稳定 `data-testid="<testId>-skeleton"` / 缺省 `stat-tile-skeleton`），不渲染 value/hint，href 包装保留 | 本批（Kimi） |
| `src/app/(dashboard)/tack/page.tsx` | 查询状态聚合（`isAnyLoading`/`failedQueries`）；失败页首 `ErrorState variant="inline"` 信息条（zh/en 内联文案 + 安全 error message + 重试调用全部失败查询的 `refetch()`）；KPI 逐块透传 `loading`；strategy 深链；flags `#flags` 锚；`formatDate` 时间戳；最近变更初始加载骨架；派生数组（tools/skills/freeform/workflows/memories/hooks）`useMemo` 化，消除 exhaustive-deps 警告 | 本批（Kimi，含修正轮） |
| `src/__tests__/tack/overview-page.test.tsx` | 新建，6 条断言 | 本批（Kimi） |
| `src/__tests__/viz/stat-tile.test.tsx` | 新建，3 条断言 | 本批（Kimi） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-47-t6a-tack-overview.md` | T6-A 编排任务书（未跟踪文件） | T6-A 编排产物（Codex） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6a-tack-overview.md` | 本报告 | T6-A 产物（Kimi） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/commands.md` | 审计日志更新 | **Codex 维护**，Kimi 未编辑 |

## P28 条目映射

- **#1 strategy 深链**：Workflows KPI `href` 与最近变更中 `execution_mode === 'strategy'` 条目均指向 `/tack/skills?mode=strategy`；本批不再出现 `/tack/workflows` 链接（测试钉住 2 处）。
- **#2 StatTile 骨架 loading**：`loading` prop + 骨架块 + `aria-busy`，不渲染 `0`/`—` 假终值；页面五个数据源分别透传（tools/skills×2/memory/hooks/config）。
- **#3 查询失败页首信息条 + 重试**：任一 `isError` → 页首 inline `ErrorState`（`role="alert"`），列出失败分区名、归一化安全错误信息，Retry 逐个调用失败查询 `refetch()`；成功/缓存分区照常渲染（测试钉住）。
- **#4 `formatDate`**：最近变更时间戳改用 `formatDate(entry.at, locale)`（`src/lib/utils.ts:9`），排序仍按绝对时间戳；测试用确定性桩输出断言，不依赖系统 locale/时区。
- **#5 KPI 网格 + `#flags`**：网格类名未动（`grid-cols-2 md:grid-cols-3 xl:grid-cols-6`）；Feature flags KPI `href` 改为 `/tack/llm#flags`，计数逻辑不变（测试钉住 `1/2`）。
- **#6 Donut**：T1-A 已修，本页继续消费 `Donut`，未改动该组件。

## 自检结果

| 命令 | 结果 |
|---|---|
| `git status --short --branch` | 分支正确 `feat/202607192147-kimi-uiux-lane-c-t6a-tack-overview`；`commands.md`（M）为 Codex 审计日志，非 Kimi 编辑；`prompt-47` 为 T6-A 编排产物（Codex），均已列入上方变更文件表 |
| `git diff --check` | 通过（无空白错误；修正轮复跑同样通过） |
| `npm run test -- src/__tests__/tack/overview-page.test.tsx src/__tests__/viz/stat-tile.test.tsx` | 2 文件 9 测试全绿（修正轮复跑同样 9/9） |
| `npm run test -- src/__tests__/tack` | 7 文件 30 测试全绿（修正轮复跑同样 30/30） |
| `npm run typecheck` | 通过（tsc --noEmit 无输出；修正轮复跑通过） |
| `npm run lint` | **`/tack/page.tsx` 零警告**（修正轮消除 4 条 exhaustive-deps「logical expression」警告）；其余文件仍有少量既有警告（`useGraphState.ts`/`StudioShell.tsx`/`useUnifiedTasks.ts`/`DiagramDetailDrawer.tsx`/`list-page.tsx`），非本批范围 |
| `npm run check` | 全量 196 文件 1080 测试全绿（修正轮复跑同样 1080/1080；日志中 `Error: boom` 为 error-boundary 测试的故意抛错输出） |
| `npm run build` | 通过（exit 0；`/tack` 路由 11.6 kB 正常产出） |
| 占位符扫描（`TODO|TBD|PLACEHOLDER|待补|同上|略|后续再说`） | 源码/测试变更文件（`tack/page.tsx`、`StatTile.tsx`、两个新测试）零命中；本报告因自检表内字面列出扫描模式本身，把报告纳入同一 `rg` 命令时会自匹配该行，属预期行为，非占位符残留 |

## 修正轮记录（Codex 审计后）

1. **exhaustive-deps 警告根治**：`tools/skills/memories/hooks` 的 `?? []` 回退表达式每渲染新建数组，抖动下游 `useMemo` 依赖。现将六个派生数组（含 `freeform`/`workflows`）包入 `useMemo`，依赖钉在稳定的 `query.data` 上；行为不变，未 suppress ESLint。`npm run lint` 确认该文件警告清零。
2. **报告措辞修正**：变更文件表补齐 `prompt-47`（T6-A 编排产物）与本报告，并标明 `commands.md` 为 Codex 维护的审计日志（Kimi 未编辑）。

## Codex 独立终审

以下为 Codex 审计侧独立复跑的最终结果（与 Kimi 自检一致）：

- `git diff --check`：通过。
- 定向测试 `npm run test -- src/__tests__/tack/overview-page.test.tsx src/__tests__/viz/stat-tile.test.tsx`：2 文件 / 9 测试全绿。
- Tack 回归 `npm run test -- src/__tests__/tack`：7 文件 / 30 测试全绿。
- `npm run typecheck`：通过。
- `npm run lint`：通过；修正后 `/tack/page.tsx` 零警告；残留警告均为既有无关文件。
- `npm run check`：通过；196 文件 / 1080 测试全绿；`boom: canvas/ai panel` 输出为 error-boundary 测试的故意抛错。
- `npm run build`：通过；`/tack` 路由产出 11.6 kB；构建仅含既有无关 lint 警告。
- 链接扫描：`/tack/page.tsx` 已无 `/tack/workflows`；strategy 链接均为 `/tack/skills?mode=strategy`；feature flags 为 `/tack/llm#flags`；最近变更时间戳走 `formatDate(entry.at, locale)`。

## 明确未做（非目标）

- **T6-B**：未创建 `SearchInput`。
- **T6-C**：未编辑 `tack/llm/page.tsx`；`#flags` 锚目标行为由 T6-C 落地，本批只改链接侧。
- **T6-H**：未编辑 `tack/workflows/page.tsx`（服务端 redirect 归 T6-H）。
- **Donut**：未改 `src/components/viz/Donut.tsx`。
- 未改 `messages/*.json`：新文案按页面既有内联 zh/en 三元模式（沿页面现状，与既有风格一致）。

## 剩余风险

- 页首信息条的 zh/en 文案为内联三元，若后续 T6-C/T8 类批次推进 i18n 收编，需把这两条（title/description/retryLabel）一并迁入 `messages/*.json`。
- 多个查询同时失败时，信息条仅展示第一个失败的 error message（分区名全列出，Retry 覆盖全部失败查询）——信息量足够，但若要逐个展示错误需后续增强。
- `/tack/llm#flags` 在 T6-C 落地锚点前，跳转只到页顶；链接本身已按契约就位。
