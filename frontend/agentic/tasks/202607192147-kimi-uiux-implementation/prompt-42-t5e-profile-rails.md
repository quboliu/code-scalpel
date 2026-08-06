# Kimi K3 执行任务：T5-E Profile Reader 折叠轨与移动端 disclosure 精修

你是 Kimi Code K3。本任务由 K3 主导页面级精修，Codex 负责边界监督、审计、集成与最终验收。

## 0. 硬性规则

- 模型：`kimi-code/k3`。
- 当前目录必须是前端 C lane worktree：
  `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：
  `feat/202607192147-kimi-uiux-lane-c-t5e-profile-rails`
- 禁止切换到 `main`，禁止修改 `main` / `origin/main`，禁止 force push。
- 禁止执行 `git commit`、`git push`、部署、Docker、服务启动/停止、端口操作；尤其禁止触碰正式前端 `:3000`。
- 禁止委派、转包、启动 subagent/agent/coder。你本人完成实现、自测、报告。
- 不要读取/扫描项目根下除 `code-scalpel`/当前 worktree 以外的目录；不要读 `设计参照/`、`实验室/`、`archived/`、`data/`。
- 不要实现 T5-F；本批不删除 `SpaceShell.tsx`、`editors/`、`workspace/`、`use-stored-padding.ts`。

## 1. 允许写入范围

只允许修改或新增以下范围：

- `src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx`
- `src/app/(dashboard)/codesets/[id]/_components/ProfilePaneChrome.tsx`
- `messages/*.json`
- `e2e/studio-st/COVERAGE.md`
- `src/__tests__/hf/pane-rail-chrome.test.tsx`（仅当需要扩展共享件契约测试）
- `src/__tests__/codesets/*.test.tsx` 或 `src/__tests__/components/*.test.tsx`（Profile Reader 相关测试）
- 本任务报告：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5e-profile-rails.md`

禁止修改其它文件。如你认为必须越界，停止并在终端说明原因，不要自行扩大范围。

## 2. 当前源码事实

请先读当前源码，不要依赖旧上下文。已知事实如下：

- `ProfileCardReader.tsx`
  - 当前桌面 grid：左 outline / 中央 article / 右 source files。
  - `<lg` 下左右栏都因为 `hidden lg:flex` 不显示。
  - 但 `ProfileDocumentHeader` 里的 style menu 仍可切换 `outlineOpen` / `sourceOpen`，导致移动端两个按钮当前“能点但没内容出现”。
  - 组件已经有 `treeData` 查询和 `knownFilePaths`，可在本文件中渲染移动端源码 disclosure，不需要改 `ProfileSourceRail.tsx`。
  - 当前 outline 文案硬编码：`Outline`、`No outline`、`Profile outline`。
  - 当前 source collapsed 文案硬编码：`Source files`。
- `ProfilePaneChrome.tsx`
  - 当前有 `ProfilePaneHeader` 和 `ProfileCollapsedRail`，自己手写折叠/展开按钮。
  - 共享 canonical 组件是 `src/components/hf/PaneRailChrome.tsx`：
    `side,title,expanded,onToggle,aria-controls,toggleLabel,toggleIcon?,children?,className?`
  - `PaneRailChrome` 会保证 `aria-expanded` / `aria-controls`，折叠时 panel `hidden`。
- `ProfileSourceRail.tsx`
  - 仍会使用 `ProfilePaneHeader`；本批不允许修改该文件，所以 `ProfilePaneHeader` 需要保持向后兼容。
- `ProfileReaderStyleMenu.tsx`
  - 本批不允许修改。它传入 `onOutlineOpenChange` / `onSourceOpenChange`，这两个 state 必须在移动端真的控制内联内容显隐。

## 3. 必须实现的变化

### 3.1 桌面 Profile 左右栏迁移到 PaneRailChrome

- `ProfileCardReader` 桌面左 outline 和右 source files 要使用 `PaneRailChrome` 或由 `ProfilePaneChrome` 包装的 `PaneRailChrome`。
- 桌面左右栏必须保留：
  - 左栏宽展开约 `260px`，折叠轨约 `44px` / 可接受接近值；
  - 右栏展开约 `320px`，折叠轨约 `44px` / 可接受接近值；
  - 折叠态仍显示竖排标题；
  - `aria-expanded` / `aria-controls` / 可访问 label 正确。
- `ProfilePaneHeader` / `ProfileCollapsedRail` 如保留，必须作为兼容 wrapper 或被 `PaneRailChrome` 路径取代；不要继续手写两套不一致的 rail 行为。

### 3.2 移动端 outline/source 内联 disclosure

- `<lg` 下，当 `outlineOpen` 为 true，在中央列中渲染一个内联 outline disclosure 区块。
- `<lg` 下，当 `sourceOpen` 为 true，在中央列中渲染一个内联 source files disclosure 区块。
- 这两个区块必须：
  - 不使用抽屉；本批定案是 inline disclosure。
  - 有清晰标题和说明；
  - 支持关闭按钮，关闭后再次通过 style menu 对应 switch 可打开；
  - 使用 `aria-expanded` / `aria-controls` 或合适的 region/heading 语义；
  - 不遮挡正文，不破坏正文滚动容器。
- outline 内联内容复用 `MarkdownOutline`、`headings`、`activeId`、`scrollToHeading`。
- source 内联内容复用当前 `treeData` / `ProfileSourceTreeNode` / `sortFileNodes` / `Skeleton`，不要改 `ProfileSourceRail.tsx`。
- loading / error / empty 三态要与桌面 source rail 语义一致。

### 3.3 i18n

- 新增或扩展 `messages/*.json`，把 Profile reader 本批涉及的 UI 文案收编：
  - outline title；
  - source files title；
  - collapse/expand outline label；
  - collapse/expand source files label；
  - mobile outline/source disclosure 说明；
  - no outline；
  - profile outline aria label；
  - source tree loading/error/empty；
  - mobile close labels。
- `zh` 用简体中文，`zh-TW` 用繁体；`en` 英文；`ja/ko/ru` 可按当前文件惯例使用已有本地化或英文占位，但 key 必须齐全。

### 3.4 ST 覆盖登记

- 在 `e2e/studio-st/COVERAGE.md` 登记 T5-E Profile reader 场景。
- 建议 ID 使用 `S-PROFILE-1` 起：
  - 桌面左右 rail 迁 PaneRailChrome，折叠/展开 aria；
  - 移动端 outline inline disclosure；
  - 移动端 source files inline disclosure；
  - i18n 文案；
  - 正文滚动/heading jump 不退化。
- 本批只登记，不要求新增 Playwright spec。

## 4. 禁改区与不变量

不得修改或削弱：

- `ProfileSourcePreviewPopover` 预览行为；
- `openSourcePreview` / `resolveProfileSourcePath` / `buildSourcePreviewPlacement`；
- `scrollToHeading` 的 hash 更新和 smooth scroll；
- reader preferences 的 localStorage 读写；
- `ProfileDocumentHeader` / `ProfileReaderStyleMenu` 现有公开 props；
- `ProfileSourceRail.tsx` 与 `ProfileSourceTreeNode.tsx` 文件本身；
- T5-A `PaneRailChrome` 现有 API，除非只扩展测试，不改 API。

## 5. 测试要求

至少新增或扩展测试，覆盖：

- 桌面：
  - outline/source rail 的 toggle 有 `aria-expanded` / `aria-controls`；
  - collapse 后 panel `hidden` 或不在 a11y 树，展开后内容恢复；
  - label 使用 messages 文案。
- 移动端：
  - `<lg` 下 outline switch 打开后，inline outline disclosure 出现；
  - `<lg` 下 source switch 打开后，inline source disclosure 出现，并展示 loading/error/empty 至少一种状态；
  - 关闭按钮能关闭 disclosure；
  - heading jump 仍调用同一 `scrollToHeading` 路径（可用可观察 DOM/hash 或回调效果验证）。
- i18n：
  - 六语 JSON parse；
  - 新 key 在六语齐全且结构一致。

建议新增 `src/__tests__/codesets/profile-card-reader-rails.test.tsx`，复用 `NextIntlClientProvider` / `I18nProvider` / `QueryClientProvider`，mock `api.files.tree`。

## 6. 自检命令

完成后至少运行：

- `git diff --check`
- 新增/修改的 Profile Reader 测试
- `npm run test -- src/__tests__/hf/pane-rail-chrome.test.tsx`
- `npm run typecheck`
- 针对修改文件运行 ESLint，例如：
  `npx eslint src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx src/app/(dashboard)/codesets/[id]/_components/ProfilePaneChrome.tsx`

如果真实栈可用且不会启动/停止服务，可运行：

- `npm run test:st:smoke`

禁止用 `--no-verify`、禁止跳过失败后声称完成。失败时请保留失败证据并说明。

## 7. 报告要求

请创建报告：

`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5e-profile-rails.md`

报告用华文（新加坡中文），包含：

- 实际修改文件列表；
- 每个目标的实现说明；
- 关键不变量如何保持；
- 测试命令与结果；
- 已知风险/回滚方式；
- 如果有未完成项，必须明确列出。

终端最终摘要必须包含：

- 当前分支名；
- `git status --short`；
- 自检结果；
- 没有 commit/push/deploy/port 3000 操作的声明。
