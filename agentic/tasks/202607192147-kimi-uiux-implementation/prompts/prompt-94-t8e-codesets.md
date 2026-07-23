# T8-E / P05 + P06：Codeset 列表与新建流程体验精修

你是本批次的**主实现者**。请在当前 worktree 内独立完成，不需要向我确认中间细节；一次性交付完整实现、专属回归测试和真实的实施报告。目标是在既有亮色、克制圆角、token 化的产品设计语言内，完成 `/codesets`（P05）与 `/codesets/new`（P06）的全部下列确定项。

## 硬边界（必须遵守）

1. 仅可编辑以下文件；不得改 API、路由配置、中间件、认证、Docker、服务、端口、现有共享组件、其它页面或任何本批白名单以外的文件：
   - `src/app/(dashboard)/codesets/page.tsx`
   - `src/app/(dashboard)/codesets/_components/codeset-toolbar.tsx`
   - `src/app/(dashboard)/codesets/_components/codeset-card.tsx`
   - `src/app/(dashboard)/codesets/_components/new-codeset-dialog.tsx`
   - `src/app/(dashboard)/codesets/new/page.tsx`
   - `src/app/globals.css`（**只能**删除本页不再使用的 `.btn` / `.cs-select` 别名或做最小注释整理；不可改其余全局视觉）
   - `messages/*.json`（六语保持 key 集合完全对齐）
   - `src/__tests__/codesets/codesets-list-uiux.test.tsx`（新建，本批专属测试）
   - `agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-94-t8e-codesets.md`
   - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8e-codesets-implementation.md`（新建报告）
2. 不得使用终端、Git、npm、测试/构建命令、浏览器、网络、Docker、服务/端口或子代理。不要声称运行过它们；由 Codex 验收。
3. 不改变 `api.projects.listAll({ page_size: 100 })`、`shouldPollCodesetsList`、`buildDraftHref` 与 `?new=1` 消费后 `router.replace('/codesets')` 的业务语义。`/codesets/new` 保持服务端 `redirect()`，绝不能改成客户端跳转或 permanentRedirect。
4. 只用已有 `SearchInput`、`ErrorState`、`SelectionActionBar`、`Button`、`Input` 等共享组件，**不要**复制或修改它们。所有新增用户可见文字均走六语 messages key；不要硬编码英语/中文。

## 已确认的真实基础（应直接消费）

- `SearchInput` 已有 `aria-label`、清除键与统一 focus ring；必传 `clearLabel`。
- `ErrorState` 已固定 `role="alert"`，支持 `title`/`description`/`error`/`onRetry`/`retryLabel`。
- `SelectionActionBar` 已有 `role="region"`、`aria-live` 计数和清除按钮；页面自己决定 fixed 定位。
- `api.projects.listAll` 已自动逐页拉完，不能加分页 API 或静默截断。性能策略只能在视图端：列表超过 60 条时初始仅渲染 60 条，每次“显示更多”再增加 60 条，仍必须可访问所有项目。
- 顶栏 token 已存在；页面 FilterRail 的 sticky top/height 要消费 `--topbar-h`，不要保留 `7rem` 魔数。请通过页面 class 处理，避免扩大全局改动。

## 必须完成的实现（每项不可遗漏）

1. 工具栏：用 `SearchInput` 替换手写搜索框；清除可访问名/搜索 aria label 均本地化。筛选改 `Button variant="outline"`，排序改 token 化 Tailwind class，工具栏不再使用 `.btn` 或 `.cs-select`。保持移动端筛选、全部四种排序、计数和新建/提炼按钮行为。
2. 错误恢复：`useQuery` 解构 `refetch`，错误态替换为 `ErrorState`，展示本地化标题/说明、已安全处理的 error 与本地化“重试”；按钮必须真的调用 `refetch`。
3. 卡片：状态点旁文字提升为 `text-xs text-gray-600`（dark 适配同样保持可读），卡片有一致的最小高度且不会破坏 description/tags 的截断；保持选择态的 button 与正常态 Link 语义。
4. 圈选：进入模式即展示可见、`aria-live="polite"` 的本地化提示横幅，明确“点击卡片选择，再次点击取消”；ESC 退出、清除选择并恢复常规模式。原始 fixed 条改用 `SelectionActionBar`，含本地化 region/clear/计数；确保 safe area、移动端不遮内容、页面 `pb` 与可见状态一致。不得改变 `buildDraftHref`、已选资产形状或错误处理。
5. 分批渲染：60 条阈值，受控 `visibleCount`，筛选或排序变化时重置到 60；没有过滤结果/项目数不足时不得出现“显示更多”；按钮文案本地化且具剩余量语义。保留 `AssetGrid`。
6. FilterRail：用 `[var(--topbar-h)]` 之类 CSS 变量表达 sticky top 与 max height，不留 `7rem`。
7. 详情预取：`CodesetCard` 使用 React Query `useQueryClient()`，正常 Link 在 `onMouseEnter` 和 `onFocus` 都调用 `prefetchQuery` 预取 `api.projects.get(project.id)`；选择模式不应错误预取。不得改变 href 或卡片点击。
8. 新建 dialog：错误容器 `role="alert"`；name 首字段 `autoFocus`。Git URL 条件字段具可视 label，切换到 git 时自动聚焦。name submit 前 `trim()` 非空且长度上限要有本地化错误（不发请求）；提交 payload 的 name 必须为 trim 后值。Git 输入增加本地化 `https://` 协议提示（说明性，不额外限制既有后端可接受 URL）。创建成功先本地化 `toast.success`，再 push 到新项目详情。提交中禁关闭逻辑保持。
9. P06：保留 redirect，仅补充简短注释，明确这是刻意保留的临时跳转语义，不可改 `permanentRedirect`；结合 #8 保证 `?new=1` 自动打开也让 name 成为焦点。
10. 测试：新建单一专属 Vitest 文件，覆盖至少：工具栏 SearchInput 的 aria label 与清除、错误重试、>60 的初始/显示更多/筛选重置、选择横幅和 ESC、预取 mouse/focus、dialog 空白 name 拦截与 trim payload、git field visible label/auto focus、success toast、`?new=1` 打开后 name autofocus。按项目既有 mocks/测试惯例，避免脆弱的 class 字符串堆砌。若某一项因测试环境不足无法直接渲染，应在报告中如实说明并至少静态断言真实契约。

## 验收与报告

交付 `reports/t8e-codesets-implementation.md`（华文），列出：完成项逐条映射、改动文件、用户路径/可访问性、测试案例与**未运行声明**、已知风险/未改动边界。不要写推测性通过结论，不要称自己执行了命令。

现在直接实施，完成后只给出简洁总结。

---

## 实施记录（主实现者回填）

- 状态：已按上述 10 项完成实现与专属测试 `src/__tests__/codesets/codesets-list-uiux.test.tsx`。
- 实施报告：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8e-codesets-implementation.md`。
- `src/app/globals.css` 未改动：`.btn` / `.cs-select` 仍被 diagram-sets、paradigms、studio、tasks、tack、doc-collections 等页面消费，不属「本页不再使用」，删除会波及其它页面。
- 未运行任何测试/构建/Git/网络命令，由 Codex 验收。
