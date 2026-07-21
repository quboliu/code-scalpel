# Lane C · T6-B — P29 `/tack/hooks` 精修 + SearchInput 消费报告

- 分支：`feat/202607192147-kimi-uiux-lane-c-t6b-tack-hooks-search-input`
- 范围：仅 T6-B（P29 #3—#7）；未触碰 T6-C 及以后批次。
- **SearchInput 归属说明**：`src/components/hf/SearchInput.tsx` 在本批之前已存在（T6-B 计划中原为「新建」，实际已前移建立并附带 9 条测试 `src/__tests__/hf/search-input.test.tsx`）。本批**零改动**该组件与其测试，仅作为首个消费者接入；未创建第二个 SearchInput。

## 变更文件

| 文件 | 变更 | 归属 |
|---|---|---|
| `src/app/(dashboard)/tack/hooks/page.tsx` | P29 #3—#7 全部落地（详见条目映射） | 本批（Kimi） |
| `src/__tests__/tack/hooks-page.test.tsx` | 2 条既有测试保留不动；新增 12 条，覆盖 #3—#7 与修正轮行分隔结构回归 | 本批（Kimi，含修正轮） |
| `src/components/hf/SearchInput.tsx` | **未改动**（已存在，纯消费，未发现需要修复的问题） | T6-B 前置既有件 |
| `src/__tests__/hf/search-input.test.tsx` | **未改动**（组件未变，9 条测试原样复跑全绿） | 既有 |
| `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-50-t6b-tack-hooks-search-input.md` | T6-B 编排任务书（未跟踪文件） | T6-B 编排产物（Codex） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6b-tack-hooks-search-input.md` | 本报告 | T6-B 产物（Kimi） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/commands.md` | 审计日志更新 | **Codex 维护**，Kimi 未编辑 |

## P29 条目映射

- **#3 状态文字化 + `aria-pressed`**：
  - 新增 all/enabled/disabled 状态 facet 行，消费既有 `src/components/tack/Pill.tsx`（自带 `aria-pressed`），外层 `role="group"` + 本地化 `aria-label`；facet 计数派生自**搜索后**集合（`searched`），搜索词变化时 All/Enabled/Disabled 计数保持准确（测试钉住 `All2/Enabled2/Disabled0`）。
  - 行状态改为文字徽标 `Enabled`/`Disabled`（zh：`已启用`/`已停用`），原彩色点保留在徽标内作装饰并 `aria-hidden`；状态语义完全由文字承担。
- **#4 `formatDate`**：`last_triggered_at.slice(0, 19)` 已移除，改 `formatDate(hook.last_triggered_at, locale)`（`src/lib/utils.ts:9`）；null 仍渲染 `never`/`从未`；页面无 `toLocaleString()` 与原始 slice。测试以确定性桩断言 `formatDate('2026-07-01T12:34:56Z', 'en')` 被调用且原始 slice 文本不出现。
- **#5 消费共享 `SearchInput`**：手写 `<input type="search">` 已删除，替换为 `SearchInput`，传入本地化 `aria-label`（`Search hooks`/“搜索 Hook”）、`placeholder` 与必填 `clearLabel`（`Clear search`/“清除搜索”）；搜索语义不变（`event_type`/`target`/`target_id`/`filter` 四字段 includes）。清除按钮缺省回退 `onChange('')`，未传 `onClear`。
- **#6 行内启停失败 + 重试**：新增 `toggleErrors: Record<hookId, unknown>` 状态；`onError(error, hook)` 按 `hook.id` 记录，`onSuccess` 清除同行记录。失败行底部渲染 `ErrorState variant="inline"`（`role="alert"`，标题 + 归一化安全 error message + 重试按钮），重试复用 `onToggle` 对**同一 hook** 再次发起 `update(hook.id, { enabled: !hook.enabled })`；其余行与整页列表保持渲染，toast 成功/失败行为保留。测试钉住：两次调用参数逐次相同、成功后 alert 消失、错误严格限定在失败行。
- **#7 虚拟化阈值**：`filtered.length <= 100` 走普通 map；`> 100` 走 `react-virtuoso` 的 `Virtuoso`（`useWindowScroll` + `data` + `itemContent`）。两分支共用同一 `renderHookRow` 与 `HookRow`，行内容完全一致；阈值常量 `VIRTUALIZATION_THRESHOLD = 100` 带注释。测试以确定性 Virtuoso 替身钉住：100 条无 `data-testid="virtuoso"`、101 条走 Virtuoso 且行内容（徽标/按钮）一致。

## 测试

`src/__tests__/tack/hooks-page.test.tsx` 现 14 条（保留 T1-D 既有 2 条 + 新增 12 条，含修正轮结构测试 1 条）：

- SearchInput 消费：searchbox role/name、placeholder、清除按钮出现/点击清空、跨字段过滤与计数（2 条）。
- 状态 facet：`aria-pressed` 三态断言 + enabled/disabled 行过滤、搜索后 facet 计数准确、行状态文字 + 装饰点 `aria-hidden`（3 条）。
- `formatDate`：桩断言调用签名与渲染文本、null → `never` 且不调用 `formatDate`（2 条）。
- 行内失败重试：inline alert + 安全错误消息 + 同行重试同参数 + 成功清除、错误行级隔离（2 条）。
- 虚拟化：恰 100 条普通 map 无 Virtuoso、101 条 Virtuoso 且内容一致、普通分支行根为容器直接子节点（`last:border-0` 语义，修正轮补）（3 条）。

