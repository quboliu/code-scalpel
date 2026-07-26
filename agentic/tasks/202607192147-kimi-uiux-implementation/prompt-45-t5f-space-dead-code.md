# Kimi K3 执行任务：T5-F Space 旧壳死代码清理

你是 Kimi Code K3。本轮由你主导执行 T5-F「P12 #4 Space 旧壳死代码清理」小批；Codex 只做边界监督、审计、复跑测试和最终是否接纳。

## 0. 工作目录与分支铁律

- 工作目录必须是：
  `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：
  `feat/202607192147-kimi-uiux-lane-c-t5f-space-dead-code`
- 禁止切到 `main`，禁止改 `main`，禁止 rebase，禁止 force push。
- 禁止 commit / push / deploy / Docker / 服务启停 / 端口操作；尤其禁止触碰 `:3000`。
- 禁止 subagent / 子代理 / 转包。你本人完成审计、删除、注释更新、验证和报告。

## 1. 背景与已经裁决的源码事实

原计划 T5-F 写过“删除 `space/_components/editors/`”。这个计划在当前集成分支已经不再成立：

- `src/components/studio/CanvasPane.tsx` 当前仍活跃引用：
  - `@/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor`
  - `@/app/(dashboard)/codesets/[id]/space/_components/editors/ImageViewer`
- 现有测试也仍引用：
  - `src/__tests__/space/markdown-live-render.test.tsx` → `space/_components/editors/MarkdownEditor`
  - `src/__tests__/space/csv-grid-interaction.test.tsx` → `space/_components/editors/CsvGrid`
- 因此本批严禁删除整个 `space/_components/editors/` 目录，严禁删除其中任何文件，除非你先发现 Codex 上述事实错误；如果发现错误，必须停下只写报告说明证据，不能擅自扩大删除。

本批目标是清理已经退役的旧 Space 自建壳：

- `SpaceShell.tsx` 旧壳：Space 页面已改为 `SpaceStudioView` + `StudioShell` 只读模式。
- `space/_components/workspace/`：当前只应由 `SpaceShell.tsx` 引用，是旧壳私有 workspace UI。
- `space/_hooks/use-stored-padding.ts`：只服务旧 workspace 的 `EditorPaddingControl`。
- 同步更新仍提及旧 `SpaceShell` / `SpaceEditorHost` / `EditorPaddingControl` 的注释，避免留下误导性文档。

## 2. 必须先做的 import 图审计

开始删除前，你必须重新运行/阅读等价证据，并在报告中列出结果：

1. 全仓查 `SpaceShell` 引用。
2. 全仓查 `space/_components/workspace`、`SpaceTabs`、`SpaceToolbar`、`SpaceEditorHost`、`EditorPaddingControl` 引用。
3. 全仓查 `use-stored-padding` / `useStoredPadding` 引用。
4. 全仓查 `space/_components/editors` 引用，并明确列出哪些是活跃引用，说明为什么本批不删 `editors/`。
5. 阅读 `SpaceStudioView.tsx` 与 `space/page.tsx`，确认当前 Space 页面入口不依赖旧壳。

停止边界：

- 如果 `workspace/` 任一文件被 `SpaceShell.tsx` 以外的生产代码引用：不得删除 `workspace/`，只删确认安全的文件并在报告说明。
- 如果 `use-stored-padding.ts` 被任何仍保留的生产代码引用：不得删除它，报告说明。
- 如果 `SpaceShell.tsx` 被任何生产入口 import：不得删除它，报告说明并退出。
- 不允许把 `src/components/studio/editors/` 和 `src/app/(dashboard)/codesets/[id]/space/_components/editors/` 混淆。

## 3. 允许写 / 删除的范围

允许删除：

- `src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/EditorPaddingControl.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceTabs.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx`
- 删除空目录本身（Git 不记录空目录）
- `src/app/(dashboard)/codesets/[id]/space/_hooks/use-stored-padding.ts`

允许修改注释/文档，不得改行为：

- `src/app/(dashboard)/codesets/[id]/layout.tsx`：把 SpaceShell 旧注释改成当前 `SpaceStudioView`/`StudioShell` 只读壳事实。
- `src/app/(dashboard)/codesets/[id]/space/page.tsx`：如需微调旧壳退役注释，只改注释。
- `src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`：只允许改注释，不能改组件行为。把 `SpaceShell` / `EditorPaddingControl` 相关说明改成保守事实：padding CSS var 若由宿主提供则生效，否则默认回退。
- `src/app/(dashboard)/codesets/[id]/space/_lib/file-kind.ts`：只允许改注释，不能改行为。不要再说 `SpaceEditorHost` 负责路由。
- `src/lib/api/types/space.ts`：只允许改注释，不能改类型。不要再把 `SpaceShell.tsx` 作为活跃依赖。
- `agentic/tasks/202607192147-kimi-uiux-implementation/commands.md`：如你运行重要命令，可追加一行简短记录；不要改旧行事实。
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5f-space-dead-code.md`：必须新增报告。

允许新增测试：通常不需要。如果你认为必须新增测试，只能新增：

- `src/__tests__/space/*.test.tsx`

但本批优先不新增测试，使用现有 editor/studio/space 测试 + check/build 证明。

## 4. 禁止范围

- 禁止删除或修改 `src/app/(dashboard)/codesets/[id]/space/_components/editors/**` 的行为代码；只允许 `MarkdownEditor.tsx` 注释改动。
- 禁止删除或修改 `src/components/studio/editors/**`。
- 禁止修改 `src/components/studio/CanvasPane.tsx`。
- 禁止修改 `SpaceStudioView.tsx` 行为。
- 禁止修改 `StudioShell.tsx`。
- 禁止实现 T6/T7/T9 或任何后续批次。
- 禁止新增依赖。

## 5. 预期实现

推荐实现：

1. 基于 import 图确认：
   - `SpaceShell.tsx` 无生产入口引用；
   - `workspace/` 只由 `SpaceShell.tsx` 引用；
   - `use-stored-padding.ts` 只由旧注释/旧 workspace 依赖链提及；
   - `editors/` 仍活跃，被 Studio Canvas 与测试使用，不删除。
2. 删除 `SpaceShell.tsx`、`workspace/` 四个文件、`use-stored-padding.ts`。
3. 更新上述注释，去掉对旧壳/旧 workspace 的误导引用。
4. 报告必须明确：
   - 删除了哪些文件；
   - 为什么没有删除 `editors/`；
   - 哪些旧计划描述被当前源码事实修正；
   - 验证命令与结果；
   - 回滚方式。

## 6. 自检命令

至少运行：

- `git diff --check`
- `rg -n "SpaceShell|SpaceEditorHost|EditorPaddingControl|use-stored-padding|useStoredPadding" src`
- `npx vitest run src/__tests__/space/markdown-live-render.test.tsx src/__tests__/space/csv-grid-interaction.test.tsx src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`
- `npm run typecheck`
- `npm run check`（即 lint + typecheck + full Vitest）
- `npm run build`

如果你不运行某条，必须在报告里说明原因。不要启动/停止服务。

## 7. 终端最终摘要

完成后输出：

- 当前分支；
- `git status --short`；
- 删除/修改文件列表；
- import 图审计结论；
- 自检命令结果；
- 明确声明未 commit/push/deploy/触碰 main/触碰 `:3000`/使用 subagent。
