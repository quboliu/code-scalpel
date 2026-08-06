# Kimi K3 自主实施包：T7-J / P14 图集详情页全项升级

任务编号：`202607192147-kimi-uiux-implementation`。这是一个**新的、独立的 K3 session**。请先阅读本 prompt 和白名单源码，然后在本 session 内自主完成产品代码、确定性测试、六语 i18n 与报告。不要只给建议、计划或代码片段。

## 冻结事实与边界

- 当前工作分支：`feat/202607192147-kimi-uiux-lane-a-t7j-diagram-detail`；基线为正式集成提交 `721fea8049cfb00e1ab2f826259972c3373da6d0`。
- `main` 与 `origin/main` 冻结 SHA：`1e61a82a0959e99349fcc75ad23395fdf8ce41a6`，绝不可触碰。
- 本批是 P14 `/diagram-sets/[id]` 的**全部 #1—#7**，包括先前计划漏登的 #6。只处理这个页面；不要开始 T8/T9 或其他 P14 之外的页面。
- 现页 `src/modules/diagram-sets/pages/detail-page.tsx` 是唯一产品页：`userSource`/`paramValues` 是草稿；versions API 现有 `template_body` 和完整 `theme_config`；当前选择 Codeset 时会直接 bind、保存是内联输入、desktop 固定双栏、无 dirty/preview debounce。
- `ConfirmDialog` 已由 T1-A 建立；保存命名应直接消费 `src/components/ui/dialog.tsx`；`--code-bg: #1e1e2e` 和 `--code-fg` 已由 T7-A 建立于 `src/app/globals.css`，本批只能消费，**不可修改 globals.css**。
- `DiagramSetVersion.theme_config` 是不受信任的 object；只在它是 record 且 `params` 是 record 时才恢复为参数对象，其他形状安全回退 `{}`。不得改 API/OpenAPI/types 或假设后端新字段。

## 允许写入的白名单

1. `src/modules/diagram-sets/pages/detail-page.tsx`
2. `messages/en.json`、`messages/zh.json`、`messages/zh-TW.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`（只新增/修改本页使用的 `diagramSets` 或既有 `diagrams` key；六语 key-set 必须相同，禁止无关重排）
3. 新建或修改 `src/__tests__/diagram-sets/detail-page-uiux.test.tsx`（若需要可同一前缀增加极小 test helper；不得改现有无关测试）
4. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t7j-diagram-detail.md`
5. 本 prompt。

不能写入白名单外任何文件。尤其禁止改 API、OpenAPI、全局 CSS/token、共享 Dialog/ConfirmDialog、GraphRenderer/ParamPanel、路由、配置、锁文件、backend request、Studio、Codeset/文件浏览器、其它页面。

## 必须交付的行为

### 1. 预览（P14 #1）

- Source textarea 的草稿更新必须即时；传入 `GraphRenderer` 的**完整 rendered source**（参数前缀 + 源码）必须 350ms debounce。参数改动也必须进入同一预览 debounce 语义。
- 取消/替换 timer，卸载后不得 set state；初始内容可立即可预览，不要无端显示 350ms 空白。
- Preview 周围提供简短、非打扰性的更新提示/`aria-busy`，不得每次按键 toast。

### 2. 添加到 Codeset（P14 #2）

- 选择项目只选择，**绝不直接发 bind mutation**；选择后进入第二步 `ConfirmDialog`，清楚显示将把当前 diagram set 添加到哪个 Codeset。
- Confirm 才调用既有 `api.workspace.bindDiagramSet`；pending 期间由 ConfirmDialog 保护重复/误关闭；成功 toast、query 契约及清空选择保持语义正确；取消/失败可重选，不能遗留“已添加”假象。
- projects 加载/空列表/不可编辑图的现有可用性不得退化。

### 3. Dirty 保护（P14 #3）

- 初始加载完成后以最新版本的 `template_body` 与安全解析的 `theme_config.params` 建立基线。仅当源码或参数相对于基线有真实差异才 dirty；不能因 query refetch、locale 切换或 debounce 自身误报。
- 有 dirty 时，浏览器离开页面触发标准 `beforeunload` 保护；component 卸载必须清理 listener。
- 页面内“返回图列表”等会离开本页的操作必须先经 `ConfirmDialog`；确认才离开，取消留在草稿。不得劫持普通表单、外部浏览器机制或用 `window.confirm`。
- 存档成功应把刚保存的 source/params 设为新基线；恢复旧存档后应相对当前基线正确成为 dirty。

### 4. 恢复存档（P14 #4）

- Restore 同时恢复 `template_body` 与安全读取的 `theme_config.params`，然后显示明确成功 toast；不要把参数丢成 `{}`，也不要让未知 payload 抛错。
- 恢复按钮应保持已有只读/最新版本语义；不得新增后端调用或改变 versions query key。

### 5. 保存存档（P14 #5）

- 用既有 `ui/dialog` 取代 header 内联输入。dialog 有清晰 title/description、输入 label、Enter 提交、取消/ESC、pending 禁止重复提交；保存错误在 dialog 内可感知地显示，不依赖短暂 toast 才能发现。
- 保持原 `createVersion` 载荷和成功后 invalidate 语义；将 `theme_config: { params: paramValues }` 原样保存。成功后关闭/reset；失败时保留名称与草稿便于修正/重试。

### 6. 代码面与 a11y（P14 #6）

- Source textarea 必须有准确、i18n 的 `aria-label`；读取态/编辑态可区分但不要篡改输入值。
- 用 `bg-[var(--code-bg)]` 与 `text-[var(--code-fg)]` 消费已有 token，删除本页 `#1e1e2e`、`#cdd6f4` 等重复 code-surface 色值。不得改 token 定义。

