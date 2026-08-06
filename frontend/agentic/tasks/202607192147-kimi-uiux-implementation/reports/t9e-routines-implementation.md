# T9-E / P39 `/tasks/routines` 实施报告（仅桌面，#3—#7）

分支：`feat/202607192147-kimi-uiux-lane-e-t9e-routines-r2`。范围：P39 评审实施表 #3—#7（T1-G 已落 #1/#2，本批不动其 mutation/ConfirmDialog/行级 pending 契约）。仅桌面：未新增任何移动端断点/抽屉/专项。

## 一、条目映射（评审 → 落地）

| 评审条目 | 落地 | 文件 |
|---|---|---|
| #3 操作组清晰可达 + `aria-label` 带例程名 | 行尾操作组加 `role="group"` + `aria-label=tasks.routines.actionsFor({name})`；四个操作按钮 `aria-label` 经 `tasks.routines.actionAria.*({name})` 带例程名（title 保持短动作文案作悬浮提示）。移动端 dropdown 属移动专项，本批按"仅桌面"约束不实施 | `routine-row.tsx` |
| #4 运行格错误页面级细条 + 真实口径 | hook 暴露 `recentRunsError`（`recentRunsQuery.isError`）与 `retryRecentRuns`（`refetch`）；页面在列表上方渲染 `TaskDataHealthNotice variant="unavailable"`（`role="alert"`，与详情页同款细条）+ 重试按钮（复用 `observability.refresh`）；行组件仍只消费分组 cells。口径 title `tasks.routines.runCells.scope`（"全局最近 50 条运行（未必包含本例程）"）挂在 StatusStrip 容器上。B9 batch summary 端点维持计划 §B9 登记表原状，本批不虚构 API | `use-routines.tsx`、`page.tsx`、`routine-row.tsx` |
| #5 StatusStrip `aria-label` 含分布 + 消费者回归 | 新增导出 `summarizeCells`/`StatusSummary`；`aria-label` 默认含分布（"近 3 次运行：2 成功，1 失败"，零计数项省略），并新增 `label(summary)` 回调与 `title` prop 供消费方注入本地化文案与口径。消费者全量核查：`StatusStrip` 全仓唯一消费者是 `routine-row.tsx`（评审"多消费者"按源码事实修正为单消费者），已在页面测试中钉住其分布文案与口径 title | `src/components/viz/StatusStrip.tsx`、`routine-row.tsx` |
| #6 CreateForm `role="alert"` | 行内错误 `<p>` 补 `role="alert"`；校验链（name/prompt/handler + mutation onError）不动 | `create-routine-form.tsx` |
| #7 精准测试 | 见"三、测试" | 四个测试文件 |

## 二、白名单 diff 清单

| 文件 | 改动 |
|---|---|
| `src/components/viz/StatusStrip.tsx` | 分布汇总 + `label`/`title` 扩展点；默认中文 label 兜底 |
| `src/app/(dashboard)/tasks/routines/_components/routine-row.tsx` | 操作组 `role="group"`、按钮 name 化 aria-label、StatusStrip 注入本地化 label 与口径 title |
| `src/app/(dashboard)/tasks/routines/_components/use-routines.tsx` | 暴露 `recentRunsError`/`retryRecentRuns`（+7 行） |
| `src/app/(dashboard)/tasks/routines/page.tsx` | 运行格错误页面级细条 + 重试（复用 `TaskDataHealthNotice`） |
| `src/app/(dashboard)/tasks/routines/_components/create-routine-form.tsx` | 错误 `role="alert"`（1 行） |
| `src/__tests__/components/status-strip.test.tsx` | 新建，6 用例 |
| `src/__tests__/tasks/routines-page.test.tsx` | 更新可访问名 + 新增 4 用例 |
| `src/__tests__/tasks/use-routines-mutations.test.tsx` | 新增 2 用例 |
| `src/__tests__/tasks/routines-create-form.test.tsx` | 新建，2 用例 |
| `messages/{zh,zh-TW,en,ja,ko,ru}.json` | 各加同 14 个 key（见下） |

未触碰：API/路由/全局 CSS/配置/Docker/`use-routines` 数据合流/mutation 契约/ConfirmDialog 链路/其它 T9 文件。无 commit/push。

