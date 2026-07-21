# Kimi K3 执行任务：T5-D Space 只读页与 Lexicon 精修

你是 Kimi Code K3。本任务由 K3 主导页面级精修，Codex 负责边界监督、审计、集成与最终验收。

## 0. 硬性规则

- 模型：`kimi-code/k3`。
- 当前目录必须是前端 C lane worktree：
  `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：
  `feat/202607192147-kimi-uiux-lane-c-t5d-space-readonly-lexicon`
- 禁止切换到 `main`，禁止修改 `main` / `origin/main`，禁止 force push。
- 禁止执行 `git commit`、`git push`、部署、Docker、服务启动/停止、端口操作；尤其禁止触碰正式前端 `:3000`。
- 禁止委派、转包、启动 subagent/agent/coder。你本人完成实现、自测、报告。
- 不要读取/扫描项目根下除 `code-scalpel`/当前 worktree 以外的目录；不要读 `设计参照/`、`实验室/`、`archived/`、`data/`。
- 不要实现 T5-E / T5-F；本批不删除 `SpaceShell.tsx`、`editors/`、`workspace/`、`use-stored-padding.ts`。

## 1. 允许写入范围

只允许修改或新增以下范围：

- `src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/lexicon/SpaceLexiconPanel.tsx`
- `src/components/studio/StudioShell.tsx`
- `src/components/studio/FileTree.tsx`
- `messages/*.json`
- `e2e/studio-st/COVERAGE.md`
- `src/__tests__/studio/*.test.tsx`
- 如 Space 页面组件级测试确实更合适，允许新增/修改 `src/__tests__/space/*.test.tsx`
- 本任务报告：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5d-space-readonly-lexicon.md`

禁止修改其它文件。如你认为必须越界，停止并在终端说明原因，不要自行扩大范围。

## 2. 源码事实与本批目标

请先读并核对当前源码，不要依赖旧上下文。当前已知事实：

- `SpaceStudioView.tsx`
  - 当前 read-only 横幅为外层一行内联文案。
  - `space-lexicon-toggle` 当前在外层横幅里。
  - `StudioShell` 调用为 `readOnly allowDelete allowUpload hideAi`，这几个语义必须保持。
  - `onRequestEdit` 跳 `/studio?space=<projectId>&path=<encoded path>`，不要改坏。
- `StudioShell.tsx`
  - 当前没有 `toolbarActions` prop。
  - `hideAi` 已经会跳过 `fetchStudioVisionCapability`；本批不要退化。
  - T5-B/C 已有响应式、Panel、help、ErrorBoundary、aiBusy 等逻辑，不要重做架构。
- `SpaceLexiconPanel.tsx`
  - 当前是固定 `aside w-[380px]`。
  - 文案多数硬编码英文。
  - close button 需要可访问 label。
- `FileTree.tsx`
  - 当前删除确认是行内 check/cancel。
  - 共享确认组件位于 `src/components/hf/ConfirmDialog.tsx`，API 是：
    `open,title,description?,confirmLabel,cancelLabel?,danger?,pending?,onConfirm,onCancel`
  - 共享移动抽屉位于 `src/components/hf/ResponsivePaneDrawer.tsx`，API 是：
    `open,onOpenChange,title,description?,side?,children,className?`

## 3. 必须实现的变化

### 3.1 Space 只读横幅升级

- 把 Space 只读说明升级为更明确的信息条：
  - 明确“当前是项目空间只读预览”；
  - 明确“上传/删除仍是 Space 管理动作，内容编辑需去 Studio”；
  - 保持当前亮色基础设计语言，不能改成暗色首页/暗色主基调。
- 文案必须收编到 `messages/*.json`，不要只用 `zh ? ... : ...`。

### 3.2 StudioShell `toolbarActions?` 扩展槽

- 给 `StudioShell` 增加 `toolbarActions?: React.ReactNode`。
- 该 slot 用于 Space 页插入 Lexicon 触发器。
- 桌面与窄屏都必须可见且布局合理：
  - 桌面：放在 StudioShell 顶部工具行/资产区 header 中，不挤压树搜索与上传入口。
  - 窄屏：仍可操作，不要只在桌面显示。
- `SpaceStudioView` 里的 Lexicon 触发器迁入 `StudioShell toolbarActions`。
- Lexicon trigger 必须有：
  - `data-testid="space-lexicon-toggle"`
  - `aria-pressed`
  - `aria-controls`
  - 清晰 label/title 或可访问文本。

### 3.3 Lexicon 面板容器化与移动端抽屉

- `SpaceLexiconPanel` 要可以作为桌面侧栏内容，也可以作为移动端抽屉内容复用。
- 不要把固定 `aside w-[380px]` 写死到唯一根节点；建议加 `variant` 或 `className`，让容器由调用方控制。
- 桌面保持右侧 Lexicon panel。
- 窄屏应通过 `ResponsivePaneDrawer` 展示 Lexicon；关闭路径复用 Radix/Dialog 能力。
- Lexicon 文案尽量 i18n：标题、统计、搜索 placeholder、scope filter、entry type、empty/error/evidence/close label 至少要覆盖。

### 3.4 FileTree 删除确认迁移

- 把现有行内 check/cancel 删除确认迁移到共享 `ConfirmDialog`。
- 触发删除后弹出危险确认对话框，包含待删除节点名称。
- 确认后调用原 `props.onDelete(node.id)`；取消不调用。
- `readOnly` + `allowDelete` 的 Space 语义必须保持：只读页仍允许删除。
- `readOnly` 且未 `allowDelete` 时仍不能显示/触发删除。
- 不要改变 rename/move/reference/keyboard tree 语义。

### 3.5 ST 覆盖登记

- 在 `e2e/studio-st/COVERAGE.md` 登记 T5-D Space 相关场景。
- 建议 ID 使用 `S-SPACE-1` 起：
  - read-only info bar + 编辑跳转语义；
  - toolbarActions Lexicon 触发器；
  - Lexicon 桌面 panel / 移动 drawer；
  - FileTree 删除确认；
  - readOnly + allowUpload/allowDelete 回归。
- 本批只登记，不要求新增 Playwright spec。

## 4. 禁改区与不变量

不得修改或削弱：

- D-1 AI abort / busy 切文件路径。
- D-3 编辑跳转与 `onRequestEdit` 语义。
- D-6 `loadFailedRef` 防覆盖闸门。
- D-7 写入 / `persistContent` / `commit` / `canWrite` 的安全边界。
- `hideAi=true` 不请求 vision capability。
- `allowUpload=true` 在 Space readOnly 页面仍允许上传。
- `allowDelete=true` 在 Space readOnly 页面仍允许删除。
- `StudioShell` 个人 scope 上传 disabled + 说明。
- T5-B/C 的响应式壳、tablist、FileTree tree a11y、help、ErrorBoundary。

## 5. 测试要求

至少新增或扩展以下测试：

- `StudioShell`：
  - `toolbarActions` 在桌面可渲染；
  - `toolbarActions` 在窄屏可渲染；
  - `hideAi` 情况不影响 toolbarActions。
- `SpaceStudioView` / Space：
  - read-only info bar 使用 i18n 文案；
  - Lexicon trigger 在 toolbarActions 中，带 `aria-pressed/aria-controls`；
  - 点击 trigger 打开/关闭 Lexicon；
  - 窄屏时 Lexicon 通过 dialog/drawer 呈现（可用 `matchMedia` stub）。
- `FileTree`：
  - 删除按钮触发 `ConfirmDialog`；
  - 确认才调用 `onDelete`；
  - 取消不调用；
  - `readOnly+allowDelete` 保持可删除；
  - `readOnly` 不带 `allowDelete` 不显示删除入口。

请优先复用现有测试 provider/mock 风格，不要引入不必要的新测试框架。

## 6. 自检命令

完成后至少运行：

- `git diff --check`
- `npm run test -- src/__tests__/studio/studio-shell-responsive.test.tsx src/__tests__/studio/shell-upload-gating.test.tsx src/__tests__/studio/studio-file-tree-a11y.test.tsx`
- 运行你新增/修改的 Space 测试文件
- `npm run typecheck`
- 针对修改文件运行 ESLint，例如：
  `npx eslint src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx src/app/(dashboard)/codesets/[id]/space/_components/lexicon/SpaceLexiconPanel.tsx src/components/studio/StudioShell.tsx src/components/studio/FileTree.tsx`

如果真实栈可用且不会启动/停止服务，可运行：

- `npm run test:st:smoke`

禁止用 `--no-verify`、禁止跳过失败后声称完成。失败时请保留失败证据并说明。

## 7. 报告要求

请创建报告：

`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5d-space-readonly-lexicon.md`

报告用华文（新加坡中文），包含：

- 实际修改文件列表；
- 每个目标的实现说明；
- 关键不变量如何保持；
- 测试命令与结果；
- 已知风险/回滚方式；
- 如果有未完成项，必须明确列出，不得写“基本完成”混过去。

终端最终摘要必须包含：

- 当前分支名；
- `git status --short`；
- 自检结果；
- 没有 commit/push/deploy/port 3000 操作的声明。