### 7. 响应式与收敛（P14 #7）

- `<lg` 时 Source / Preview 为真实、可键盘操作的 tab（`role=tablist/tab/tabpanel`，正确 `aria-selected`/`aria-controls`/焦点导航），默认 Source；`lg+` 保持现有并列工作流，不能把 desktop 降级为 tab。
- 不能让隐藏 Source 导致 textarea 值丢失，也不能让 Preview 同时重复渲染两份 GraphRenderer。参数与版本历史在两种布局下均保持可达。
- 删除本页 JSX `style={{ minHeight: 420 }}` 等可表达为 Tailwind 的内联布局魔数；集中页面内确有必要的 timing/布局常量，勿新增全局 token。保持基础亮色设计语言，不将页面整体改暗。

## i18n / 测试 / 报告

1. 现有页面硬编码 zh/en 文案都应收编到 i18n（包括 Source/Preview、按钮、read-only、built-in、存档、dialog、dirty、toast、tab 和 aria labels）。用 `const { locale, t } = useI18n()`；每个新增 key 在六语言精确同构，非英文 locale 不得拿英文作占位。
2. 新建 deterministic React/Vitest 页面测试，不可走真实后端、网络、服务、浏览器或端口。至少覆盖：完整 source+params 的 350ms debounce 与 cleanup、选择不直接 bind/确认才 bind、dirty beforeunload 与页面内离开 confirm、restore source+params+toast、save dialog 成功/错误保留、token/textarea accessible name、移动 tab 语义和 desktop 双栏不退化。
3. 报告逐项映射 #1—#7，列出实际文件、状态机/基线语义、移动/桌面 a11y、i18n key、测试覆盖、风险/限制及精确未触碰范围。不得声称运行过任何命令。

## 严格禁止

- 禁止任何 Git 命令（读写均无需执行），禁止 commit/push/rebase/merge/branch/worktree/reset/stash/tag。
- 禁止运行 npm/node/pnpm/yarn、Vitest、lint/typecheck/build、Playwright、Python、Docker、dev server、部署、浏览器、网络请求或任何端口操作（尤其 `:3000`）。禁止终端命令；请直接使用编辑/读取能力完成工作。
- 禁止委派子 agent、读取其他仓库/凭证，禁止修改 `main`、配置、lockfiles、API、共享件或白名单外文件。
- 不要自行开始下一批，不要留下 TODO/TBD、占位实现或未决定 A/B 方案。

完成编辑后只做静态逐项复核（不运行命令/Git），然后最终回复只列：改动文件、#1—#7 对照、测试文件与报告路径、任何白名单内不能解决的事实。停止等待 Codex 验收。