`react-virtuoso` 与 `formatDate` 均在测试中确定性 mock（`formatDate` 为 partial mock，保留真实 `cn`）。

## 自检结果

| 命令 | 结果 |
|---|---|
| `git status --short --branch` | 分支正确；`src/` 下仅 hooks 页与其测试两个文件变更；`commands.md`（M）为 Codex 审计日志、`prompt-50` 为 Codex 编排产物，均已列入上方变更文件表 |
| `git diff --check` | 通过（无空白错误） |
| `npm run test -- src/__tests__/tack/hooks-page.test.tsx src/__tests__/hf/search-input.test.tsx` | 2 文件 23 测试全绿（14 + 9；Codex 修正轮后复跑） |
| `npm run test -- src/__tests__/tack` | 7 文件 42 测试全绿（Codex 修正轮后复跑） |
| `npm run typecheck` | 通过（tsc --noEmit 无输出） |
| `npm run lint` | 通过；T6-B 两个变更文件**零警告**（grep 无命中）；残留警告均为既有无关文件（`useDiagramSets.ts`/`GraphRenderer.tsx`/`useGraphState.ts`/`StudioShell.tsx`/`useUnifiedTasks.ts`/`DiagramDetailDrawer.tsx`/`list-page.tsx`/`routines` 相关），非本批范围 |
| `npm run check` | 通过；全量 196 文件 1092 测试全绿（Codex 独立终审复跑；lint + typecheck + test 依次通过；日志中 jsdom 事件栈输出为 error-boundary 类测试的故意抛错，与既有基线一致） |

## 全量门禁

`npm run check` 退出码 0：lint（仅既有无关警告）→ typecheck（无输出）→ vitest 全量 196 文件 / 1092 测试全绿（Codex 终审复跑）。

## 明确未做（非目标）

- 未编辑 `messages/*.json`：新文案（facet 标签、状态徽标、行内错误条 title/retryLabel、clearLabel）按页面既有内联 zh/en 三元模式。
- 未编辑其他 Tack 页面（skills/tools/memory/models/llm/workflows 等）与 T6-C/D/E/F/G/H 任何文件。
- 未编辑 `SearchInput.tsx` 及其测试、`Pill.tsx`、`ErrorState.tsx`、`Button`、`Donut`、OpenAPI/生成类型、package/lockfile、后端、Docker、部署文件、`commands.md`。
- 未创建第二个 SearchInput 组件；未执行 commit/push/deploy/服务启停，未触碰 `:3000`，未使用 subagent。
- 未开始 T6-C。

## Codex 修正轮记录

1. **普通分支多余 DOM 包装移除**：首版 `filtered.map` 分支把每行包成 `<div key={hook.id}>{renderHookRow(hook)}</div>`，导致 `HookRow` 根的 `last:border-0` 相对包装层逐行命中、行分隔线全部丢失。修正为 `<Fragment key={hook.id}>`（`Fragment` 从 `react` 显式导入），仅承载 key、不产生 DOM，HookRow 根恢复为圆角容器下的直接兄弟，`last:border-0` 只作用于末行；P29 #3—#7 行为不变。新增 1 条结构测试钉住：列表容器的直接子节点数等于行数、每个直接子节点即 HookRow 根（带 `border-b` 类、含行文本），可捕获未来重新引入包装层的回归。
2. **自检复跑**：`git diff --check` 通过；定向 `npm run test -- src/__tests__/tack/hooks-page.test.tsx src/__tests__/hf/search-input.test.tsx` 2 文件 23 测试全绿（14 + 9）；`npm run test -- src/__tests__/tack` 7 文件 42 测试全绿；`npm run typecheck` 通过。

## Codex 独立终审

- `git diff --check`：通过。
- 结构/边界扫描：普通分支为 `<Fragment key={hook.id}>`，没有 `<div key={hook.id}>` 包装；页面消费 `SearchInput`、`Pill`、`Virtuoso`、`formatDate(hook.last_triggered_at, locale)`；未改 `SearchInput.tsx`、`messages/*.json`，无 debug 测试文件残留。
- 定向测试 `npm run test -- src/__tests__/tack/hooks-page.test.tsx src/__tests__/hf/search-input.test.tsx`：2 文件 / 23 测试全绿。
- Tack 回归 `npm run test -- src/__tests__/tack`：7 文件 / 42 测试全绿。
- `npm run typecheck`：通过。
- `npm run lint`：通过；T6-B 目标文件零 warning，残留 warning 均为既有无关文件。
- `npm run check`：通过；196 文件 / 1092 测试全绿。
- `npm run build`：通过；`/tack/hooks` 路由产出 9.97 kB；build 仅含既有无关 lint warning。

## 剩余风险

- facet 标签、状态徽标与行内错误条文案为内联 zh/en 三元；若后续批次推进 i18n 收编，需一并迁入 `messages/*.json`。
- Virtuoso 分支在真实浏览器中的行高为内容自适应（`useWindowScroll`），行内含条件展开的错误条时 Virtuoso 会自动重测高；jsdom 测试以替身钉住契约，真实滚动行为未在本批验证（无 e2e 要求）。
