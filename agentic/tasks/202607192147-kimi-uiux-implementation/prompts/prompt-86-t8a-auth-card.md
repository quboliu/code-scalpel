# T8-A · AuthCard canonical 共享件（K3 自主实施）

模型／任务：你是 Kimi Code K3。在当前隔离 lane `feat/202607192147-kimi-uiux-lane-a-t8a-auth-card` 实施 T8-A 尚未完成的唯一共享件 AuthCard。你主导实现；完成后立刻停止，不得开始 T8-B、T8-C 或任何页面改造。

## 已冻结的源码事实

- 实施计划唯一依据：`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T8-A 行。
- 原 T8-A 的 `SelectionActionBar`、`--topbar-h` **已经存在且已验收**：
  - `src/components/hf/SelectionActionBar.tsx`
  - `src/__tests__/hf/selection-action-bar.test.tsx`
  - `src/app/globals.css` 的 `--topbar-h: 4rem`
  它们本轮是只读参照，绝不重做、绝不修改。
- `src/components/auth/` 当前不存在；AuthCard 是 T8-C 登录/注册页面未来唯一的 canonical layout primitive。
- 可消费的既有原语：`src/components/ui/card.tsx`、`src/lib/utils.ts` 的 `cn`、现有 `src/components/ui/button.tsx`。不要新建第二套 Card/Button，不新增依赖。

## 允许读取

仅读取以下路径与它们的直接 import：

1. 本 prompt、实施计划 T8-A/T8-C 行；
2. `src/components/ui/card.tsx`、`src/components/ui/button.tsx`、`src/lib/utils.ts`；
3. `src/components/hf/SelectionActionBar.tsx` 与其测试（只用于共享件风格/a11y 对齐）；
4. `src/app/login/page.tsx`、`src/app/register/page.tsx`（只读，理解未来消费者）；
5. `src/__tests__/hf/` 与 `src/__tests__/auth/` 的相邻测试惯例；
6. `src/app/globals.css` 中的 token 定义（只读）。

## 唯一写入白名单

只能新增或修改下列文件：

1. `src/components/auth/AuthCard.tsx`（新建）；
2. `src/__tests__/auth/auth-card.test.tsx`（新建）；
3. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8a-auth-card.md`（新建）；
4. 本 prompt（仅在你发现本身的事实性勘误时更新，不是日志）。

禁止改动任何其他文件，包括 `messages/*.json`、`globals.css`、SelectionActionBar、登录/注册页面、配置、依赖、API、任务计划、`commands.md`。

## 必须实现的单一方案

实现并导出 `AuthCard`。它是纯展示/布局 primitive，所有可见文字均由 props 或 children 提供，组件不得硬编码英文或华文文案。

Props 必须支持：

- `title`（必填，标题语义）；
- `subtitle?`；
- `error?`（非空时必须呈现可访问的 `role="alert"` 区域，保留给未来登录/注册错误；不得吞错）；
- `footer?`（ReactNode，可容纳注册/登录导航）；
- `children`；
- `className?`。

视觉与结构要求：

1. 使用既有 Card primitive，不复制其 border/radius/shadow 规则；
2. 语义结构明确：标题用 card heading，`aria-describedby` 只在确有 subtitle 时关联；错误与正文/页脚布局互不挤压；
3. 窄屏不横向溢出，正文/页脚保持 `min-w-0`；宽屏维持紧凑的认证卡宽度，但不以固定 viewport 假设实现；
4. 不引入客户端状态、路由、API、toast、表单校验、图片、Suspense 或“忘记密码”链接——这些属于 T8-C；
5. 为标题 id 生成须避免同页多卡 DOM id 冲突（可用 React `useId`）；
6. 暗色模式必须仅消费既有 semantic token/class，不写裸色值。

## 测试与报告

新建 Vitest 测试，至少覆盖：

1. title/subtitle/children/footer 均按语义出现；
2. subtitle 存在时 heading 的 `aria-describedby` 精确关联，省略时不出现无效关联；
3. error 有 `role=alert` 且不影响 children/footer；
4. 两个 AuthCard 同时渲染时标题 id 不冲突；
5. 窄屏布局契约：关键容器含 `min-w-0`，没有裸色值类的替代实现。

报告使用华文，逐项列出：实现文件、props 契约、无障碍/窄屏/暗色 token 行为、测试覆盖、实际写域、未触碰的 T8-C 页面与既有 SelectionActionBar/`--topbar-h`，以及未运行的命令。不要声称你运行过任何命令。

## 绝对禁止

禁止使用终端、Bash、Python、Node、npm、Git、测试、lint/typecheck/build；禁止 service/端口/浏览器/Docker/网络/部署；禁止 subagent；禁止读取工作区外目录。不要修改 main，也不要开始下一批。

## 停止与最终回复

完成白名单内实现、测试和报告后停止。最终回复仅列：修改文件、AuthCard props/语义要点、测试位置、报告位置、未执行命令；不要提出下一步或开始 T8-B。
