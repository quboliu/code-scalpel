# T9-F / P40 — Routine 详情页精修（仅桌面）

你是本任务的 UI/UX 与实现主导。请在当前隔离 worktree 完整自主完成 T9-F；不要等待 Codex 中途答复。完成后留下实施报告，停在工作区，不要自行执行 Git commit/push/merge/rebase，不要部署、起停服务或碰 `:3000`，不要使用 subagent。

## 任务边界

- 当前 worktree/branch：`feat/202607192147-kimi-uiux-lane-f-t9f-routine-detail-r2`。
- 基线是正式分支 `e6faf0c`。绝不切换或写入 `main`、其它 worktree、后端、Docker、全局配置。
- 只允许修改：
  - `src/app/(dashboard)/tasks/routines/[id]/page.tsx`
  - `src/__tests__/tasks/routine-detail-page.test.tsx`
  - 该页面直接需要的六语 `messages/{zh,zh-TW,en,ja,ko,ru}.json`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9f-routine-detail-implementation.md`
  - 本 prompt（若要补充事实记录）
- 不改 `use-routines.tsx`、列表页、共享组件/API/类型、路由、全局 CSS。已有 T1-G 的 trigger/setState mutation 语义是既有基线；此页只复用其同等行为，不虚构后端能力。

## 硬约束

1. 用户明确说 **不做移动端**。不得新增或修改任何移动端/响应式专项行为：不新增 `sm:`、`md:`、`lg:`、`xl:`、`2xl:`、`max-*:` 等 breakpoint class；不做移动抽屉、窄屏重排、移动专用交互。已有基线断点不得为本任务顺手重写。
2. 维持现有亮色、紧凑、信息密度高的设计语言；不做风格重置，不新增依赖，不以 silence/no-op/吞错规避问题。
3. 所有新增可见文案必须走六语 i18n，六种语言 key 集合一致、非空；不要把新增英文/中文硬编码进 JSX。
4. 只实现真实数据可支持的语义；失败状态必须诚实可重试，不能伪造成功/加载数据。

## 要完成的 P40 条目

以 `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` §2.9 的 T9-F 为准，完成 P40 #1/#3/#4/#5/#7：

### #1 页头动作与返回

- 保留并精修返回 `/tasks/routines` 的清楚、可键盘访问返回入口。
- 页头把「立即触发」与「暂停/启用」作为一致的 action group；必须复用现有实际 `trigger` / `setState` mutation、各自 pending 与当前 toast/失败语义，不能用乐观假 UI。
- loading、初始失败、有旧数据的后台刷新失败、空 runs 都保持目前分区诚实性；动作不能在 routine 不存在时展示或执行。

### #3 InfoCard 语义与长内容

- 例程元数据改成可被辅助技术正确理解的语义 `<dl>`，每个标签为 `<dt>`、值为 `<dd>`；不能只靠视觉卡片。
- timezone、schedule expression、handler/kind 等潜在长值不能把布局撑坏。提供可发现、键盘可达的展开/收起；完整原值须在 DOM 中、`aria-expanded`/`aria-controls` 与唯一 id 正确。短值不应多出无意义控件。
- 保持信息顺序、状态 tone 和既有后端 value；不要改变数据口径。

### #4 Agentic prompt

- agentic prompt 卡保留现有语义，长 prompt 限定在卡内可滚动区域，键盘可聚焦 (`tabIndex={0}`) 并带自然的 `aria-label`；不能让超长 prompt 把整页无限拉长。
- 仅在现有 `routine.kind === 'agentic' && routine.prompt` 条件下出现；不伪造空内容。

### #5 运行历史

- 每一 run 用既有 `formatDurationMs` 显示时长，不自行复制格式化逻辑；invalid/0 的既有 `—` 语义保持。
- Runs 查询已请求 `50`，在历史区清楚标示「最近 50 条」是窗口上限/数据口径（如果不足 50 也不暗示全量历史）；文案走 i18n。
- 每个 trace/run 标识与链接/按钮（若现有 API 支持）提供含 run id 的 `aria-label`；不假设不存在的详情 URL 或 API。若当前只有 run id 文本，也须使其可被读屏清楚辨识。
- 维持成功/失败、输出摘要、时间等真实状态，不牺牲现有失败/陈旧分区。

### #7 测试与报告

- 扩展既有 `routine-detail-page.test.tsx`，以行为方式覆盖：动作/返回、`dl/dt/dd`、长元数据 disclosure 的 a11y 与完整值、prompt 内滚且可键盘聚焦、时长格式化与 50 条口径、run trace 的可访问名称、以及既有错误/陈旧保护不回退。
- 不测试实现私有细节来替代用户行为。
- 写完整中文实施报告：范围逐项映射、实际文件、交互/a11y/i18n、真实测试命令与结果、风险/没有虚构的后端能力、`git status` 白名单核对。报告如实记录过程中的失败或越界尝试（如果有），不可声称未发生。

## 交付前自检（必须实际运行）

在此 worktree 执行至少：

```bash
git diff --check
npm test -- src/__tests__/tasks/routine-detail-page.test.tsx
npm run typecheck
```

如定向失败，先找根因并根治，反复到通过为止。不要 commit/push。完成后停止；Codex 会独立审计、运行更宽门禁和负责 Git 集成。