## 三、测试

- 定向 `vitest run`（status-strip + routines-page + use-routines-mutations + routines-create-form）：**4 文件 19 用例全部通过**。
- 相关目录回归（`src/__tests__/tasks`、`viz`、`components`）：**44 文件 179 用例全部通过**。
- 全量 `vitest run`：**221 文件 1485 用例全部通过**（一次跑完，无 flaky 重跑）。
- `npm run typecheck`（tsc --noEmit）：**通过**，无输出。
- `npm run lint`：通过（仅 `useUnifiedTasks.ts`、`DiagramDetailDrawer.tsx` 两条既有 warning，均非本批文件）。
- `git diff --check`：通过。

新增/更新断言与条目对应：

- status-strip（新建 6）：分布统计正确；默认 aria-label 含分布（非仅计数）；零计数项省略；`max` 窗口同时约束渲染与汇总；`label` 回调收到正确 summary 且可覆盖 aria-label、`title` 透传；空 cells 渲染 `—` 且无 `role="img"`。
- routines-page（更新 2 + 新增 4）：行级 pending 只锁本行（改用新可访问名断言）；操作组 `role="group"` 带例程名且四按钮可访问名带例程名；运行格 `aria-label="Last 3 runs: 2 succeeded, 1 failed"` 且 title 为全局 50 条口径；`recentRunsError` 时页面级细条出现且重试调 `retryRecentRuns`；正常时细条不出现；删除走 ConfirmDialog（原有用例随新可访问名更新，语义不变）。
- use-routines-mutations（新增 2）：单次 `recentRuns(50)` 查询按 `routine_id` 分组（无 N+1，`timeout→failed` 映射钉住）；查询失败暴露 `recentRunsError`，`retryRecentRuns` 触发重取并恢复。
- routines-create-form（新建 2）：客户端校验错误 `role="alert"` 可播报且不发请求；服务端错误 `role="alert"` 显示 `Error.message` 且已填内容保留。

## 四、i18n 键（六语严格同构，均置于 `tasks.routines`）

14 键：`actionAria.{fork,trigger,pause,enable,delete}`（带 `{name}`）、`actionsFor`（`{name}`）、`runCells.{unavailable,scope,ariaTotal,ariaSuccess,ariaFailed,ariaRunning,ariaPending,ariaOther}`（`{total}`/`{count}`）。

- 六语同构校验（脚本断言）：六文件 `tasks.routines` 段键集完全一致（各 102 键），插值占位符逐键一致。
- 占位扫描：14 键 × 6 语无空串、无 key 直通、无 TODO/placeholder 字样。四语（ja/ko/ru/zh-TW）新键均为真实翻译（ja ルーチン / ko 루틴 / ru процедура / zh-TW 例程，沿用各语既有术语）；该段四语**既有**英文残留键属历史缺口，按既定契约不回填。

## 五、环境说明

本工作树无 `node_modules`，按 Lane 惯例以 `../code-scalpel/node_modules` 符号链接跑完上述全部校验后已删除该链接，工作树仅留白名单改动。

## 六、风险与遗留

1. **桌面约束下的 #3 取舍**：评审 #3 原文含"移动端收 DropdownMenu"，本批按 prompt"仅桌面、禁止新增移动端断点"只落地操作组可感知化与按钮 name 化 aria-label；移动dropdown 留待移动专项。
2. **StatusStrip 默认 label 为中文兜底**：共享件无 i18n 上下文，唯一消费者已注入本地化 label；若未来出现新消费者且不传 `label`，非中文语言下会读中文汇总（与改前硬编码"近 N 次运行"同级，未退化）。
3. **口径 title 依赖悬浮**：`title` 在纯键盘/触屏不可读，与全站 `title` 惯例一致；分布信息已由 aria-label 承担可播报路径，title 仅补充口径。
4. **B9 后端请求**：batch summary（例程维度）端点维持计划登记表原状，本批未虚构 API、未设虚构阈值 N；运行格仍来自单次全局 `recentRuns(50)`，口径已对用户写明。
5. **回滚**：按"二、白名单 diff 清单"逐文件 `git checkout -- <path>`；两个新测试文件与六语 14 键删除即可。无跨模块耦合、无 schema/配置变更。
