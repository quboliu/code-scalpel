# Kimi K3 机械执行包：Lane A / T1-C 剩余错误态生产代码

你是受 Codex 监督的 Kimi Code K3。本次只实施 P13 #2 与 P20 #3；这是一个机械落盘包，不是设计讨论。通过护栏后必须立即编辑，禁止复述方案或继续扩大调研。

## 1. 固定工作区与护栏

- 工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-a-content`
- 必须处于分支：`feat/202607192147-kimi-uiux-lane-a-t1c-errors`
- 起始 HEAD 必须是：`0d073c64251c1acb39d73ca167536be11b210e9f`
- 开始时只运行并核对：
  - `pwd`
  - `git branch --show-current`
  - `git rev-parse HEAD`
  - `git status --short`
- 若任一不符，立即停止且不得写文件。

## 2. 精确读取范围

只读以下文件，不扫描其他目录：

- `src/modules/diagram-sets/pages/list-page.tsx`
- `src/modules/paradigms/pages/detail-page.tsx`
- `src/components/hf/ErrorState.tsx`
- `messages/en.json` 中 `diagrams.*`、`paradigms.actions.retry`、`paradigms.detail.backlinksError`
- `messages/zh.json` 中相同 key

不得读取测试 fixture，不得重新研究组件方案。下述实现选择已经由 Codex 定案。

## 3. 唯一可写边界

只允许修改或创建：

1. `src/modules/diagram-sets/pages/list-page.tsx`
2. `src/modules/paradigms/pages/detail-page.tsx`
3. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t1c-error-migrations.md`

禁止修改 messages、测试、package/lockfile、commands.md、其他源码、Git 配置；禁止 commit/push/rebase/merge；禁止启动服务、Docker、端口、浏览器、外部请求或 subagent；禁止删除/修改未跟踪 `node_modules` symlink。

## 4. 已定案的机械改动

### P13 `/diagram-sets`

- 从 `@/components/hf/ErrorState` 引入共享 `ErrorState`。
- 只替换 `error ?` 分支里的手写灰底错误卡、红字/详情与原生 `<button>`。
- 使用：
  - `variant="page"`
  - `title={t('diagrams.backendError')}`
  - `error={error}`
  - `onRetry={refetch}`
  - `retryLabel={t('diagrams.retry')}`
- 不新增 i18n key，不改 loading、empty、masonry、selection、reindex、分页或其他页面逻辑。

### P20 `/paradigms/[id]`

- 引入同一个共享 `ErrorState`。
- 给 `BacklinksPanel` 增加 `onRetry: () => void` 参数，由调用点传入 `() => { void linkedAssetsQuery.refetch() }`。
- 只把 `BacklinksPanel` 的单行 `backlinksError` 红字改为：
  - `variant="inline"`
  - `title={t('paradigms.detail.backlinksError')}`
  - `onRetry={onRetry}`
  - `retryLabel={t('paradigms.actions.retry')}`
- 不改 backlinks 的 loading、empty、分组、链接语义，不改冻结/编辑/版本/正文宽度或 owner 权限。

## 5. 执行顺序与停止边界

1. 护栏通过。
2. 第一轮写工具调用立即完成两个生产文件；不要先输出计划。
3. 运行 `git diff --check`、`npm run typecheck`，以及只针对两个生产文件的 ESLint。
4. 写一份简短报告，列明实际改动、验证结果、`git status --short` 和任何既有 warning。
5. 再次确认 diff 只在三条白名单路径，随后停止。

完成标准：两个旧错误块都已由 canonical `ErrorState` 消费，重试调用真实 query/refetch；无新 key、无测试改动、无越界写入。终端总结只报告结果，不提出新方案。
